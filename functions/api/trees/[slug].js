/**
 * 圣诞树接口：查询 / 修改
 * GET   /api/trees/[slug] —— 树信息 + 可见挂件列表（不含 secret_code / owner_token）
 * PATCH /api/trees/[slug] —— 凭 owner_token 改标题或隐藏留言
 */

function json(data, status) {
    return new Response(JSON.stringify(data), {
        status: status || 200,
        headers: { "Content-Type": "application/json; charset=utf-8" }
    });
}

function sanitizeText(value) {
    return String(value == null ? "" : value)
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
        .replace(/<[a-zA-Z/!][^>]*>/g, "")
        .replace(/\s+/g, " ")
        .trim();
}

function safeSlug(params) {
    try {
        return decodeURIComponent(params.slug || "");
    } catch (e) {
        return params.slug || "";
    }
}

// 树型白名单（16 款，与 trees/ 资源目录一致）
const TREE_TYPES = new Set([
    "aurora", "candy", "forest", "gold", "ice", "lavender", "midnight", "mint",
    "nordic", "rainbow", "retro", "rose", "sakura", "shortcake", "snow", "velvet"
]);

// 树顶饰白名单（12 款，与 toppers/ 资源目录一致）
const TOPPER_TYPES = new Set([
    "angel", "bell", "bow", "crown", "globe", "heart", "moon", "northstar",
    "poinsettia", "santa-hat", "snowflake", "star"
]);

// 场景背景白名单（6 款，与 advent/themes/ 资源目录一致）
const BACKGROUND_TYPES = new Set([
    "snow-village", "fireplace", "gingerbread", "midnight-gold",
    "aurora-globe", "nutcracker-theatre"
]);

// 公开字段：绝不含 secret_code / owner_token
const PUBLIC_FIELDS = "id, slug, title, owner_name, hide_messages, tree_type, topper_type, background_type, created_at, updated_at";

export async function onRequestGet({ request, env, params }) {
    const slug = safeSlug(params);

    const tree = await env.DB.prepare(
        "SELECT " + PUBLIC_FIELDS + " FROM trees WHERE slug = ?1"
    ).bind(slug).first();
    if (!tree) {
        return json({ ok: false, error: "圣诞树不存在" }, 404);
    }

    // 判断访问者是否为树所有者：前端携带 X-Owner-Token 请求头校验，不落 URL、不落日志
    const ownerToken = String(request.headers.get("X-Owner-Token") || "");
    let isOwner = false;
    if (ownerToken) {
        const auth = await env.DB.prepare(
            "SELECT owner_token FROM trees WHERE slug = ?1"
        ).bind(slug).first();
        isOwner = !!(auth && auth.owner_token === ownerToken);
    }

    let ornaments = [];
    if (isOwner) {
        // 所有者可见全部挂件（含隐藏），便于管理
        const res = await env.DB.prepare(
            "SELECT id, nickname, message, ornament_type, x_percent, y_percent, status, created_at " +
            "FROM ornaments WHERE tree_id = ?1 ORDER BY created_at ASC"
        ).bind(tree.id).all();
        ornaments = res.results;
    } else if (!tree.hide_messages) {
        // 树被隐藏留言时不返回挂件列表
        const res = await env.DB.prepare(
            "SELECT id, nickname, message, ornament_type, x_percent, y_percent, created_at " +
            "FROM ornaments WHERE tree_id = ?1 AND status = 'visible' ORDER BY created_at ASC"
        ).bind(tree.id).all();
        ornaments = res.results;
    }

    return json({ ok: true, data: { ...tree, is_owner: isOwner, ornaments } });
}

export async function onRequestPatch({ request, env, params }) {
    const slug = safeSlug(params);

    let body;
    try {
        body = await request.json();
    } catch (e) {
        return json({ ok: false, error: "请求格式错误" }, 400);
    }

    // owner_token 可从请求体或 X-Owner-Token 请求头携带
    const ownerToken = String(body.owner_token || request.headers.get("X-Owner-Token") || "");
    if (!ownerToken) {
        return json({ ok: false, error: "缺少 owner_token" }, 401);
    }

    const tree = await env.DB.prepare(
        "SELECT id, owner_token FROM trees WHERE slug = ?1"
    ).bind(slug).first();
    if (!tree) {
        return json({ ok: false, error: "圣诞树不存在" }, 404);
    }
    if (tree.owner_token !== ownerToken) {
        return json({ ok: false, error: "owner_token 校验失败" }, 403);
    }

    const updates = [];
    const values = [];

    if (body.title !== undefined) {
        const title = sanitizeText(body.title);
        if (!title || title.length > 100) {
            return json({ ok: false, error: "标题不能为空且不超过 100 字" }, 400);
        }
        updates.push("title = ?" + (updates.length + 1));
        values.push(title);
    }

    if (body.hide_messages !== undefined) {
        updates.push("hide_messages = ?" + (updates.length + 1));
        values.push(body.hide_messages ? 1 : 0);
    }

    if (body.tree_type !== undefined) {
        const treeType = sanitizeText(body.tree_type);
        if (!TREE_TYPES.has(treeType)) {
            return json({ ok: false, error: "树型不在白名单内" }, 400);
        }
        updates.push("tree_type = ?" + (updates.length + 1));
        values.push(treeType);
    }

    if (body.topper_type !== undefined) {
        const topperType = sanitizeText(body.topper_type);
        if (!TOPPER_TYPES.has(topperType)) {
            return json({ ok: false, error: "树顶饰不在白名单内" }, 400);
        }
        updates.push("topper_type = ?" + (updates.length + 1));
        values.push(topperType);
    }

    if (body.background_type !== undefined) {
        const backgroundType = sanitizeText(body.background_type);
        // 允许空字符串清除背景，非空时必须命中白名单
        if (backgroundType !== "" && !BACKGROUND_TYPES.has(backgroundType)) {
            return json({ ok: false, error: "背景不在白名单内" }, 400);
        }
        updates.push("background_type = ?" + (updates.length + 1));
        values.push(backgroundType);
    }

    if (updates.length === 0) {
        return json({ ok: false, error: "没有可更新的字段（title / hide_messages / tree_type / topper_type / background_type）" }, 400);
    }

    updates.push("updated_at = ?" + (updates.length + 1));
    values.push(new Date().toISOString());

    await env.DB.prepare(
        "UPDATE trees SET " + updates.join(", ") + " WHERE id = ?" + (values.length + 1)
    ).bind(...values, tree.id).run();

    const updated = await env.DB.prepare(
        "SELECT " + PUBLIC_FIELDS + " FROM trees WHERE id = ?1"
    ).bind(tree.id).first();

    return json({ ok: true, data: updated });
}