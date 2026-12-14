/**
 * 控制台登录态：密码取 ADMIN_PASSWORD，Cookie 是 HMAC 签名，服务端不存会话。
 *
 * Cookie 值形如 `<过期秒>.<签名>`，只放 HttpOnly + SameSite=Lax，篡改或过期都按未登录处理。
 */

import { hmacHex, same } from "../shared/crypto.js";

const COOKIE = "kv_admin";
const MAX_AGE = 12 * 60 * 60;

export const adminPassword = env => String(env?.ADMIN_PASSWORD || "").trim();

function cookieOf(request) {
  const header = request.headers.get("Cookie") || "";
  for (const part of header.split(";")) {
    const cut = part.indexOf("=");
    if (cut === -1) continue;
    if (part.slice(0, cut).trim() === COOKIE) return decodeURIComponent(part.slice(cut + 1).trim());
  }
  return "";
}

export async function isLoggedIn(request, env) {
  const secret = adminPassword(env);
  if (!secret) return false;

  const [exp, signature] = cookieOf(request).split(".");
  if (!/^\d+$/.test(exp || "") || !signature) return false;
  if (Number(exp) * 1000 <= Date.now()) return false;

  return same(await hmacHex(secret, exp), signature);
}

export async function sessionCookie(env, secure) {
  const exp = String(Math.floor(Date.now() / 1000) + MAX_AGE);
  const value = `${exp}.${await hmacHex(adminPassword(env), exp)}`;
  const flags = `Path=/; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE}`;
  return `${COOKIE}=${value}; ${flags}${secure ? "; Secure" : ""}`;
}

export const clearedCookie = secure =>
  `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? "; Secure" : ""}`;
