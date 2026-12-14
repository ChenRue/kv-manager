/** 令牌校验：主令牌（KV_TOKEN）可访问全部 app，应用 apikey 只能访问自己的 app。 */

import { fail } from "../shared/http.js";
import { parseAppKey, readApp } from "../kv/apps.js";
import { same } from "../shared/crypto.js";

function tokenOf(request) {
  const header = (request.headers.get("Authorization") || "").trim();
  const matched = /^Bearer\s+(.+)$/i.exec(header);
  if (matched) return matched[1].trim();
  return (request.headers.get("X-KV-Token") || "").trim();
}

/**
 * 通过返回 { app }（null 表示主令牌，可访问任意 app），
 * 否则返回 { error: 响应 }。
 */
export async function authorize(request, env) {
  const expected = typeof env?.KV_TOKEN === "string" ? env.KV_TOKEN.trim() : "";
  if (!expected) return { error: fail("服务端未配置 KV_TOKEN", 500) };

  const token = tokenOf(request);
  if (same(token, expected)) return { app: null };

  const appid = parseAppKey(token);
  if (!appid) return { error: fail("令牌无效", 401) };

  const app = await readApp(env.KV, appid);
  if (!app || !same(token, app.apikey)) return { error: fail("令牌无效", 401) };
  return { app: app.appid };
}
