# KV 管理器 · Workers 版（kv-manager）

> 把 Cloudflare KV 包成一套带鉴权的 HTTP 接口，让 EdgeOne Pages 等平台上的项目远程读写同一份存储。

EdgeOne 的 KV 开通要审核、下发慢，本地的 `functions/` 又拿不到可用的命名空间。这里用单个 Cloudflare Worker 把 KV 暴露成 REST 接口：所有项目共用一套令牌，靠路径里的 `<app>` 前缀隔离数据；再配一个仿 KV 绑定的客户端，EdgeOne 项目里把 `kv` 换成它就能跑。

---

## 功能特性

- 一套 Worker 一套令牌，多个项目按 `/v1/<app>/<key>` 前缀隔离，互不串数据
- 提供 `client/kv-client.js`：`get` / `put` / `delete` / `list` 与 KV 绑定同形，可直接替换 EdgeOne Pages 的 KV
- 写值支持 TTL、绝对过期时间与 metadata，读值带回 metadata
- 列表支持 `prefix` + 游标翻页，批量读一次请求取多个 key（上限 100）
- 令牌走 Worker secret，接口无状态，不落库、不写盘
- `GET /` 返回自描述路由表，`GET /health` 免鉴权，便于探活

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
│   ├── index.js            # 路由分发、参数校验、批量接口
│   ├── http.js             # JSON 响应、错误包装、CORS
│   ├── auth.js             # Bearer 令牌校验（定长比较）
│   └── store.js            # KV 读写、`<app>:` 前缀隔离、列表翻页
├── client/
│   └── kv-client.js        # 给其他项目复用的远程 KV 客户端
└── README.md
```

---

## 核心实现逻辑

```text
EdgeOne Pages Functions / curl / 任意后端
   ├─ Authorization: Bearer <KV_TOKEN>
   └─ https://kv-manager.<子域>.workers.dev/v1/<app>/<key>
        └─ Worker：校验令牌 → 拼物理 key `<app>:<key>` → env.KV
```

**前缀隔离**。整个 Worker 只绑定一个 KV 命名空间，物理 key 统一是 `<app>:<key>`，`app` 取项目名（小写字母、数字、下划线、短横线）。这样新增项目不用改 `wrangler.toml`、不用再建命名空间，也不会和别人的 key 撞车；返回给调用方的 key 已经去掉前缀，看起来和原生 KV 一致。

**令牌**。`KV_TOKEN` 通过 `wrangler secret put` 注入，比较时走定长循环，不按字符提前返回。所有项目共用同一个令牌，隔离靠路径前缀而不是凭据。

**写入体两种形态**。`Content-Type` 不是 JSON，或 JSON 里没有 `value` 字段时，整段 body 就是值；JSON 信封 `{value, expirationTtl, expiration, metadata}` 则用来带 TTL / 过期时间 / metadata。`expirationTtl` 最小 60 秒，与 Cloudflare KV 的下限一致。

**列表**。游标由 Cloudflare 生成，Worker 只把 `cursor` 原样透传，不自己编解码；返回体同时给 `list_complete`，客户端再补一个 `complete` 兼容 EdgeOne 的写法。

---

## 模块与接口说明

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/` | 路由表与鉴权说明 |
| `GET` | `/health` | 健康检查，免鉴权，返回 `{"ok":true,"service":"kv-manager"}` |
| `GET` | `/v1/:app?prefix=&limit=&cursor=` | 列出某个项目的 key，`limit` 1-1000，默认 100 |
| `GET` | `/v1/:app/:key` | 读取值，key 允许带 `/`；不存在返回 404 |
| `PUT` | `/v1/:app/:key` | 写入值，body 为原文或 JSON 信封 |
| `DELETE` | `/v1/:app/:key` | 删除 key（幂等） |
| `POST` | `/v1/:app` | 批量读，body `{"keys":[...]}`，单次最多 100 个 |
| `OPTIONS` | 任意 | 跨域预检，返回 204 |

除 `/health`、`/` 与预检外，其余请求都必须带下列任一凭证：

```text
Authorization: Bearer <KV_TOKEN>
X-KV-Token: <KV_TOKEN>
```

常用写法：

