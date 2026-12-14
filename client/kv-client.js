/**
 * 远程 KV 客户端：把 kv-manager Worker 包装成和 KV 绑定同形的对象
 * （get / put / delete / list），EdgeOne Pages Functions 里可直接替换原生 KV 绑定。
 *
 * 用法（functions/_lib/remote-kv.js 之类的文件里）：
 *
 *   import { createKVClient } from './kv-client.js';
 *
 *   export function resolveRemoteKV(env) {
 *     if (!env.KV_ENDPOINT || !env.KV_TOKEN) return null;
 *     return createKVClient({ endpoint: env.KV_ENDPOINT, app: 'free-agent-hub', token: env.KV_TOKEN });
 *   }
 *
 * 环境变量：KV_ENDPOINT 填 Worker 域名（https://kv-manager.xxx.workers.dev），
 * KV_TOKEN 填控制台里为该应用生成的 apikey（主令牌 KV_TOKEN 也能用，但不建议下发到各项目）。
 * app 就是前缀，必须和生成 apikey 时的 appid 一致。
 */

const trimSlash = value => String(value || "").replace(/\/+$/, "");

async function readBody(response) {
  const raw = await response.text();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return { raw };
  }
}

export function createKVClient({ endpoint, app, token, timeout = 10000 } = {}) {
  if (!endpoint) throw new Error("createKVClient 缺少 endpoint");
  if (!app) throw new Error("createKVClient 缺少 app");
  if (!token) throw new Error("createKVClient 缺少 token");

  const base = `${trimSlash(endpoint)}/v1/${encodeURIComponent(app)}`;

  async function request(path, init = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await fetch(`${base}${path}`, {
        ...init,
        signal: controller.signal,
        headers: { Authorization: `Bearer ${token}`, ...(init.headers || {}) },
      });
      return { response, data: await readBody(response) };
    } finally {
      clearTimeout(timer);
    }
  }

  function ensure({ response, data }) {
    if (!response.ok) {
      const detail = data?.error || data?.raw || `HTTP ${response.status}`;
      throw new Error(`远程 KV 请求失败：${detail}`);
    }
    return data;
  }

  return {
    async get(key, options = {}) {
      const result = await request(`/${encodeURIComponent(key)}`);
      if (result.response.status === 404) return null;

      const value = ensure(result).value;
      if (value === null || value === undefined) return null;
      if (options.type === "json") {
        try {
          return JSON.parse(value);
        } catch {
          return null;
        }
      }
      return value;
    },

    async put(key, value, options = {}) {
      const payload = { value: typeof value === "string" ? value : JSON.stringify(value) };
      if (options.expiration) payload.expiration = options.expiration;
      if (options.expirationTtl) payload.expirationTtl = options.expirationTtl;
      if (options.metadata) payload.metadata = options.metadata;

      ensure(await request(`/${encodeURIComponent(key)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }));
      return null;
    },

    async delete(key) {
      ensure(await request(`/${encodeURIComponent(key)}`, { method: "DELETE" }));
      return null;
    },

    async list(options = {}) {
      const params = new URLSearchParams();
      if (options.prefix) params.set("prefix", options.prefix);
      if (options.limit) params.set("limit", String(options.limit));
      if (options.cursor) params.set("cursor", options.cursor);

      const query = params.toString();
      const data = ensure(await request(query ? `?${query}` : ""));

      return {
        keys: (data.keys || []).map(item => ({
          name: item.name,
          expiration: item.expiration ?? undefined,
          metadata: item.metadata ?? undefined,
        })),
        // Workers KV 叫 list_complete，EdgeOne 的写法是 complete，两个都给
        list_complete: Boolean(data.list_complete),
        complete: Boolean(data.list_complete),
        cursor: data.cursor || undefined,
      };
    },
  };
}

/** 优先用平台 KV 绑定，没有绑定时退回远程 Worker */
export function attachKV(env, app, binding = null) {
  if (binding) return binding;
  if (!env?.KV_ENDPOINT || !env?.KV_TOKEN) return null;
  return createKVClient({ endpoint: env.KV_ENDPOINT, app, token: env.KV_TOKEN });
}
