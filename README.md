# KV 管理器 · Workers 版（kv-manager）

> 把 Cloudflare KV 包成一套带鉴权的 HTTP 接口，让 EdgeOne Pages 等平台上的项目远程读写同一份存储。

EdgeOne 的 KV 开通要审核、下发慢，本地的 `functions/` 又拿不到可用的命名空间。这里用单个 Cloudflare Worker 把 KV 暴露成 REST 接口：数据靠路径里的 `<app>` 前缀隔离；再带一个登录后才能进的凭据控制台，按应用发 appid 与 apikey；最后配一个仿 KV 绑定的客户端，EdgeOne 项目里把 `kv` 换成它就能跑。

---

## 功能特性

- 一个 Worker 管所有项目，数据按 `/v1/<app>/<key>` 前缀隔离，互不串数据
- 安全入口：只有访问 `/<ENTRY_PATH>` 才出现登录页，`/`、`/login` 等猜测路径一律 404
- 凭据控制台：入口输密码 → 回到 `/` 看应用列表 → 输入名称即生成 appid 与 apikey
- 每个 apikey 绑定自己的 appid：拿 A 的 apikey 访问 B 的路径直接 403
- 提供 `client/kv-client.js`：`get` / `put` / `delete` / `list` 与 KV 绑定同形，可直接替换 EdgeOne Pages 的 KV
- 写值支持 TTL、绝对过期时间与 metadata，读值带回 metadata
- 列表支持 `prefix` + 游标翻页，批量读一次请求取多个 key（上限 100）
- 令牌、登录密码与入口路径都走 Worker secret/变量，接口无状态，不落库、不写盘
- `GET /health` 免鉴权便于探活；未登录访问 `/` 直接 404，不暴露控制台存在

---

## 环境要求

| 依赖 | 说明 |
| --- | --- |
| Cloudflare 账号 | Workers + KV，免费额度见下方说明 |
| `wrangler` | 命令行部署，用 `npx` 调用，本地无需安装 |
| Node.js 18+ | 仅调用 wrangler 需要 |

免费额度（每天）：读 10 万次、写 1000 次、列表 1000 次。控制台写配置、存提示词够用；高频写入的场景要留意写额度。

---

## 项目结构

```text
kv-manager/
├── wrangler.toml           # Worker 配置：入口、KV 命名空间绑定
├── .dev.vars.example       # 本地凭证模板（.dev.vars 不入库）
├── src/
│   ├── index.js            # 入口：路由分发、参数校验、批量接口
│   ├── api/
│   │   └── auth.js         # 应用 apikey 校验、app 权限收敛
│   ├── console/
│   │   ├── routes.js       # 控制台路由：安全入口、退出、应用凭据接口
│   │   ├── session.js      # 登录态：HMAC 签名 Cookie
│   │   └── pages.js        # 登录页与控制台页面（内联样式与脚本）
│   ├── kv/
│   │   ├── store.js        # KV 读写、`<app>:` 前缀隔离、列表翻页
│   │   └── apps.js         # 应用注册表：appid/apikey 生成与列表
│   └── shared/
│       ├── http.js         # JSON/HTML 响应、错误包装、CORS
│       └── crypto.js       # 定长比较、随机串、HMAC
├── client/
│   └── kv-client.js        # 给其他项目复用的远程 KV 客户端
└── README.md
```

---

## 核心实现逻辑

```text
控制台：/<ENTRY_PATH> 输密码 → 回到 / 看应用列表 → 输入名称 → 生成 appid 与 apikey
EdgeOne Pages Functions / curl / 任意后端
   ├─ Authorization: Bearer <apikey>
   └─ https://<你的域名>/v1/<app>/<key>
        └─ Worker：校验 apikey → 拼物理 key `<app>:<key>` → env.KV
```

**前缀隔离**。整个 Worker 只绑定一个 KV 命名空间，物理 key 统一是 `<app>:<key>`，`app` 就是控制台生成的 appid。这样新增项目不用改 `wrangler.toml`、不用再建命名空间，也不会和别人的 key 撞车；返回给调用方的 key 已经去掉前缀，看起来和原生 KV 一致。

**应用与凭据**。控制台新建应用时把记录写成 KV 的 `_app:<appid>`，value 是 `{appid,name,apikey,createdAt}`。`_app:` 不是合法的 app 前缀（app 必须以小写字母或数字开头），所以注册表不会出现在 `/v1` 接口里，也不占用任何应用的数据空间。apikey 形如 `kv.<appid>.<32 位随机 hex>`，自带 appid，鉴权时直接按 appid 取记录比对，不用遍历注册表。名称里的 ASCII 片段会转成 appid（`My Demo App` → `my-demo-app`），中文等无法转写时退回 `app-` 加随机短码。

