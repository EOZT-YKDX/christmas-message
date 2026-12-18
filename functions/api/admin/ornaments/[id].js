/**
 * 管理员接口：单条祝福
 * PATCH  /api/admin/ornaments/[id] —— 修改 status（visible / hidden）或 message（内容，可选）
 * DELETE /api/admin/ornaments/[id] —— 删除单条祝福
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

function validId(value) {
    const id = Number(value);
    return Number.isInteger(id) && id > 0 ? id : null;
}

export async function onRequestPatch({ request, env, params }) {
    const denied = requireAdmin(request, env);
    if (denied) {
        return json({ ok: false, error: denied.error }, denied.status);
    }

    const id = validId(params.id);
    if (!id) {
        return json({ ok: false, error: "挂件 ID 非法" }, 400);
    }

    const exists = await env.DB.prepare(
        "SELECT id FROM ornaments WHERE id = ?1"
    ).bind(id).first();
    if (!exists) {
        return json({ ok: false, error: "挂件不存在" }, 404);
    }

    let body;
    try {
        body = await request.json();
    } catch (e) {
        return json({ ok: false, error: "请求格式错误" }, 400);
    }

    const updates = [];
    const values = [];

    if (body.status !== undefined) {
        const status = sanitizeText(body.status);
        if (status !== "visible" && status !== "hidden") {
            return json({ ok: false, error: "status 仅支持 visible / hidden" }, 400);
        }
        updates.push("status = ?" + (updates.length + 1));
        values.push(status);
    }

    if (body.message !== undefined) {
        const message = sanitizeText(body.message);
        if (!message || message.length > 200) {
            return json({ ok: false, error: "留言需 1-200 字" }, 400);
        }
        updates.push("message = ?" + (updates.length + 1));
        values.push(message);
    }

    if (updates.length === 0) {
        return json({ ok: false, error: "没有可更新的字段（status / message）" }, 400);
    }

    await env.DB.prepare(
        "UPDATE ornaments SET " + updates.join(", ") + " WHERE id = ?" + (values.length + 1)
    ).bind(...values, id).run();

    const updated = await env.DB.prepare(
        "SELECT id, tree_id, nickname, message, ornament_type, x_percent, y_percent, status, created_at " +
        "FROM ornaments WHERE id = ?1"
    ).bind(id).first();

    return json({ ok: true, data: updated });
}

export async function onRequestDelete({ request, env, params }) {
    const denied = requireAdmin(request, env);
    if (denied) {
        return json({ ok: false, error: denied.error }, denied.status);
    }

    const id = validId(params.id);
    if (!id) {
        return json({ ok: false, error: "挂件 ID 非法" }, 400);
    }

    const exists = await env.DB.prepare(
        "SELECT id FROM ornaments WHERE id = ?1"
    ).bind(id).first();
    if (!exists) {
        return json({ ok: false, error: "挂件不存在" }, 404);
    }

    await env.DB.prepare(
        "DELETE FROM ornaments WHERE id = ?1"
    ).bind(id).run();

    return json({ ok: true, data: { id } });
}