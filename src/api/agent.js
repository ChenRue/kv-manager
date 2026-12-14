/**
 * 智能体接口：用 AGENT_API_KEY 增删改查应用凭据。
 *
 * 走 `Authorization: Bearer <AGENT_API_KEY>`，与浏览器登录 Cookie 互不影响。
 * 只动注册表 `_app:<appid>`，不碰应用数据（`<appid>:<key>`）；appid 是数据前缀，不可改。
 */

import { fail, json } from "../shared/http.js";
import { createApp, listApps, nameError, readApp, removeApp, updateApp } from "../kv/apps.js";
import { same } from "../shared/crypto.js";

function tokenOf(request) {
  const header = (request.headers.get("Authorization") || "").trim();
  const matched = /^Bearer\s+(.+)$/i.exec(header);
  if (matched) return matched[1].trim();
  return (request.headers.get("X-Agent-Key") || "").trim();
}

async function readJson(request) {
  try {
    return { data: await request.json() };
  } catch {
    return { error: "请求体不是合法 JSON" };
  }
}

export async function handleAgentApi(request, env, url) {
  const expected = String(env?.AGENT_API_KEY || "").trim();
  if (!expected) return fail("服务端未配置 AGENT_API_KEY", 500);
  if (!same(tokenOf(request), expected)) return fail("智能体密钥无效", 401);

  const parts = url.pathname
    .slice("/agent/api/".length)
    .replace(/\/+$/, "")
    .split("/");
  if (parts[0] !== "apps") return fail("接口不存在", 404);

  let appid = "";
  try {
    appid = parts[1] ? decodeURIComponent(parts[1]) : "";
  } catch {
    return fail("路径编码不合法", 400);
  }

  if (!appid) {
    if (request.method === "GET") return json({ ok: true, apps: await listApps(env.KV) });
    if (request.method !== "POST") return fail("方法不支持，仅支持 GET, POST", 405);

    const body = await readJson(request);
    if (body.error) return fail(body.error, 400);
    const bad = nameError(body.data?.name);
    if (bad) return fail(bad, 400);

    return json({ ok: true, app: await createApp(env.KV, String(body.data.name).trim()) });
  }

  const existing = await readApp(env.KV, appid);
  if (!existing) return fail("应用不存在", 404);

  if (request.method === "GET") return json({ ok: true, app: existing });

  if (request.method === "PATCH") {
    const body = await readJson(request);
    if (body.error) return fail(body.error, 400);

    const patch = body.data || {};
    if (patch.name !== undefined) {
      const bad = nameError(patch.name);
      if (bad) return fail(bad, 400);
    }

    return json({ ok: true, app: await updateApp(env.KV, appid, patch) });
  }

  if (request.method === "DELETE") {
    await removeApp(env.KV, appid);
    return json({ ok: true, appid, deleted: true });
  }

  return fail("方法不支持，仅支持 GET, PATCH, DELETE", 405);
}
