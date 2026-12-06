# 部署说明（TRAE / 任意 Node 平台）

## 架构

一个 Node 进程同时做三件事：

```text
node server/index.js
├── 静态托管 web-app/dist（含 SPA 回退）
├── POST /api/ai/chat      → 演示 AI（Key 只在服务端）
├── GET  /api/ai/quota     → 剩余额度
├── GET  /api/zhihu/search → 知乎搜索
└── GET  /api/health       → 健康检查
```

前端不保存任何密钥。AI 不可用时自动降级为离线演示，学习闭环不中断。

## 本地验证

```bash
# 1. 构建前端
npm --prefix web-app run build

# 2. 准备环境变量（AI 与知乎都需要）
cp .env.example .env.local
# 填 DEMO_AI_API_KEY / DEMO_AI_BASE_URL / DEMO_AI_MODEL / ZHIHU_ACCESS_SECRET
# 不填也能启动：页面与学习闭环完整可用，AI 走离线演示、知乎不可用

# 3. 启动（Node 20.19+，零依赖）
node --env-file=.env.local server/index.js   # 本地：读 .env.local
# 线上/平台：node server/index.js（只读平台注入的环境变量）
# 打开 http://127.0.0.1:8080
```

## 环境变量

| 变量 | 必填 | 说明 |
|---|---|---|
| `DEMO_AI_API_KEY` | **是** | 演示 AI Key（服务端已不含任何内置 Key） |
| `DEMO_AI_BASE_URL` | **是** | OpenAI 兼容 Base URL |
| `DEMO_AI_MODEL` | **是** | 模型名 |
| `DEMO_AI_TOTAL_REQUESTS` | 否 | 总额度，默认 300 |
| `ZHIHU_ACCESS_SECRET` | **是** | 知乎搜索；不填则知乎功能返回 503 |
| `PORT` | 否 | 默认 8080 |
| `QUOTA_FILE` | 否 | 额度持久化路径 |

## 平台配置

- 安装命令：留空（服务端零依赖）
- 构建命令：`npm --prefix web-app run build`（若产物已存在可跳过）
- 启动命令：`node server/index.js`
- 端口：读取 `PORT`

## 知乎检索

前端默认请求同源 `/api/zhihu/search`，由 `server/index.js` 代理到知乎开放平台；因此**部署时无需额外启动代理服务**。

`zhihu-proxy/` 是可选的独立代理，只在需要单独部署或在设置页填自定义地址时使用，此时前端会请求 `<代理地址>/api/search`。

## 纯静态平台

如果平台只支持静态托管：

- 目录：`web-app/dist`
- SPA 回退：未匹配路径 → `index.html`
- 结果：AI 降级为离线演示，知乎不可用，其余功能完整可用

## 额度机制

- 每次真实 AI 回复消耗 1 次；
- 额度耗尽返回 429，前端自动切离线演示；
- 额度写入 `QUOTA_FILE`，重启不清零；
- 首页显示「剩余 N / M 次」。

## 安全

- Key 只在服务端环境变量；
- 构建产物不含 `.env*`；
- `.demo-quota.json` 已 gitignore；
- 上游只允许配置的 Base URL，不代理任意地址。
