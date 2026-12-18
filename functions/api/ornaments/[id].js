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

function sanitizeText(value) {
    return String(value == null ? "" : value)
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
        .replace(/<[a-zA-Z/!][^>]*>/g, "")
        .replace(/\s+/g, " ")
        .trim();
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

    const sets = ["status = ?1"];
    const values = [status];
    const data = { id, status };

    // 可选昵称更新：恢复时若同名已被占用，可加「(恢复)」后缀
    if (body.nickname != null) {
        const nickname = sanitizeText(body.nickname);
        if (!nickname || nickname.length > 20) {
            return json({ ok: false, error: "昵称需 1-20 字" }, 400);
        }
        sets.push("nickname = ?" + (values.length + 1));
        values.push(nickname);
        data.nickname = nickname;
    }

    // 可选坐标更新：恢复隐藏挂件时若原位置已被占用，可同时迁移到新空位
    if (body.x_percent != null || body.y_percent != null) {
        const x = Number(body.x_percent);
        const y = Number(body.y_percent);
        if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 100 || y < 0 || y > 100) {
            return json({ ok: false, error: "x_percent / y_percent 需为 0-100 的数字" }, 400);
        }
        sets.push("x_percent = ?" + (values.length + 1));
        values.push(x);
        sets.push("y_percent = ?" + (values.length + 1));
        values.push(y);
        data.x_percent = x;
        data.y_percent = y;
    }

    values.push(id);
    await env.DB.prepare(
        "UPDATE ornaments SET " + sets.join(", ") + " WHERE id = ?" + values.length
    ).bind(...values).run();

    return json({ ok: true, data });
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