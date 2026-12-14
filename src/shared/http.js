/** 统一的 JSON 响应与 CORS 处理，和同目录其他 Worker 保持同一套结构。 */

export const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type,Accept,Authorization,X-KV-Token",
  "Access-Control-Max-Age": "86400",
};

/** 输出 JSON，成功与失败都用 { ok, ... } 包装，方便调用方统一判断 */
export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...CORS_HEADERS },
  });

export const fail = (error, status = 400) => json({ ok: false, error }, status);

/** 跨域预检 */
export const corsPreflight = () => new Response(null, { status: 204, headers: CORS_HEADERS });

/** 控制台页面：不缓存，内联样式与脚本，只允许同源请求 */
const PAGE_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy":
    "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; connect-src 'self'; form-action 'self'; base-uri 'none'",
};

export const html = (body, status = 200) => new Response(body, { status, headers: PAGE_HEADERS });

export const redirect = (location, extra = {}) =>
  new Response(null, { status: 302, headers: { Location: location, "Cache-Control": "no-store", ...extra } });

/** 未登录或路径不存在时统一返回，不暴露控制台入口 */
export const notFoundPage = () =>
  new Response("页面不存在", {
    status: 404,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
