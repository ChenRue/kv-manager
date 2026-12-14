/**
 * KV 读写的薄封装：物理 key 统一加 `<app>:` 前缀，一个命名空间按项目隔离。
 *
 * 逻辑 app 段只允许小写字母、数字、下划线与短横线；key 不加限制（可以带 `/`），
 * 只校验长度与控制字符，保持和 Cloudflare KV 原生行为一致。
 */

const APP_PATTERN = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const MAX_KEY_BYTES = 480;

export const isApp = app => APP_PATTERN.test(app);

export const scoped = (app, key) => `${app}:${key}`;

const unscoped = (app, name) => (name.startsWith(`${app}:`) ? name.slice(app.length + 1) : name);

export function keyError(key) {
  if (!key) return "key 不能为空";
  if (new TextEncoder().encode(key).byteLength > MAX_KEY_BYTES) {
    return `key 过长，UTF-8 编码不超过 ${MAX_KEY_BYTES} 字节`;
  }
  if (/[\u0000-\u001f\u007f]/.test(key)) return "key 不能包含控制字符";
  return null;
}

export async function readKey(kv, app, key) {
  const result = await kv.getWithMetadata(scoped(app, key));
  return {
    value: typeof result?.value === "string" ? result.value : null,
    metadata: result?.metadata ?? null,
  };
}

/** 批量读，返回 { key: value|null }；KV 单次批量上限 100，交给调用方控制 */
export async function readMany(kv, app, keys) {
  const values = await Promise.all(keys.map(async key => (await readKey(kv, app, key)).value));
  return Object.fromEntries(keys.map((key, index) => [key, values[index]]));
}

export async function writeKey(kv, app, key, value, options) {
  await kv.put(scoped(app, key), value, options);
}

export async function removeKey(kv, app, key) {
  await kv.delete(scoped(app, key));
}

export async function listKeys(kv, app, searchParams) {
  const prefix = searchParams.get("prefix") || "";
  const cursor = searchParams.get("cursor") || "";
  const options = { limit: clampLimit(searchParams.get("limit")), prefix: scoped(app, prefix) };
  if (cursor) options.cursor = cursor;

  const result = await kv.list(options);
  const keys = (result?.keys || []).map(item => ({
    name: unscoped(app, item.name),
    expiration: item.expiration ?? null,
    metadata: item.metadata ?? null,
  }));
  const complete = Boolean(result?.list_complete ?? result?.complete);

  return { keys, list_complete: complete, cursor: complete ? null : result?.cursor || null };
}

const clampLimit = raw => {
  const value = Number.parseInt(raw ?? "", 10);
  if (!Number.isFinite(value)) return 100;
  return Math.min(Math.max(value, 1), 1000);
};
