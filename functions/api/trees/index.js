/**
 * 圣诞树接口：创建
 * POST /api/trees
 * 入参：title（树标题）、owner_name（创建者昵称）、password（用户设置的登录密码）
 * 产出：id、slug、secret_code（5 位大写字母数字）、owner_token、share_path
 */

function json(data, status) {
    return new Response(JSON.stringify(data), {
        status: status || 200,
        headers: { "Content-Type": "application/json; charset=utf-8" }
    });
}

// 写入侧净化：去除控制字符与 HTML 标签，收敛空白。
// 渲染端已用 textContent 兜底，此处再净化一道，避免将来任何 innerHTML 路径被注入。
function sanitizeText(value) {
    return String(value == null ? "" : value)
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
        .replace(/<[a-zA-Z/!][^>]*>/g, "")
        .replace(/\s+/g, " ")
        .trim();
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

// 使用 crypto.getRandomValues 生成不可预测的随机串（不依赖 Math.random）
const SLUG_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
const SECRET_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 去掉易混淆的 0/O/1/I

function randomString(length, alphabet) {
    const bytes = new Uint8Array(length);
    crypto.getRandomValues(bytes);
    let out = "";
    for (let i = 0; i < length; i++) {
        out += alphabet[bytes[i] % alphabet.length];
    }
    return out;
}

function randomHex(bytes) {
    const arr = new Uint8Array(bytes);
    crypto.getRandomValues(arr);
    return Array.from(arr)
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
}

// 密码哈希：返回 salt:sha256(salt + ":" + password) 十六进制
async function hashPassword(password, salt) {
    const data = new TextEncoder().encode(salt + ":" + password);
    const digest = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
}

export async function onRequestPost({ request, env }) {
    let body;
    try {
        body = await request.json();
    } catch (e) {
        return json({ ok: false, error: "请求格式错误" }, 400);
    }

    const title = sanitizeText(body.title);
    const ownerName = sanitizeText(body.owner_name);
    // 树型 / 树顶饰默认雪花树 + 星星，非法值回退到默认
    const treeType = TREE_TYPES.has(sanitizeText(body.tree_type)) ? sanitizeText(body.tree_type) : "snow";
    const topperType = TOPPER_TYPES.has(sanitizeText(body.topper_type)) ? sanitizeText(body.topper_type) : "star";
    // 场景背景默认空（无背景），非法值回退为空，保证历史树外观不变
    const backgroundType = BACKGROUND_TYPES.has(sanitizeText(body.background_type)) ? sanitizeText(body.background_type) : "";
    // 谁能看：hide_messages=1 表示祝福仅树主可见（仅自己），否则公开可见
    const hideMessages = body.hide_messages ? 1 : 0;
    // 登录密码：用户创建树时自行设置，登录校验用加盐哈希；另存明文仅供管理员在 CMS 后台查看
    const password = String(body.password == null ? "" : body.password).trim();

    if (!title || title.length > 100) {
        return json({ ok: false, error: "标题不能为空且不超过 100 字" }, 400);
    }
    if (!ownerName || ownerName.length > 50) {
        return json({ ok: false, error: "创建者昵称不能为空且不超过 50 字" }, 400);
    }
    if (password.length < 4 || password.length > 32) {
        return json({ ok: false, error: "密码需为 4-32 位" }, 400);
    }

    // 名称唯一性：避免重名导致登录歧义，创建前兜底检测
    const dupTitle = await env.DB.prepare(
        "SELECT 1 FROM trees WHERE title = ?1 LIMIT 1"
    ).bind(title).first();
    if (dupTitle) {
        return json({ ok: false, error: "这个圣诞树名称已被使用，请换一个" }, 409);
    }

    // 生成唯一 slug / secret_code，冲突则重试
    let slug = "";
    let secretCode = "";
    for (let attempt = 0; attempt < 8; attempt++) {
        slug = randomString(8, SLUG_ALPHABET);
        secretCode = randomString(5, SECRET_ALPHABET);
        const dup = await env.DB.prepare(
            "SELECT 1 FROM trees WHERE slug = ?1 OR secret_code = ?2 LIMIT 1"
        ).bind(slug, secretCode).first();
        if (!dup) break;
        if (attempt === 7) {
            return json({ ok: false, error: "生成标识冲突，请重试" }, 500);
        }
    }

    const ownerToken = randomHex(32);
    // 密码加盐哈希：salt 16 字节随机 hex + sha256(salt:password)
    const passwordSalt = randomHex(16);
    const passwordHash = passwordSalt + ":" + (await hashPassword(password, passwordSalt));

    const info = await env.DB.prepare(
        "INSERT INTO trees (slug, title, owner_name, secret_code, owner_token, tree_type, topper_type, background_type, hide_messages, password, password_plaintext) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)"
    ).bind(slug, title, ownerName, secretCode, ownerToken, treeType, topperType, backgroundType, hideMessages, passwordHash, password).run();

    const id = Number(info.meta.last_row_id);
    const tree = await env.DB.prepare(
        "SELECT id, slug, title, owner_name, secret_code, owner_token, tree_type, topper_type, background_type, hide_messages, created_at, updated_at FROM trees WHERE id = ?1"
    ).bind(id).first();

    return json({
        ok: true,
        data: {
            ...tree,
            share_path: "/tree.html?slug=" + tree.slug
        }
    });
}