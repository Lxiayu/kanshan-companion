# TRAE 公网部署提示词（2026-12-07 修订版，可直接粘贴）

> 用法：在 TRAE 中把工作目录设为 `kanshan-companion`，新建对话，把下面「提示词正文」整段粘贴进去。
> 本版重要变更：源码中的内置 Key 已全部移除（为了能开源到 GitHub），部署时**必须**在平台配置环境变量，否则 AI 会降级、知乎返回 503。

---

## 提示词正文

```text
你是一名负责把 Web 项目部署到公网的工程师。项目已经完整开发、通过测试并在本机真实跑通，现在只需要部署上线。不要重写或“优化”业务代码。

## 项目位置与结构

当前工作目录就是项目根目录 `kanshan-companion`。

- `web-app/`：React 19 + Vite 8 前端；`web-app/dist` 是已构建产物（约 10MB，含 PDF 样本与看山 GIF）
- `server/index.js`：Node.js ≥20 的零依赖 HTTP 服务，同时负责：
  1. 托管 `web-app/dist`，并为 SPA 路由做 `index.html` 回退（`/lab`、`/chat`、`/reviews` 刷新不 404）
  2. `POST /api/ai/chat` 演示 AI 代理（Key 只在服务端）
  3. `GET /api/ai/quota` 额度查询
  4. `POST /api/ai/test` 评委自带 Key 的连通性测试
  5. `GET /api/zhihu/search?q=` 知乎搜索代理
  6. `GET /api/health` 健康检查
- `server/` 不使用任何第三方依赖，**服务端不需要 npm install**

## 关键事实（上一版提示词没有，务必照做）

1. **知乎不需要单独部署代理。** 前端默认请求同源 `/api/zhihu/search`。`zhihu-proxy/` 只是可选的自建代理，部署时忽略它。
2. **启动命令用 `npm start` 或 `node server/index.js`，不要用 `npm run start:local`。** 后者会读取本地 `.env.local`（已被 gitignore，线上不存在），会启动失败。
3. **必须配置环境变量。** 源码中已不含任何密钥（已开源到 GitHub，密钥只在本机 `.env.local`）。平台需要配置 `DEMO_AI_API_KEY` / `DEMO_AI_BASE_URL` / `DEMO_AI_MODEL` / `ZHIHU_ACCESS_SECRET`；不配也能启动，但 `ai` 会变成 `unconfigured`（自动走离线演示），知乎接口返回 503。**部署完成后 `/api/health` 必须是 `{"ai":"configured","zhihu":"configured"}`，否则视为部署不完整。**
4. **`web-app/dist` 已存在时不需要重新构建。** 只有改前端才需要 `npm --prefix web-app ci && npm --prefix web-app run build`，且 Node 必须满足 `^20.19.0 || >=22.12.0`。
5. **必须部署在域名根路径。** `dist/index.html` 引用的是 `/assets/...`，挂到 `/app` 之类子路径会白屏。

## 部署目标

1. `/` 返回 200 且是 HTML
2. `/lab`、`/reviews`、`/chat`、`/roadmap`、`/analytics`、`/settings` 刷新后仍返回页面
3. `/api/health` 返回 `{"ok":true,"ai":"configured","zhihu":"configured"}`
4. `/api/ai/quota` 返回 `{"quota":{"total":300,"used":N,"remaining":M,...}}`
5. `/api/zhihu/search?q=指令结构` 返回至少 1 条 `zhihu.com` 结果
6. 前端产物中不含任何 API Key

## 环境变量（前四项必填）

| 变量 | 必填 | 作用 |
|---|---|---|
| `DEMO_AI_API_KEY` | **是** | 演示 AI Key |
| `DEMO_AI_BASE_URL` | **是** | OpenAI 兼容 Base URL，如 `https://api.tu-zi.com/v1` |
| `DEMO_AI_MODEL` | **是** | 模型名，如 `deepseek-v4.1-flash-1017` |
| `ZHIHU_ACCESS_SECRET` | **是** | 知乎开放平台 Access Secret |
| `DEMO_AI_TOTAL_REQUESTS` | 否 | 演示额度，默认 300 |
| `DEMO_AI_TIMEOUT_MS` | 否 | 上游超时，默认 20000 |
| `QUOTA_FILE` | 否 | 额度持久化路径，默认项目根 `.demo-quota.json` |
| `PORT` | 否 | 监听端口，默认 8080 |

> 密钥从哪来：问项目作者要，或使用自己的。**不要**把密钥写进任何被提交的文件。

如果平台文件系统是临时的，`QUOTA_FILE` 会随实例重启重置；可接受，但要在汇报里说明。

## 平台配置

- 运行时：Node.js **20.19+ 或 22.12+**
- 安装命令：留空
- 构建命令：留空（`dist` 已就绪）
- 启动命令：`node server/index.js`
- 端口：读取 `PORT`，绑定 `0.0.0.0`
- 不需要数据库、不需要持久磁盘

如果平台只支持纯静态托管：

- 目录 `web-app/dist`，SPA 回退到 `index.html`
- 页面完整可用，AI 自动降级为离线演示，知乎不可用
- **不要伪造接口成功**，如实说明降级范围
- 注意：纯静态托管会丢掉 AI 与知乎，属于明显降级，优先争取 Node 运行环境

## 部署后必须实测并逐条汇报

```bash
curl -s -o /dev/null -w "%{http_code}" https://<域名>/
curl -s -o /dev/null -w "%{http_code}" https://<域名>/lab
curl -s https://<域名>/api/health
curl -s https://<域名>/api/ai/quota
curl -s -G https://<域名>/api/zhihu/search --data-urlencode "q=指令结构"
```

页面级验收（至少做一次）：

1. 首页显示「演示 AI 已开启 · 剩余 N / M 次真实 AI 回复」
2. 「学习对话」发一条自己的解释，拿到真实 AI 追问，额度 -1
3. 点「找知乎依据」，右侧出现 5 条结果，标题与当前知识点（指令结构 / 约束 / 输出格式）相关
4. 375px 宽度打开首页：标题不裁切、底部导航可用、看山头像在顶栏内

## 硬性约束

- 不修改业务代码、样式、文案
- 不在前端代码、HTML、构建产物写入任何 API Key
- 不上传、不打印 `.env.local`
- 不删除 `server/`、`web-app/`、`shared/`
- 不把站点部署到子路径
- 部署失败先读日志判断是端口、Node 版本、路由回退还是环境变量问题，再动手

## 输出要求

一段汇报，包含：

1. 公网链接
2. Node 服务还是纯静态托管
3. 上面 5 条 curl 的实际返回
4. 4 条页面验收的结果（逐条写通过/失败）
5. 演示 AI 剩余额度
6. 遗留问题（含额度文件是否持久化）
```

---

## 粘贴前自检

- [ ] 改了前端就先 `npm --prefix web-app run build`
- [ ] 本地已跑过 `npm test`（web-app 217 + server 8 + zhihu-proxy 3）
- [ ] 确认部署在域名根路径
- [ ] 确认 TRAE 不会把 `.env.local` 上传

## 部署后人工复验

- 手机打开公网链接：底部导航、标题、看山位置
- `/lab` 刷新不 404
- 对话页发消息：额度 -1，回复与当前节点相关
- 「找知乎依据」结果与当前知识点相关
- 额度耗尽后自动回离线演示，不白屏
