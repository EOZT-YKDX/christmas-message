/**
 * 挂件管理接口（树所有者 / 管理员）
 * PATCH  /api/ornaments/[id] —— 隐藏 / 恢复（status: visible | hidden）
 * DELETE /api/ornaments/[id] —— 删除单条挂件
 * 鉴权：X-Owner-Token（该挂件所属树的所有者）或 X-Admin-Key（全局管理员）
 */

function json(data, status) {
    return new Response(JSON.stringify(data), {
        status: status || 200,
        headers: { "Content-Type": "application/json; charset=utf-8" }
    });
}

// 校验调用者身份：管理员密钥或树所有者令牌，二者满足其一即可
async function resolveAuth(env, request, ornamentId) {
    const ownerToken = String(request.headers.get("X-Owner-Token") || "");
    const adminKey = String(request.headers.get("X-Admin-Key") || "").trim();

    const row = await env.DB.prepare(
        "SELECT o.id, o.tree_id, t.owner_token FROM ornaments o " +
        "JOIN trees t ON t.id = o.tree_id WHERE o.id = ?1"
    ).bind(ornamentId).first();

    if (!row) {
        return { error: "挂件不存在", status: 404 };
    }

    const adminKeyCfg = String(env.ADMIN_API_KEY || "");
    if (adminKey && adminKeyCfg && adminKey === adminKeyCfg) {
        return { ok: true, role: "admin" };
    }
    if (ownerToken && row.owner_token === ownerToken) {
        return { ok: true, role: "owner" };
    }
    if (adminKey && !adminKeyCfg) {
        return { error: "未配置管理密钥（ADMIN_API_KEY）", status: 503 };
    }
    return { error: "无权限操作该挂件", status: 403 };
}

export async function onRequestPatch({ request, env, params }) {
    const id = Number(params.id);
    if (!Number.isInteger(id) || id <= 0) {
        return json({ ok: false, error: "挂件 ID 非法" }, 400);
    }

    const auth = await resolveAuth(env, request, id);
    if (auth.error) {
        return json({ ok: false, error: auth.error }, auth.status);
    }

    let body;
    try {
        body = await request.json();
    } catch (e) {
        return json({ ok: false, error: "请求格式错误" }, 400);
    }

    const status = String(body.status == null ? "" : body.status).trim();
    if (status !== "visible" && status !== "hidden") {
        return json({ ok: false, error: "status 仅支持 visible / hidden" }, 400);
    }

    await env.DB.prepare(
        "UPDATE ornaments SET status = ?1 WHERE id = ?2"
    ).bind(status, id).run();

    return json({ ok: true, data: { id, status } });
}

export async function onRequestDelete({ request, env, params }) {
    const id = Number(params.id);
    if (!Number.isInteger(id) || id <= 0) {
        return json({ ok: false, error: "挂件 ID 非法" }, 400);
    }

    const auth = await resolveAuth(env, request, id);
    if (auth.error) {
        return json({ ok: false, error: auth.error }, auth.status);
    }

    await env.DB.prepare(
        "DELETE FROM ornaments WHERE id = ?1"
    ).bind(id).run();

    return json({ ok: true, data: { id } });
}