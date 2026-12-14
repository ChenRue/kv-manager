/** 令牌校验：只认应用 apikey（`kv.<appid>.<32 位 hex>`），并收敛到对应 app。 */

import { fail } from "../shared/http.js";
import { parseAppKey, readApp } from "../kv/apps.js";
import { same } from "../shared/crypto.js";

function tokenOf(request) {
  const header = (request.headers.get("Authorization") || "").trim();
  const matched = /^Bearer\s+(.+)$/i.exec(header);
  if (matched) return matched[1].trim();
  return (request.headers.get("X-KV-Token") || "").trim();
}

/** 通过返回 { app }（appid），否则返回 { error: 响应 } */
export async function authorize(request, env) {
  const token = tokenOf(request);
  const appid = parseAppKey(token);
  if (!appid) return { error: fail("令牌无效", 401) };

  const app = await readApp(env.KV, appid);
  if (!app || !same(token, app.apikey)) return { error: fail("令牌无效", 401) };
  return { app: app.appid };
}