**令牌**。接口只认应用 apikey（`kv.<appid>.<32 位 hex>`）：apikey 来自控制台，自带 appid，只能读写自己那个 app。比较走定长循环，不按字符提前返回。用 A 的 apikey 访问 B 的路径返回 403，不是 401，方便区分「令牌错」和「越权」。

**登录态**。`ADMIN_PASSWORD` 是控制台密码，登录成功后写一个 HMAC-SHA256 签名的 Cookie（`<过期秒>.<签名>`，12 小时），HttpOnly + SameSite=Lax，服务端不存会话。签名或过期时间被改过一律按未登录处理。

**安全入口**。登录页挂在 `/<ENTRY_PATH>`，路径名由 Worker 变量 `ENTRY_PATH` 决定（只写名称，8 位以上字母数字，不符合规则视为未配置）。未登录访问 `/`、访问 `/login` 或其他任何猜测路径都返回纯文本 404，页面里没有任何指向入口的链接；只有入口地址正确时才会渲染登录表单。登录成功回到 `/` 才是控制台；换掉 `ENTRY_PATH` 或 `ADMIN_PASSWORD` 后旧入口与旧 Cookie 立即失效。

**写入体两种形态**。`Content-Type` 不是 JSON，或 JSON 里没有 `value` 字段时，整段 body 就是值；JSON 信封 `{value, expirationTtl, expiration, metadata}` 则用来带 TTL / 过期时间 / metadata。`expirationTtl` 最小 60 秒，与 Cloudflare KV 的下限一致。

**列表**。游标由 Cloudflare 生成，Worker 只把 `cursor` 原样透传，不自己编解码；返回体同时给 `list_complete`，客户端再补一个 `complete` 兼容 EdgeOne 的写法。

---

## 模块与接口说明

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/` | 控制台首页；未登录直接 404（只认安全入口） |
| `GET` | `/<ENTRY_PATH>` | 安全入口（登录页），已登录跳转 `/` |
| `POST` | `/<ENTRY_PATH>` | 表单提交密码，成功后写会话 Cookie 并回到 `/` |
| `POST` | `/logout` | 退出登录，清 Cookie 后跳回安全入口 |
| `GET` | `/admin/api/apps` | 列出全部应用（需登录 Cookie） |
| `POST` | `/admin/api/apps` | 新建应用，body `{"name":"..."}`，返回 appid 与 apikey（需登录 Cookie） |
| `GET` | `/agent/api` | 接口总览：列出全部方法与调用说明（需 `AGENT_API_KEY`） |
| `GET` | `/agent/api/apps` | 列出全部应用（需 `AGENT_API_KEY`） |
| `POST` | `/agent/api/apps` | 新建应用，body `{"name":"..."}` |
| `GET` | `/agent/api/apps/:appid` | 查看单个应用 |
| `PATCH` | `/agent/api/apps/:appid` | 改名 `{"name":"新名字"}`，或换 apikey `{"rotateKey":true}`，可同时传 |
| `DELETE` | `/agent/api/apps/:appid` | 删除应用记录（不动该 app 已存的数据） |
| `GET` | `/health` | 健康检查，免鉴权，返回 `{"ok":true,"service":"kv-manager"}` |
| `GET` | `/v1/:app?prefix=&limit=&cursor=` | 列出某个项目的 key，`limit` 1-1000，默认 100 |
| `GET` | `/v1/:app/:key` | 读取值，key 允许带 `/`；不存在返回 404 |
| `PUT` | `/v1/:app/:key` | 写入值，body 为原文或 JSON 信封 |
| `DELETE` | `/v1/:app/:key` | 删除 key（幂等） |
| `POST` | `/v1/:app` | 批量读，body `{"keys":[...]}`，单次最多 100 个 |
| `OPTIONS` | 任意 | 跨域预检，返回 204 |

`/v1` 下的请求必须带下列任一凭证：

```text
Authorization: Bearer <apikey>
X-KV-Token: <apikey>
```

`apikey` 用控制台里生成的，路径里的 `<app>` 必须和 apikey 里的 appid 一致。`/admin/api` 走登录 Cookie，`/agent/api` 走 `Authorization: Bearer <AGENT_API_KEY>`（智能体用）。控制台里可以直接开关智能体接口、复制 api key 和一段现成提示词；关掉后 `/agent/api` 全部返回 403。

智能体增删改查示例：

```bash
KEY="Bearer <AGENT_API_KEY>"
BASE="https://<你的域名>/agent/api/apps"

