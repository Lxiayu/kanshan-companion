# 知乎开放平台鉴权与接入摘要

> 来源：https://developer.zhihu.com/docs?key=authorization
> 官方 Skill：`resources/zhihu-skill/`（v0.7.5）
> 核验日期：2026-12-01

## 1. 鉴权

所有数据接口推荐使用：

```http
Authorization: Bearer <Access Secret>
X-Request-Timestamp: <秒级 Unix 时间戳>
Content-Type: application/json
```

- Access Secret 在 https://developer.zhihu.com/profile 获取；
- 服务端校验 `Authorization` 与 `X-Request-Timestamp`；
- CLI 支持环境变量 `ZHIHU_ACCESS_SECRET` 或系统钥匙串；
- CLI 不自动读取项目 `.env`；运行时代理自行从环境变量读取；
- Access Secret、App Key、OAuth Token 不得出现在源码、前端、日志、截图、视频。

## 2. 四种接入方式

| 方式 | 用途 | 建议 |
|---|---|---|
| HTTP API | 运行时服务端集成 | 比赛项目正式使用；走 `zhihu-proxy/` |
| Zhihu CLI | Agent 开发/内容准备/额度查询 | 开发期优先；绝对路径调用 |
| Skill | Agent 规则、命令与 reference | 已放入 `resources/zhihu-skill/` |
| MCP over SSE | Agent 工具接入 | 支持全网搜索/热榜/知乎搜索/直答 |

CLI 常用命令：

```text
zhihu-cli search zhihu --query "..." --count 5
zhihu-cli search global --query "..." --count 5
zhihu-cli hot
zhihu-cli answer --query "..."
zhihu-cli quota
```

MCP 共同鉴权同样为 Bearer；SSE 端点返回实际 message 地址后按 JSON-RPC 调用。

## 3. 本次账号实测额度（2026-12-01）

| APIID | 名称 | 日额度 | 已用 | 剩余 |
|---|---|---:|---:|---:|
| global_search | 全网搜索 | 5000 | 0 | 5000 |
| zhihu_search | 知乎搜索 | 5000 | 0 | 5000 |
| hot_list | 热榜 | 100 | 0 | 100 |
| question_discovery | 问题发现 | 100 | 0 | 100 |
| zhida_openai | 直答 | 100 | 0 | 100 |
| tools | 小工具 | 10 | 0 | 10 |
| knowledge | 知识库 | 500 | 0 | 500 |
| user_data | 知乎用户数据 | 10000 | 0 | 10000 |
| creator | 创作能力 | 500 | 0 | 500 |

- 额度查询不消耗业务额度；
- 搜索/直答额度以接口实时返回为准；
- 本次只做了 1 次知乎搜索测试，避免浪费；
- 搜索返回结构：`Data.Items[]`，包含 `Title/AuthorName/ContentText/Url/AuthorityLevel/VoteUpCount` 等；
- 直答额度最少，必须缓存；热榜也不适合高频刷新。

## 4. 比赛项目使用策略

- 运行时只接 **知乎搜索** 或 **直答** 其中一个；
- 代理缓存：搜索 24h、直答 24h、热榜 1h；
- 每 IP 60 次/小时；直答全局日预算 ≤100；
- 接口失败/额度耗尽返回明确错误码，客户端降级本地缓存；
- 不在桌面二进制/前端保存 Access Secret；
- 搜索结果只保存短摘要与链接，完整内容以知乎原文为准。

## 5. 测试证据

- `zhihu-quota-2026-12-01.json`：额度查询原始响应（无密钥）；
- `zhihu-search-sample.json`：1 次搜索的 curated 缓存样本（2 条，短摘要+链接）；
- 搜索测试 HTTP 200 / Code 0，证明 Access Secret 与请求头配置有效。
