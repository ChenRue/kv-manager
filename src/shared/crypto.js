/** 令牌比较、随机串与 HMAC 签名：apikey 校验和登录态共用。 */

const encoder = new TextEncoder();

const hexOf = buffer => Array.from(new Uint8Array(buffer), byte => byte.toString(16).padStart(2, "0")).join("");

/** 定长比较，避免按字符提前返回泄露长度与前缀 */
export function same(a, b) {
  const left = typeof a === "string" ? a : "";
  const right = typeof b === "string" ? b : "";
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return diff === 0;
}

export const randomHex = (bytes = 16) => hexOf(crypto.getRandomValues(new Uint8Array(bytes)));

export async function hmacHex(secret, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return hexOf(await crypto.subtle.sign("HMAC", key, encoder.encode(message)));
}
