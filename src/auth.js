/** 管理令牌校验：Authorization: Bearer <token>，也兼容 X-KV-Token。 */

import { fail } from "./http.js";

function tokenOf(request) {
  const header = (request.headers.get("Authorization") || "").trim();
  const matched = /^Bearer\s+(.+)$/i.exec(header);
  if (matched) return matched[1].trim();
  return (request.headers.get("X-KV-Token") || "").trim();
}

/** 定长比较，避免按字符提前返回泄露令牌长度与前缀 */
function same(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/** 通过返回 null，否则返回 401 响应 */
export function requireAuth(request, env) {
  const expected = typeof env?.KV_TOKEN === "string" ? env.KV_TOKEN.trim() : "";
  if (!expected) return fail("服务端未配置 KV_TOKEN", 500);
  if (!same(tokenOf(request), expected)) return fail("令牌无效", 401);
  return null;
}
