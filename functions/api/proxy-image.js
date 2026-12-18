/**
 * 图片代理：将图床资源转为同源，供前端 canvas 截图读取（规避跨域污染）
 * GET /api/proxy-image?url=<encodeURIComponent(fileassets.us.ci 完整地址)>
 */

const ALLOWED_ORIGIN = "https://fileassets.us.ci/";

export async function onRequestGet({ request }) {
    const url = new URL(request.url);
    const target = url.searchParams.get("url");
    if (!target || !target.startsWith(ALLOWED_ORIGIN)) {
        return new Response("invalid url", { status: 400 });
    }

    const resp = await fetch(target, {
        headers: { Accept: "image/webp,image/avif,image/*" }
    });
    if (!resp.ok) {
        return new Response("fetch failed", { status: resp.status });
    }

    const body = await resp.arrayBuffer();
    return new Response(body, {
        headers: {
            "Content-Type": resp.headers.get("Content-Type") || "image/webp",
            "Cache-Control": "public, max-age=2592000"
        }
    });
}