```bash
# 写原文
curl -X PUT "https://kv-manager.<子域>.workers.dev/v1/free-agent-hub/site_entry" \
  -H "Authorization: Bearer $KV_TOKEN" \
  -H "Content-Type: text/plain" \
  --data-raw "我的入口口令"

# 写 JSON 并带 TTL
curl -X PUT "https://kv-manager.<子域>.workers.dev/v1/free-agent-hub/provider_config" \
  -H "Authorization: Bearer $KV_TOKEN" \
  -H "Content-Type: application/json" \
  --data-raw '{"value":"{\"providers\":[]}","expirationTtl":86400}'

# 读 / 列 / 批量读
curl -H "Authorization: Bearer $KV_TOKEN" \
  "https://kv-manager.<子域>.workers.dev/v1/free-agent-hub/provider_config"
curl -H "Authorization: Bearer $KV_TOKEN" \
  "https://kv-manager.<子域>.workers.dev/v1/free-agent-hub?prefix=app_&limit=50"
curl -X POST "https://kv-manager.<子域>.workers.dev/v1/free-agent-hub" \
  -H "Authorization: Bearer $KV_TOKEN" \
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
| secret `KV_TOKEN` | 与调用方约定的管理令牌 |

---

## 如何启动

**首次部署**

```bash
git clone git@github.com:ChenRue/kv-manager.git
cd kv-manager
npx wrangler kv namespace create KV     # 记下输出的 id
# 把 id 填进 wrangler.toml 的 [[kv_namespaces]]，替换 REPLACE_WITH_KV_NAMESPACE_ID
npx wrangler deploy
npx wrangler secret put KV_TOKEN        # 输入令牌，写好即生效
```

部署完成后访问 `https://kv-manager.<子域>.workers.dev/health`，返回 `{"ok":true,...}` 即通。

本仓库已接入 Workers Builds（生产分支 `main`，推 `main` 自动跑 `npx wrangler deploy`），`wrangler.toml` 里的命名空间 id 也已填好，线上地址是 `https://kv-manager.shengruisong.workers.dev`。

**本地开发**

```bash
cd kv-manager
cp .dev.vars.example .dev.vars          # 填 KV_TOKEN
npx wrangler dev                        # 默认 http://localhost:8787
```

本地模式把 KV 存在 `.wrangler/state`，与线上数据不通，适合联调接口；要和线上同一份数据用 `npx wrangler dev --remote`。

**接入 EdgeOne 项目**

1. 把 [client/kv-client.js](client/kv-client.js) 复制到目标项目的 `functions/_lib/` 下
2. 在 EdgeOne 项目里配置环境变量 `KV_ENDPOINT`（Worker 域名）与 `KV_TOKEN`
3. 把原来直接取绑定的地方换成「有绑定用绑定，没有就退回远程」

以 `free-agent-hub` 为例，`functions/_lib/kv.js` 旁边加一个入口：

```js
import { resolveKV } from './kv.js';
import { createKVClient } from './kv-client.js';

export function resolveStore(env) {
  const local = resolveKV(env);
  if (local) return local;

  if (env.KV_ENDPOINT && env.KV_TOKEN) {
    return createKVClient({
      endpoint: env.KV_ENDPOINT,
      app: 'free-agent-hub',
      token: env.KV_TOKEN,
    });
  }
  return null;
}
```

之后把 `resolveKV(env)` 的调用改成 `resolveStore(env)` 即可，`readJSON` / `listApps` / `putApp` 这些上层代码一行都不用动。`app` 取项目名，同一项目永远用同一个值，否则读不到之前写的数据。

---

## 如何关闭

- 停止服务：`npx wrangler delete`，或在控制台删除 Worker
- 立即失效所有调用方：`npx wrangler secret put KV_TOKEN` 换一个新值，未更新的调用方立刻 401
- 只清数据：在控制台进入该 KV 命名空间按前缀（`<app>:`）删除，不影响 Worker 本身
- 本地停服：`Ctrl+C` 结束 `wrangler dev`

---

## 常见问题

**Q：返回 401「令牌无效」**

- `KV_TOKEN` 没写入或带了空格换行；`echo -n "$KV_TOKEN" | wc -c` 核对长度，重新 `wrangler secret put KV_TOKEN`

**Q：返回 500「服务端未绑定 KV 命名空间」**

- `wrangler.toml` 里 `id` 还是占位符，或部署时用了别的配置文件

**Q：写进去的数据在别的项目里读不到**

- 检查路径里的 `<app>` 是否一致。前缀就是隔离边界，`free-agent-hub` 和 `freeagent` 是两个独立空间

**Q：列表只返回一部分 key**

- 单页最多 1000 条，响应里的 `cursor` 非空就得继续请求；`client/kv-client.js` 的 `list()` 已把 `cursor` 透出

**Q：本地能读，线上读不到**

- 本地 `wrangler dev` 默认用本地存储，和线上是两份数据；要连线上加 `--remote`

**Q：会不会被人扫到接口**

- 没有令牌一律 401，但 Worker 域名是公开的，令牌不要写进前端页面或公开仓库；泄露后换 `KV_TOKEN` 即可

**Q：能不能直接给浏览器用**

- 可以，已带 `Access-Control-Allow-Origin: *`。但令牌会暴露在前端，只建议自己本机调试时这样做

**Q：一个 key 能放多大**

- Cloudflare KV 单值上限 25 MiB，key 上限 512 字节；这里把 key 收到 480 字节并拒绝控制字符

---

## 声明

- 个人自用工具，不对外开放注册，令牌等同账号密码，泄露即轮换
- 只做 KV 的读写转发，不缓存、不落盘、不记录请求体
- 免费额度有限（每天 1000 次写、10 万次读），不要拿它跑高频写入的业务
