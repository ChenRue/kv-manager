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
