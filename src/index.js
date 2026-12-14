/**
 * Worker 入口：
 * - `/login` 安全入口，`/` 应用凭据控制台（Cookie 会话）
 * - `/v1/:app`、`/v1/:app/:key` 带鉴权的 KV 读写接口
 */

import { corsPreflight, fail, json } from "./shared/http.js";
import { authorize } from "./api/auth.js";
import { handleAgentApi } from "./api/agent.js";
import {
  entryPage,
  entryPath,
  handleAdminApi,
  handleLogin,
  handleLogout,
  notFoundResponse,
  rootPage,
} from "./console/routes.js";
import { isApp, keyError, listKeys, readKey, readMany, removeKey, writeKey } from "./kv/store.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, "") || "/";

    if (request.method === "OPTIONS") return corsPreflight();
    if (pathname === "/health") return json({ ok: true, service: "kv-manager" });

    // 安全入口：只有知道 ENTRY_PATH 的人才能打开登录页；首页在未登录时直接当作不存在
    const entry = entryPath(env);
    if (entry && pathname === `/${entry}`) {
      if (request.method === "POST") return handleLogin(request, env, url);
      if (request.method !== "GET" && request.method !== "HEAD") return fail("方法不支持，仅支持 GET, POST", 405);
      return entryPage(request, env);
    }

    if (pathname === "/logout" && request.method === "POST") return handleLogout(request, env, url);
    if (pathname === "/") return rootPage(request, env);

    const isAgent = pathname === "/agent/api" || pathname.startsWith("/agent/api/");
    const isApi = pathname.startsWith("/v1/") || pathname.startsWith("/admin/api/") || isAgent;
    if (!isApi) return notFoundResponse();
    if (!env?.KV) return fail("服务端未绑定 KV 命名空间（wrangler.toml 的 kv_namespaces）", 500);

    if (pathname.startsWith("/admin/api/")) return handleAdminApi(request, env, url);
    if (isAgent) return handleAgentApi(request, env, url);

    const auth = await authorize(request, env);
    if (auth.error) return auth.error;

    const target = parseTarget(pathname);
    if (!target) return fail("路径编码不合法", 400);

    const { app, key } = target;
    if (!isApp(app)) return fail("app 只能用小写字母、数字、下划线、短横线（1-40 位，且不以符号开头）", 400);
    if (auth.app !== app) return fail("该 apikey 只能访问自己的 app", 403);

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
