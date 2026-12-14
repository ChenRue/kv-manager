/** 控制台路由：安全入口（登录页）、退出、应用凭据接口。 */

import { fail, html, json, redirect } from "../shared/http.js";
import { createApp, listApps, nameError } from "../kv/apps.js";
import { adminPassword, clearedCookie, isLoggedIn, sessionCookie } from "./session.js";
import { consolePage, loginPage, notFoundPage } from "./pages.js";
import { same } from "../shared/crypto.js";
import { readAgentEnabled, writeAgentEnabled } from "../kv/settings.js";

const NO_PASSWORD = "服务端未配置 ADMIN_PASSWORD，无法登录";
const ENTRY_PATTERN = /^[a-z0-9][a-z0-9_-]{5,63}$/i;

/** 拦截响应：404 状态 + 统一样式的拦截页 */
export const notFoundResponse = () => html(notFoundPage(), 404);

/** 安全入口名称：ENTRY_PATH 只写名称，路由里拼成 /<名称>；不合法视为未配置 */
export function entryPath(env) {
  const raw = String(env?.ENTRY_PATH || "").trim().replace(/^\/+|\/+$/g, "");
  return ENTRY_PATTERN.test(raw) ? raw : "";
}

/** 首页：只有登录后才渲染控制台，其余一律当作不存在，不暴露入口 */
export async function rootPage(request, env) {
  if (!(await isLoggedIn(request, env))) return notFoundResponse();
  return html(consolePage());
}

export async function entryPage(request, env) {
  const entry = entryPath(env);
  if (!entry) return notFoundResponse();
  if (await isLoggedIn(request, env)) return redirect("/");

  const action = `/${entry}`;
  if (!adminPassword(env)) return html(loginPage({ action, error: NO_PASSWORD }), 500);
  return html(loginPage({ action }));
}

export async function handleLogin(request, env, url) {
  const entry = entryPath(env);
  if (!entry) return notFoundResponse();

  const password = adminPassword(env);
  const action = `/${entry}`;
  if (!password) return html(loginPage({ action, error: NO_PASSWORD }), 500);

  let form;
  try {
    form = await request.formData();
  } catch {
    return html(loginPage({ action, error: "请求格式不正确，请重新输入密码" }), 400);
  }

  const input = String(form.get("password") || "").trim();
  if (!input || !same(input, password)) {
    return html(loginPage({ action, error: "密码不正确，请重新输入" }), 401);
  }

  const cookie = await sessionCookie(env, url.protocol === "https:");
  return redirect("/", { "Set-Cookie": cookie });
}

export function handleLogout(request, env, url) {
  const entry = entryPath(env);
  return redirect(entry ? `/${entry}` : "/", { "Set-Cookie": clearedCookie(url.protocol === "https:") });
}

export async function handleAdminApi(request, env, url) {
  if (!(await isLoggedIn(request, env))) return fail("登录已失效，请重新登录", 401);

  const resource = url.pathname.slice("/admin/api/".length).replace(/\/+$/, "");
  if (resource === "config" && request.method === "GET") {
    return json({
      ok: true,
      agentKey: String(env.AGENT_API_KEY || "").trim(),
      agentEnabled: await readAgentEnabled(env.KV),
    });
  }

  if (resource === "agent" && request.method === "POST") {
    let body;
    try {
      body = await request.json();
    } catch {
      return fail("请求体不是合法 JSON", 400);
    }
    if (typeof body?.enabled !== "boolean") return fail("enabled 必须是布尔值", 400);

    await writeAgentEnabled(env.KV, body.enabled);
    return json({ ok: true, agentEnabled: body.enabled });
  }

  if (resource !== "apps") return fail("接口不存在", 404);

  if (request.method === "GET") {
    return json({ ok: true, apps: await listApps(env.KV) });
  }

  if (request.method === "POST") {
    let body;
    try {
      body = await request.json();
    } catch {
      return fail("请求体不是合法 JSON", 400);
    }

    const bad = nameError(body?.name);
    if (bad) return fail(bad, 400);

    return json({ ok: true, app: await createApp(env.KV, String(body.name).trim()) });
  }

  return json({ ok: false, error: "方法不支持，仅支持 GET, POST" }, 405);
}
