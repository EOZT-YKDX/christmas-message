/**
 * 圣诞树接口：暗号查询
 * POST /api/lookup
 * 入参：secret_code，返回对应 slug 与 owner_token（进入创建者管理面板）
 * 安全：按 IP 哈希限流，防止暗号暴力枚举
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

// 固定窗口限流：基于 D1 原子 upsert，同一 IP 窗口内超过阈值则拒绝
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
        // 限流异常时放行，避免误伤正常查询，并暴露问题
        console.error("暗号限流 D1 异常：", error);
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

    const code = String(body.secret_code == null ? "" : body.secret_code).trim().toUpperCase();
    if (!code) {
        return json({ ok: false, error: "缺少 secret_code" }, 400);
    }

    const ipHash = await hashIp(clientIp(request));
    if (!(await checkRateLimit(env, ipHash))) {
        return json({ ok: false, error: "尝试过于频繁，请稍后再试" }, 429);
    }

    const tree = await env.DB.prepare(
        "SELECT slug, owner_token FROM trees WHERE secret_code = ?1"
    ).bind(code).first();
    if (!tree) {
        return json({ ok: false, error: "暗号不存在" }, 404);
    }

    return json({ ok: true, data: { slug: tree.slug, owner_token: tree.owner_token } });
}