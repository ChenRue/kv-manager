/**
 * 智能体接口：用 AGENT_API_KEY 增删改查应用凭据，并给出全部接口说明。
 *
 * - `GET /agent/api` 返回接口文档，智能体先读它再操作
 * - 应用注册表只动 `_app:<appid>`，不碰应用数据（`<appid>:<key>`）
 * - 可在控制台关闭，关闭后所有 `/agent/api` 请求 403
 */

import { fail, json } from "../shared/http.js";
import { createApp, listApps, nameError, readApp, removeApp, updateApp } from "../kv/apps.js";
import { readAgentEnabled } from "../kv/settings.js";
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

/** 接口文档：智能体拿到 key 后第一件事就是读这里 */
const docsOf = origin => ({
  ok: true,
  service: "kv-manager",
  auth: "Authorization: Bearer <AGENT_API_KEY>，也可用 X-Agent-Key",
  base: `${origin}/agent/api`,
  endpoints: [
    {
      method: "GET",
      path: "/agent/api",
      auth: "AGENT_API_KEY",
      desc: "接口总览，返回本文档",
    },
    {
      method: "GET",
      path: "/agent/api/apps",
      auth: "AGENT_API_KEY",
      desc: "列出全部应用，返回 appid、name、apikey、createdAt",
      example: `curl -H "Authorization: Bearer $KEY" ${origin}/agent/api/apps`,
    },
    {
      method: "POST",
      path: "/agent/api/apps",
      auth: "AGENT_API_KEY",
      body: { name: "应用名称，1-40 字" },
      desc: "新建应用，自动生成 appid 与 apikey",
      example: `curl -X POST -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" -d '{"name":"新应用"}' ${origin}/agent/api/apps`,
    },
    {
      method: "GET",
      path: "/agent/api/apps/:appid",
      auth: "AGENT_API_KEY",
      desc: "查看单个应用",
    },
    {
      method: "PATCH",
      path: "/agent/api/apps/:appid",
      auth: "AGENT_API_KEY",
      body: { name: "可选，改名", rotateKey: "可选，true 表示换一把 apikey" },
      desc: "更新应用；appid 是数据前缀，不能改",
      example: `curl -X PATCH -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" -d '{"rotateKey":true}' ${origin}/agent/api/apps/<appid>`,
    },
    {
      method: "DELETE",
      path: "/agent/api/apps/:appid",
      auth: "AGENT_API_KEY",
      desc: "删除应用注册记录，该 app 已写入的 KV 数据保留",
    },
    {
      method: "GET",
      path: "/v1/:appid?prefix=&limit=&cursor=",
      auth: "该应用自己的 apikey",
      desc: "列出该 app 下的 key，limit 1-1000，默认 100",
    },
    {
      method: "GET",
      path: "/v1/:appid/:key",
      auth: "该应用自己的 apikey",
      desc: "读取值，不存在返回 404",
    },
    {
      method: "PUT",
      path: "/v1/:appid/:key",
      auth: "该应用自己的 apikey",
      body: "原文，或 {value, expirationTtl, expiration, metadata}",
      desc: "写入值；expirationTtl 最小 60 秒",
      example: `curl -X PUT -H "Authorization: Bearer $APP_KEY" -H "Content-Type: text/plain" --data-raw "hello" ${origin}/v1/<appid>/<key>`,
    },
    {
      method: "DELETE",
      path: "/v1/:appid/:key",
      auth: "该应用自己的 apikey",
      desc: "删除 key",
    },
    {
      method: "POST",
      path: "/v1/:appid",
      auth: "该应用自己的 apikey",
      body: { keys: ["key1", "key2"] },
      desc: "批量读，单次最多 100 个 key",
    },
  ],
  notes: [
    "响应统一是 {\"ok\":true,...} / {\"ok\":false,\"error\":\"原因\"}",
    "/v1 数据接口用各应用自己的 apikey，不是 AGENT_API_KEY",
    "删除应用只删注册记录，KV 数据仍在",
  ],
});

export async function handleAgentApi(request, env, url) {
  const expected = String(env?.AGENT_API_KEY || "").trim();
  if (!expected) return fail("服务端未配置 AGENT_API_KEY", 500);
  if (!same(tokenOf(request), expected)) return fail("智能体密钥无效", 401);
  if (!(await readAgentEnabled(env.KV))) return fail("智能体接口已关闭", 403);

  const rest = url.pathname
    .slice("/agent/api".length)
    .replace(/^\/+|\/+$/g, "");

  if (!rest) {
    if (request.method !== "GET") return fail("方法不支持，仅支持 GET", 405);
    return json(docsOf(url.origin));
  }

  const parts = rest.split("/");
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
