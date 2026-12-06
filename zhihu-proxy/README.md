# 知乎搜索代理

服务端保存 `ZHIHU_ACCESS_SECRET`，为看山学伴提供知乎搜索、24 小时缓存和每 IP 每小时 60 次限流。前端永远不接触 Access Secret。

## 本地启动

```bash
cd kanshan-companion
set -a
source .env.local
set +a
npm --prefix zhihu-proxy start
```

默认端口 `8787`，可通过 `PORT` 修改。允许的网页 Origin 通过 `ALLOWED_ORIGIN` 配置，默认 `http://localhost:5173`。

## 接口

- `GET /health`：`{ ok, mode: "live" | "unconfigured" }`
- `GET /api/search?q=关键词&count=5`：返回清洗后的标题、作者、短摘要、链接、赞同数与权威等级

错误码：`ZHIHU_NOT_CONFIGURED`、`QUERY_REQUIRED`、`INVALID_COUNT`、`RATE_LIMITED`、`ZHIHU_QUOTA_EXCEEDED`、`ZHIHU_UPSTREAM_ERROR`。

## 部署

将 `ZHIHU_ACCESS_SECRET` 放到服务端环境变量，`ALLOWED_ORIGIN` 改为公网页 Origin，`PORT` 按平台要求设置。不要把 `.env.local` 打包进静态网站或桌面安装包。

## 测试

```bash
npm --prefix zhihu-proxy test
```

测试使用 mock HTTP，不消耗知乎额度。
