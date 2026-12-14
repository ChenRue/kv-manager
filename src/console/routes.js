/** 控制台路由：登录页、登录/退出、应用凭据接口。 */

import { fail, html, json, redirect } from "../shared/http.js";
import { createApp, listApps, nameError } from "../kv/apps.js";
import { adminPassword, clearedCookie, isLoggedIn, sessionCookie } from "./session.js";
import { consolePage, loginPage } from "./pages.js";
import { same } from "../shared/crypto.js";

const NO_PASSWORD = "服务端未配置 ADMIN_PASSWORD 或 KV_TOKEN，无法登录";

export async function rootPage(request, env) {
  if (!(await isLoggedIn(request, env))) return redirect("/login");
  return html(consolePage());
}

export async function entryPage(request, env) {
  if (await isLoggedIn(request, env)) return redirect("/");
  if (!adminPassword(env)) return html(loginPage({ error: NO_PASSWORD }), 500);
  return html(loginPage());
}

export async function handleLogin(request, env, url) {
  const password = adminPassword(env);
  if (!password) return html(loginPage({ error: NO_PASSWORD }), 500);

  let form;
  try {
    form = await request.formData();
  } catch {
    return html(loginPage({ error: "请求格式不正确，请重新输入密码" }), 400);
  }

  const input = String(form.get("password") || "").trim();
  if (!input || !same(input, password)) {
    return html(loginPage({ error: "密码不正确，请重新输入" }), 401);
  }

  const cookie = await sessionCookie(env, url.protocol === "https:");
  return redirect("/", { "Set-Cookie": cookie });
}

export function handleLogout(request, env, url) {
  return redirect("/login", { "Set-Cookie": clearedCookie(url.protocol === "https:") });
}export async function handleAdminApi(request, env, url) {
  if (!(await isLoggedIn(request, env))) return fail("登录已失效，请重新登录", 401);

  const resource = url.pathname.slice("/admin/api/".length).replace(/\/+$/, "");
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
