/**
 * 应用注册表：控制台新建的应用存成 KV 记录 `_app:<appid>`。
 *
 * `_app:` 不是合法 app 前缀（app 必须以小写字母或数字开头），所以注册表本身
 * 不会出现在 /v1 接口里，也不占用任何应用的数据前缀。
 *
 * apikey 形如 `kv.<appid>.<32 位随机 hex>`：自带 appid，校验时不用遍历注册表。
 */

import { randomHex } from "../shared/crypto.js";

const REGISTRY_PREFIX = "_app:";
const APP_PATTERN = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const KEY_PATTERN = /^kv\.([a-z0-9][a-z0-9_-]{0,39})\.[a-f0-9]{32}$/;
const NAME_MAX = 40;
const SLUG_MAX = 32;
const APP_MAX = 40;

const registryKey = appid => `${REGISTRY_PREFIX}${appid}`;

export const makeAppKey = appid => `kv.${appid}.${randomHex(16)}`;

/** 从 apikey 里取出 appid，格式不合法返回 null */
export function parseAppKey(token) {
  const matched = KEY_PATTERN.exec(typeof token === "string" ? token : "");
  return matched ? matched[1] : null;
}

export function nameError(raw) {
  const name = typeof raw === "string" ? raw.trim() : "";
  if (!name) return "名称不能为空";
  if (name.length > NAME_MAX) return `名称不能超过 ${NAME_MAX} 字`;
  if (/[\u0000-\u001f\u007f]/.test(name)) return "名称不能包含控制字符";
  return null;
}

function normalize(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function readApp(kv, appid) {
  const raw = await kv.get(registryKey(appid));
  return raw ? normalize(raw) : null;
}

/** 列出全部应用，按创建时间倒序；KV 单次列表上限 1000 */
export async function listApps(kv) {
  const result = await kv.list({ prefix: REGISTRY_PREFIX, limit: 1000 });
  const rawRecords = await Promise.all((result?.keys || []).map(item => kv.get(item.name)));

  return rawRecords
    .map(raw => (raw ? normalize(raw) : null))
    .filter(Boolean)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function createApp(kv, name) {
  const appid = await pickAppid(kv, name);
  const record = {
    appid,
    name,
    apikey: makeAppKey(appid),
    createdAt: new Date().toISOString(),
  };
  await kv.put(registryKey(appid), JSON.stringify(record));
  return record;
}

/** 改名或换 apikey；appid 是数据前缀，不允许改 */
export async function updateApp(kv, appid, patch = {}) {
  const record = await readApp(kv, appid);
  if (!record) return null;

  const next = { ...record };
  if (typeof patch.name === "string" && patch.name.trim()) next.name = patch.name.trim();
  if (patch.rotateKey) next.apikey = makeAppKey(appid);

  await kv.put(registryKey(appid), JSON.stringify(next));
  return next;
}

export async function removeApp(kv, appid) {
  await kv.delete(registryKey(appid));
}

/** 名称里的 ASCII 片段做 appid；中文等无法转写时退回随机短码 */
const slugOf = name => name
  .toLowerCase()
  .replace(/[^a-z0-9_-]+/g, "-")
  .replace(/^[-_]+/, "")
  .replace(/[-_]+$/, "")
  .replace(/-{2,}/g, "-")
  .slice(0, SLUG_MAX);

async function pickAppid(kv, name) {
  const base = slugOf(name);
  const candidate = base || `app-${randomHex(3)}`;

  let appid = candidate;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    if (!(await readApp(kv, appid))) return appid;
    appid = `${candidate}-${randomHex(2)}`.slice(0, APP_MAX);
  }
  return `app-${randomHex(8)}`;
}
