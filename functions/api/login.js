/**
 * 圣诞树接口：登录
 * POST /api/login
 * 入参：title（树名称）、password（用户创建树时设置的密码）
 * 返回：slug 与 owner_token（进入自己的圣诞树管理面板）
 * 安全：按 IP 哈希限流，防止密码暴力枚举
 * 提示：区分「树名称不存在」与「密码错误」，引导用户正确操作
 */

function json(data, status) {
    return new Response(JSON.stringify(data), {
        status: status || 200,
        headers: { "Content-Type": "application/json; charset=utf-8" }
    });
}

const RATE_LIMIT_WINDOW = 60; // 秒
const RATE_LIMIT_MAX = 10;    // 每 IP 每窗口最多尝试次数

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

// 密码哈希：与 trees/index.js 保持一致，sha256(salt + ":" + password)
async function hashPassword(password, salt) {
    const data = new TextEncoder().encode(salt + ":" + password);
    const digest = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
}

// 固定窗口限流：登录限流表（lookup_limits），同一 IP 窗口内超过阈值则拒绝
async function checkRateLimit(env, ipHash) {
    const now = Math.floor(Date.now() / 1000);
    const windowStart = Math.floor(now / RATE_LIMIT_WINDOW) * RATE_LIMIT_WINDOW;

    try {
        await env.DB.prepare(
            "INSERT INTO lookup_limits (ip_hash, window_start, count) VALUES (?1, ?2, 1) " +
            "ON CONFLICT(ip_hash) DO UPDATE SET " +
            "count = CASE WHEN window_start = ?2 THEN count + 1 ELSE 1 END, " +
            "window_start = ?2"
        ).bind(ipHash, windowStart).run();

        const row = await env.DB.prepare(
            "SELECT count FROM lookup_limits WHERE ip_hash = ?1"
        ).bind(ipHash).first();

        return !row || row.count <= RATE_LIMIT_MAX;
    } catch (error) {
        // 限流异常时放行，避免误伤正常登录
        console.error("登录限流 D1 异常：", error);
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

    const title = String(body.title == null ? "" : body.title).trim();
    const password = String(body.password == null ? "" : body.password);
    if (!title || !password) {
        return json({ ok: false, error: "请输入树名称和密码" }, 400);
    }

    const ipHash = await hashIp(clientIp(request));
    if (!(await checkRateLimit(env, ipHash))) {
        return json({ ok: false, error: "尝试过于频繁，请稍后再试" }, 429);
    }

    // 树名称可能重复：匹配同名树后逐一验证密码，命中最新一棵
    const rows = await env.DB.prepare(
        "SELECT slug, owner_token, password FROM trees WHERE title = ?1 ORDER BY created_at DESC"
    ).bind(title).all();

    // 树名称不存在：明确提示，引导用户去创建
    if (!rows.results || rows.results.length === 0) {
        return json({ ok: false, error: "您寻找的圣诞树不存在，快去创建一棵吧" }, 404);
    }

    for (const tree of rows.results) {
        const parts = String(tree.password || "").split(":");
        if (parts.length !== 2) continue;
        const calc = await hashPassword(password, parts[0]);
        if (calc === parts[1]) {
            return json({
                ok: true,
                data: { slug: tree.slug, owner_token: tree.owner_token }
            });
        }
    }

    // 树名称存在但密码不匹配
    return json({ ok: false, error: "密码错误" }, 401);
}