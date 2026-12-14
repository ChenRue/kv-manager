/**
 * Worker 入口：把 Cloudflare KV 暴露成带鉴权的 HTTP 接口，
 * 供 EdgeOne Pages 等没有 KV（或 KV 还在审核）的项目跨平台读写。
 *
 * 路由：/health、/v1/:app、/v1/:app/:key
 */

import { corsPreflight, fail, json } from "./http.js";
import { requireAuth } from "./auth.js";
import { isApp, keyError, listKeys, readKey, readMany, removeKey, writeKey } from "./store.js";

const HELP = {
  ok: true,
  service: "kv-manager",
  auth: "Authorization: Bearer <KV_TOKEN>（或 X-KV-Token 头）",
  endpoints: {
    "GET /health": "健康检查，无需鉴权",
    "GET /v1/:app?prefix=&limit=&cursor=": "列出某个项目的 key，limit 1-1000，默认 100",
    "GET /v1/:app/:key": "读取值",
    "PUT /v1/:app/:key": "写入值，body 可为原文，或 JSON {value,expirationTtl,expiration,metadata}",
    "DELETE /v1/:app/:key": "删除 key",
    "POST /v1/:app": "批量读，body 为 {keys:[...]}，单次最多 100 个",
  },
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") return corsPreflight();
    if (url.pathname === "/health") return json({ ok: true, service: "kv-manager" });
    if (url.pathname === "/") return json(HELP);
    if (!url.pathname.startsWith("/v1/")) return fail("接口不存在", 404);

    if (!env?.KV) return fail("服务端未绑定 KV 命名空间（wrangler.toml 的 kv_namespaces）", 500);

    const denied = requireAuth(request, env);
    if (denied) return denied;

    const target = parseTarget(url.pathname);
    if (!target) return fail("路径编码不合法", 400);

    const { app, key } = target;
    if (!isApp(app)) return fail("app 只能用小写字母、数字、下划线、短横线（1-40 位，且不以符号开头）", 400);

    if (!key) {
      if (request.method === "GET") {
        return json({ ok: true, app, ...(await listKeys(env.KV, app, url.searchParams)) });
      }
      if (request.method === "POST") return bulkGet(request, env.KV, app);
      return methodNotAllowed("GET, POST");
    }

    const badKey = keyError(key);
    if (badKey) return fail(badKey, 400);

    if (request.method === "GET") {
      const { value, metadata } = await readKey(env.KV, app, key);
      if (value === null) return fail("key 不存在", 404);
      return json({ ok: true, key, value, metadata });
    }

    if (request.method === "PUT") return putValue(request, env.KV, app, key);

    if (request.method === "DELETE") {
      await removeKey(env.KV, app, key);
      return json({ ok: true, key, deleted: true });
    }

    return methodNotAllowed("GET, PUT, DELETE");
  },
};

/** 拆出 `/v1/<app>/<key>`，key 允许带 `/`，整体做一次 URL 解码 */
function parseTarget(pathname) {
  const rest = pathname.slice("/v1/".length);
  const cut = rest.indexOf("/");
  const rawApp = cut === -1 ? rest : rest.slice(0, cut);
  const rawKey = cut === -1 ? "" : rest.slice(cut + 1).replace(/\/+$/, "");
  try {
    return { app: decodeURIComponent(rawApp), key: rawKey ? decodeURIComponent(rawKey) : "" };
  } catch {
    return null;
  }
}

function methodNotAllowed(allow) {
  return json({ ok: false, error: `方法不支持，仅支持 ${allow}` }, 405);
}

/**
 * 写入体两种形态：
 * 1. 纯文本：整段 body 就是值（Content-Type 不是 JSON，或 JSON 里没有 value 字段）
 * 2. JSON 信封：{ value, expirationTtl?, expiration?, metadata? }
 */
function parsePut(raw, contentType = "") {
  const isJsonBody = contentType.includes("application/json");
  if (!isJsonBody || !raw.trim()) return { value: raw };

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { error: "Content-Type 为 JSON 时，body 必须是合法 JSON" };
  }

  const envelope = parsed && typeof parsed === "object" && !Array.isArray(parsed)
    && Object.prototype.hasOwnProperty.call(parsed, "value");
  if (!envelope) return { value: raw };

  return {
    value: typeof parsed.value === "string" ? parsed.value : JSON.stringify(parsed.value ?? null),
    expirationTtl: parsed.expirationTtl,
    expiration: parsed.expiration,
    metadata: parsed.metadata,
  };
}

async function putValue(request, kv, app, key) {
  const parsed = parsePut(await request.text(), request.headers.get("Content-Type"));
  if (parsed.error) return fail(parsed.error, 400);

  const options = {};
  if (parsed.expirationTtl !== undefined) {
    const ttl = Number(parsed.expirationTtl);
    if (!Number.isInteger(ttl) || ttl < 60) return fail("expirationTtl 必须是 ≥60 的整数秒", 400);
    options.expirationTtl = ttl;
  }
  if (parsed.expiration !== undefined) {
    const at = Number(parsed.expiration);
    if (!Number.isInteger(at) || at <= Math.floor(Date.now() / 1000)) {
      return fail("expiration 必须是未来的 Unix 时间戳（秒）", 400);
    }
    options.expiration = at;
  }
  if (parsed.metadata !== undefined) options.metadata = parsed.metadata;

  await writeKey(kv, app, key, parsed.value, options);
  return json({ ok: true, key, size: parsed.value.length, ...options });
}

async function bulkGet(request, kv, app) {
  let body;
  try {
    body = await request.json();
  } catch {
    return fail("请求体不是合法 JSON", 400);
  }

  const keys = body?.keys;
  if (!Array.isArray(keys) || keys.length === 0) return fail("keys 必须是非空数组", 400);
  if (keys.length > 100) return fail("单次最多读取 100 个 key", 400);

  for (const key of keys) {
    if (typeof key !== "string") return fail("keys 里的元素必须是字符串", 400);
    const badKey = keyError(key);
    if (badKey) return fail(badKey, 400);
  }

  return json({ ok: true, app, values: await readMany(kv, app, keys) });
}
