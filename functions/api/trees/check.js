/**
 * 圣诞树接口：检查树名称是否已存在
 * GET /api/trees/check?title=xxx
 * 返回：{ exists: true/false }，供创建页实时校验重名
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

export async function onRequestGet({ request, env }) {
    const url = new URL(request.url);
    const title = sanitizeText(url.searchParams.get("title"));
    if (!title) {
        return json({ ok: false, error: "缺少名称" }, 400);
    }

    const row = await env.DB.prepare(
        "SELECT 1 FROM trees WHERE title = ?1 LIMIT 1"
    ).bind(title).first();

    return json({ ok: true, data: { exists: !!row } });
}