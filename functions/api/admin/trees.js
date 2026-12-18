/**
 * 管理员接口：列出所有圣诞树
 * GET /api/admin/trees
 * 入参：?q= 可选关键词，匹配 title / slug
 * 鉴权：X-Admin-Key 请求头 + 环境变量 ADMIN_API_KEY
 * 返回：id、slug、title、tree_type、topper_type、background_type、created_at、
 *       ornament_count（祝福数量）、secret_code、password_plaintext（创建者密码明文，均仅管理员可见）
 */

function json(data, status) {
    return new Response(JSON.stringify(data), {
        status: status || 200,
        headers: { "Content-Type": "application/json; charset=utf-8" }
    });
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

// 转义 LIKE 通配符，避免关键词中的 % / _ 被当作模式
function escapeLike(value) {
    return value.replace(/[\\%_]/g, function (m) { return "\\" + m; });
}

export async function onRequestGet({ request, env }) {
    const denied = requireAdmin(request, env);
    if (denied) {
        return json({ ok: false, error: denied.error }, denied.status);
    }

    const q = String(new URL(request.url).searchParams.get("q") || "").trim();

    const cols = "t.id, t.slug, t.title, t.tree_type, t.topper_type, t.background_type, t.created_at, t.secret_code, t.password_plaintext";
    const count = "(SELECT COUNT(*) FROM ornaments o WHERE o.tree_id = t.id) AS ornament_count";

    let stmt;
    if (q) {
        const like = "%" + escapeLike(q) + "%";
        stmt = env.DB.prepare(
            "SELECT " + cols + ", " + count + " FROM trees t " +
            "WHERE t.title LIKE ?1 ESCAPE '\\' OR t.slug LIKE ?2 ESCAPE '\\' " +
            "ORDER BY t.created_at DESC"
        ).bind(like, like);
    } else {
        stmt = env.DB.prepare(
            "SELECT " + cols + ", " + count + " FROM trees t ORDER BY t.created_at DESC"
        );
    }

    const res = await stmt.all();
    return json({ ok: true, data: res.results });
}