curl -H "Authorization: $KEY" "https://<你的域名>/agent/api"             # 先读全部接口说明
curl -H "Authorization: $KEY" "$BASE"                                   # 查全部
curl -X POST -H "Authorization: $KEY" -H "Content-Type: application/json" \
  -d '{"name":"新应用"}' "$BASE"                                        # 增
curl -X PATCH -H "Authorization: $KEY" -H "Content-Type: application/json" \
  -d '{"name":"改名","rotateKey":true}' "$BASE/<appid>"                 # 改
curl -X DELETE -H "Authorization: $KEY" "$BASE/<appid>"                 # 删
```

常用写法：

```bash
# 写原文（KV_APIKEY 是控制台里 free-agent-hub 那把 apikey）
curl -X PUT "https://<你的域名>/v1/free-agent-hub/site_entry" \
  -H "Authorization: Bearer $KV_APIKEY" \
  -H "Content-Type: text/plain" \
  --data-raw "我的入口口令"

# 写 JSON 并带 TTL
curl -X PUT "https://<你的域名>/v1/free-agent-hub/provider_config" \
  -H "Authorization: Bearer $KV_APIKEY" \
  -H "Content-Type: application/json" \
  --data-raw '{"value":"{\"providers\":[]}","expirationTtl":86400}'

# 读 / 列 / 批量读
curl -H "Authorization: Bearer $KV_APIKEY" \
  "https://<你的域名>/v1/free-agent-hub/provider_config"
curl -H "Authorization: Bearer $KV_APIKEY" \
  "https://<你的域名>/v1/free-agent-hub?prefix=app_&limit=50"
curl -X POST "https://<你的域名>/v1/free-agent-hub" \
  -H "Authorization: Bearer $KV_APIKEY" \
  -H "Content-Type: application/json" \
  --data-raw '{"keys":["site_entry","provider_config"]}'
```

响应统一是 `{"ok":true,...}` / `{"ok":false,"error":"原因"}`；读缺失的 key 返回 404，批量读里缺失的 key 给 `null`。

配置项：

| 键 | 值 |
| --- | --- |
| `name` | `kv-manager` |
| `main` | `src/index.js` |
| `kv_namespaces.binding` | `KV` |
| `kv_namespaces.id` | `wrangler kv namespace create KV` 输出的 id |
| secret `ADMIN_PASSWORD` | 控制台登录密码 |
| secret `AGENT_API_KEY` | 智能体调用 `/agent/api/apps` 的密钥 |
| 变量 `ENTRY_PATH` | 安全入口名称，访问 `/<ENTRY_PATH>` 才出现登录页；不设置则入口关闭（全 404） |

---

## 如何启动

**首次部署**

```bash
git clone git@github.com:ChenRue/kv-manager.git
cd kv-manager
npx wrangler kv namespace create KV     # 记下输出的 id
# 把 id 填进 wrangler.toml 的 [[kv_namespaces]]，替换 REPLACE_WITH_KV_NAMESPACE_ID
npx wrangler deploy
npx wrangler secret put ADMIN_PASSWORD  # 控制台登录密码
npx wrangler secret put AGENT_API_KEY   # 智能体接口密钥
npx wrangler secret put ENTRY_PATH      # 安全入口名称，自定义，如 app-entry-xxxxxx
```

部署完成后访问 `https://<你的域名>/health`，返回 `{"ok":true,...}` 即通。控制台不在 `/`：你设置 `ENTRY_PATH` 后访问 `https://<你的域名>/<ENTRY_PATH>` 才会出现登录页，输密码后回到 `/` 才是应用列表；未登录访问 `/`、`/login` 一律 404。

本仓库已接入 Workers Builds（生产分支 `main`，推 `main` 自动跑 `npx wrangler deploy`），`wrangler.toml` 里的命名空间 id 也已填好。线上域名、安全入口等配置不写进仓库，统一记录在本机 `.agents/Docs` 下。

**本地开发**

```bash
cd kv-manager
cp .dev.vars.example .dev.vars          # 填 ADMIN_PASSWORD、AGENT_API_KEY 与 ENTRY_PATH
npx wrangler dev                        # 默认 http://localhost:8787
```

