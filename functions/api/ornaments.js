/**
 * 挂件留言接口：提交
 * POST /api/ornaments
 * 入参：slug、nickname、message、ornament_type、x_percent、y_percent
 * 校验：slug 存在、昵称 1-20、留言 1-200、挂件类型白名单、坐标 0-100
 * 安全：服务端净化文本，按 IP + tree_id 限流
 */

function json(data, status) {
    return new Response(JSON.stringify(data), {
        status: status || 200,
        headers: { "Content-Type": "application/json; charset=utf-8" }
    });
}

const ORNAMENT_TYPES = new Set([
    // 正式挂件（20 款，与 ornaments/ 资源目录一致）
    "bell", "blue-bauble", "bow", "candy-cane", "cocoa", "envelope",
    "gift", "gingerbread", "holly", "horse", "house", "mittens",
    "penguin", "pinecone", "red-bauble", "reindeer", "santa",
    "snowflake", "snowman", "stocking",
    // 兼容旧版数据：旧客户端曾以「star / ball-red / ball-blue」作为挂件类型
    "star", "ball-red", "ball-blue"
]);

const RATE_LIMIT_WINDOW = 60; // 秒
const RATE_LIMIT_MAX = 5;     // 每 IP 每棵树每窗口最多提交次数

function clientIp(request) {
    return request.headers.get("CF-Connecting-IP") ||
        request.headers.get("x-forwarded-for") ||
        "unknown";
}

// IP 不落明文，只存 SHA-256 哈希用于限流
async function hashIp(ip) {
    const data = new TextEncoder().encode(ip);
    const digest = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
}

function sanitizeText(value) {
    return String(value == null ? "" : value)
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
        .replace(/<[a-zA-Z/!][^>]*>/g, "")
        .replace(/\s+/g, " ")
        .trim();
}

// 固定窗口限流：基于 D1 原子 upsert，同一 IP + 树 窗口内超过阈值则拒绝
async function checkRateLimit(env, ipHash, treeId) {
    const now = Math.floor(Date.now() / 1000);
    const windowStart = Math.floor(now / RATE_LIMIT_WINDOW) * RATE_LIMIT_WINDOW;

    try {
        // 同窗口累加，跨窗口重置为 1；ON CONFLICT 保证原子性
        await env.DB.prepare(
            "INSERT INTO rate_limits (ip_hash, tree_id, window_start, count) VALUES (?1, ?2, ?3, 1) " +
            "ON CONFLICT(ip_hash, tree_id) DO UPDATE SET " +
            "count = CASE WHEN window_start = ?3 THEN count + 1 ELSE 1 END, " +
            "window_start = ?3"
        ).bind(ipHash, treeId, windowStart).run();

        const row = await env.DB.prepare(
            "SELECT count FROM rate_limits WHERE ip_hash = ?1 AND tree_id = ?2"
        ).bind(ipHash, treeId).first();

        return !row || row.count <= RATE_LIMIT_MAX;
    } catch (error) {
        // 限流异常时放行，避免误伤正常提交，并在日志中暴露问题
        console.error("限流 D1 异常：", error);
        return true;
    }
}

export async function onRequestPost({ request, env }) {
    let body;
    try {
        body = await request.json();
    } catch (e) {
        return json({ ok: false, error: "请求格式错误" }, 400);
    }

    const slug = sanitizeText(body.slug);
    const nickname = sanitizeText(body.nickname);
    const message = sanitizeText(body.message);
    const ornamentType = sanitizeText(body.ornament_type);
    const x = Number(body.x_percent);
    const y = Number(body.y_percent);

    if (!slug) {
        return json({ ok: false, error: "缺少 slug" }, 400);
    }
    if (!nickname || nickname.length > 20) {
        return json({ ok: false, error: "昵称需 1-20 字" }, 400);
    }
    if (!message || message.length > 200) {
        return json({ ok: false, error: "留言需 1-200 字" }, 400);
    }
    if (!ORNAMENT_TYPES.has(ornamentType)) {
        return json({ ok: false, error: "挂件类型不在白名单内" }, 400);
    }
    if (!Number.isFinite(x) || x < 0 || x > 100) {
        return json({ ok: false, error: "x_percent 需在 0-100 之间" }, 400);
    }
    if (!Number.isFinite(y) || y < 0 || y > 100) {
        return json({ ok: false, error: "y_percent 需在 0-100 之间" }, 400);
    }

    const tree = await env.DB.prepare(
        "SELECT id FROM trees WHERE slug = ?1"
    ).bind(slug).first();
    if (!tree) {
        return json({ ok: false, error: "圣诞树不存在" }, 404);
    }

    const ip = clientIp(request);
    const ipHash = await hashIp(ip);
    if (!(await checkRateLimit(env, ipHash, tree.id))) {
        return json({ ok: false, error: "提交过于频繁，请稍后再试" }, 429);
    }

    // 昵称唯一性：同一棵圣诞树上已存在该可见昵称时拒绝（匿名不限重名）
    if (nickname !== "匿名") {
        const existing = await env.DB.prepare(
            "SELECT id FROM ornaments WHERE tree_id = ?1 AND status = 'visible' AND nickname = ?2 LIMIT 1"
        ).bind(tree.id, nickname).first();
        if (existing) {
            return json({ ok: false, error: "这个名字已经有人用了，换一个吧" }, 409);
        }
    }

    const xInt = Math.round(x);
    const yInt = Math.round(y);

    const info = await env.DB.prepare(
        "INSERT INTO ornaments (tree_id, nickname, message, ornament_type, x_percent, y_percent) VALUES (?1, ?2, ?3, ?4, ?5, ?6)"
    ).bind(tree.id, nickname, message, ornamentType, xInt, yInt).run();

    const id = Number(info.meta.last_row_id);
    const created = await env.DB.prepare(
        "SELECT id, nickname, message, ornament_type, x_percent, y_percent, created_at FROM ornaments WHERE id = ?1"
    ).bind(id).first();

    return json({ ok: true, data: created });
}