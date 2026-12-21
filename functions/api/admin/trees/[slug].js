/**
 * 管理员接口：单棵圣诞树
 * GET    /api/admin/trees/[slug] —— 树完整信息 + 全部挂件（含隐藏，按 created_at 倒序）
 * PATCH  /api/admin/trees/[slug] —— 修改 title / tree_type / topper_type / background_type
 * DELETE /api/admin/trees/[slug] —— 删除整棵树及其全部挂件（级联删除）
 * 鉴权：X-Admin-Key 请求头 + 环境变量 ADMIN_API_KEY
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

// 场景背景白名单（6 款，与 themes/ 资源目录一致）
const BACKGROUND_TYPES = new Set([
    "snow-village", "fireplace", "gingerbread", "midnight-gold",
    "aurora-globe", "nutcracker-theatre"
]);

// 管理员可见的完整树字段：含 secret_code 与 password_plaintext（创建者密码明文），不含 owner_token（管理凭证不对外暴露）
const ADMIN_FIELDS = "id, slug, title, owner_name, secret_code, password_plaintext, hide_messages, tree_type, topper_type, background_type, created_at, updated_at";

// 管理员鉴权：未配置密钥或密钥不匹配均返回 403 Forbidden，不打印密钥到日志
function requireAdmin(request, env) {
    const cfg = String(env.ADMIN_API_KEY || "");
    if (!cfg) {
        return { error: "Forbidden", status: 403 };
    }
    const provided = String(request.headers.get("X-Admin-Key") || "").trim();
    if (provided !== cfg) {
        return { error: "Forbidden", status: 403 };
    }
    return null;
}

export async function onRequestGet({ request, env, params }) {
    const denied = requireAdmin(request, env);
    if (denied) {
        return json({ ok: false, error: denied.error }, denied.status);
    }

    const slug = safeSlug(params);
    const tree = await env.DB.prepare(
        "SELECT " + ADMIN_FIELDS + " FROM trees WHERE slug = ?1"
    ).bind(slug).first();
    if (!tree) {
        return json({ ok: false, error: "圣诞树不存在" }, 404);
    }

    const res = await env.DB.prepare(
        "SELECT id, nickname, message, ornament_type, x_percent, y_percent, status, created_at " +
        "FROM ornaments WHERE tree_id = ?1 ORDER BY created_at DESC"
    ).bind(tree.id).all();

    return json({ ok: true, data: { ...tree, ornaments: res.results } });
}

export async function onRequestPatch({ request, env, params }) {
    const denied = requireAdmin(request, env);
    if (denied) {
        return json({ ok: false, error: denied.error }, denied.status);
    }

    const slug = safeSlug(params);
    const tree = await env.DB.prepare(
        "SELECT id FROM trees WHERE slug = ?1"
    ).bind(slug).first();
    if (!tree) {
        return json({ ok: false, error: "圣诞树不存在" }, 404);
    }

    let body;
    try {
        body = await request.json();
    } catch (e) {
        return json({ ok: false, error: "请求格式错误" }, 400);
    }

    const updates = [];
    const values = [];

    if (body.title !== undefined) {
        const title = sanitizeText(body.title);
        if (!title || title.length > 100) {
            return json({ ok: false, error: "标题不能为空且不超过 100 字" }, 400);
        }
        // 名称唯一性：改名时检测与其他树重名（排除当前这棵树本身）
        const dupTitle = await env.DB.prepare(
            "SELECT id FROM trees WHERE title = ?1 AND id != ?2 LIMIT 1"
        ).bind(title, tree.id).first();
        if (dupTitle) {
            return json({ ok: false, error: "这个圣诞树名称已被使用，请换一个" }, 409);
        }
        updates.push("title = ?" + (updates.length + 1));
        values.push(title);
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
        return json({ ok: false, error: "没有可更新的字段（title / tree_type / topper_type / background_type）" }, 400);
    }

    updates.push("updated_at = ?" + (updates.length + 1));
    values.push(new Date().toISOString());

    await env.DB.prepare(
        "UPDATE trees SET " + updates.join(", ") + " WHERE id = ?" + (values.length + 1)
    ).bind(...values, tree.id).run();

    const updated = await env.DB.prepare(
        "SELECT " + ADMIN_FIELDS + " FROM trees WHERE id = ?1"
    ).bind(tree.id).first();

    return json({ ok: true, data: updated });
}

export async function onRequestDelete({ request, env, params }) {
    const denied = requireAdmin(request, env);
    if (denied) {
        return json({ ok: false, error: denied.error }, denied.status);
    }

    const slug = safeSlug(params);
    const tree = await env.DB.prepare(
        "SELECT id FROM trees WHERE slug = ?1"
    ).bind(slug).first();
    if (!tree) {
        return json({ ok: false, error: "圣诞树不存在" }, 404);
    }

    // ornaments 表外键未设级联，需手动先删挂件再删树（批量语句）
    await env.DB.batch([
        env.DB.prepare("DELETE FROM ornaments WHERE tree_id = ?1").bind(tree.id),
        env.DB.prepare("DELETE FROM trees WHERE id = ?1").bind(tree.id)
    ]);

    return json({ ok: true, data: { slug } });
}