本地模式把 KV 存在 `.wrangler/state`，与线上数据不通，适合联调接口；要和线上同一份数据用 `npx wrangler dev --remote`。

**接入 EdgeOne 项目**

1. 把 [client/kv-client.js](client/kv-client.js) 复制到目标项目的 `functions/_lib/` 下
2. 在 EdgeOne 项目里配置环境变量 `KV_ENDPOINT`（Worker 域名）与 `KV_APIKEY`（该应用在控制台生成的 apikey）
3. 把原来直接取绑定的地方换成「有绑定用绑定，没有就退回远程」

以 `free-agent-hub` 为例，`functions/_lib/kv.js` 旁边加一个入口：

```js
import { resolveKV } from './kv.js';
import { createKVClient } from './kv-client.js';

export function resolveStore(env) {
  const local = resolveKV(env);
  if (local) return local;

  if (env.KV_ENDPOINT && env.KV_APIKEY) {
    return createKVClient({
      endpoint: env.KV_ENDPOINT,
      app: 'free-agent-hub',
      token: env.KV_APIKEY,
    });
  }
  return null;
}
```

之后把 `resolveKV(env)` 的调用改成 `resolveStore(env)` 即可，`readJSON` / `listApps` / `putApp` 这些上层代码一行都不用动。`app` 必须和控制台生成 apikey 时的 appid 一致，否则读不到之前写的数据。

---

## 如何关闭

- 停止服务：`npx wrangler delete`，或在控制台删除 Worker
- 立即失效调用方：在控制台删掉对应应用的 `_app:<appid>` 记录（或换掉该 appid），没更新 apikey 的调用方立刻 401
- 只清数据：在控制台进入该 KV 命名空间按前缀（`<app>:`）删除，不影响 Worker 本身
- 本地停服：`Ctrl+C` 结束 `wrangler dev`

---

## 常见问题

**Q：返回 401「令牌无效」**

- 接口只认应用 apikey，请从控制台复制完整串（`kv.<appid>.<32 位 hex>`），少一段或带空格都会 401

**Q：返回 403「该 apikey 只能访问自己的 app」**

- 路径里的 `<app>` 和 apikey 里的 appid 不一致。把路径改成自己的 appid，或者去控制台为该 appid 重新生成凭据

**Q：访问 `/` 或 `/login` 返回 404，控制台打不开**

- 这是设计如此，控制台只认安全入口。检查 Worker 变量 `ENTRY_PATH` 有没有设、是否和访问的路径一致（只写名称，路由是 `/<ENTRY_PATH>`，8 位以上字母数字）

**Q：控制台一直弹回安全入口**

- Cookie 是 HMAC 签名的，改过 `ADMIN_PASSWORD` 或 `ENTRY_PATH` 后旧 Cookie 立即失效；重新登录即可

**Q：返回 500「服务端未绑定 KV 命名空间」**

- `wrangler.toml` 里 `id` 还是占位符，或部署时用了别的配置文件

**Q：写进去的数据在别的项目里读不到**

- 检查路径里的 `<app>` 是否一致。前缀就是隔离边界，`free-agent-hub` 和 `freeagent` 是两个独立空间

**Q：列表只返回一部分 key**

- 单页最多 1000 条，响应里的 `cursor` 非空就得继续请求；`client/kv-client.js` 的 `list()` 已把 `cursor` 透出

**Q：本地能读，线上读不到**

- 本地 `wrangler dev` 默认用本地存储，和线上是两份数据；要连线上加 `--remote`

**Q：会不会被人扫到接口**

- `/v1` 没令牌一律 401；控制台未登录时 `/` 与猜测路径都是 404，登录页只在 `/<ENTRY_PATH>`。但域名是公开的，apikey 与 `ENTRY_PATH` 不要写进前端页面或公开仓库，泄露了就在控制台重新生成 apikey、换 `ENTRY_PATH` 即可

**Q：能不能直接给浏览器用**

- 可以，已带 `Access-Control-Allow-Origin: *`。但 apikey 会暴露在前端，只建议自己本机调试时这样做

**Q：一个 key 能放多大**

- Cloudflare KV 单值上限 25 MiB，key 上限 512 字节；这里把 key 收到 480 字节并拒绝控制字符

---

## 声明

- 个人自用工具，不对外开放注册，令牌等同账号密码，泄露即轮换
- 只做 KV 的读写转发，不缓存、不落盘、不记录请求体
- 免费额度有限（每天 1000 次写、10 万次读），不要拿它跑高频写入的业务
