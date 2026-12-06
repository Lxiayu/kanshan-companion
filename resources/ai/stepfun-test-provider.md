# StepFun 测试 Provider（仅本地测试）

> 比赛运行时 AI 供应商尚未开通；本文件只记录本地测试可用配置，不包含 API Key。

| 项目 | 值 |
|---|---|
| Provider | StepFun |
| API 类型 | OpenAI Chat Completions |
| Base URL | `https://api.stepfun.com/step_plan/v1` |
| Model | `step-5-preview` |
| Reasoning | `low` / `medium` / `high` / `max` |
| Context Window | 1,000,000 |
| 输入 | 文本、图片、视频 |
| 结构化输出 | 支持 JSON Schema |

## Key 来源

- 本机 ZCode 配置：`~/.zcode/v2/provider_config.json`
- Provider ID：`new-provider-4`
- 测试脚本按需从上述配置读取 `config.providerConfigRules.providerRules[].config.access.apiKey`；
- **不把 key 写进仓库、文档、日志或前端**；
- 另一台机器若没有该配置，需用户自行配置 `AI_API_KEY` 或改用比赛 Token。

## 测试证据

- 时间：2026-12-01
- 请求：`model=step-5-preview`，`reasoning_effort=low`，`max_tokens=64`
- 结果：HTTP 200，`content="正常"`，`finish_reason=stop`
- Usage：prompt 26 / completion 3 / total 29
- 原始响应：`stepfun-test-response.json`（无密钥）

## 接入建议

- 桌面端：复用 `ai.rs` reqwest + keychain；测试时从环境变量注入；
- 网页端：不要直接带 key；使用演示模式或服务端代理；
- 正式比赛模型：等用户开通权限后再填 `AI_BASE_URL` / `AI_MODEL` / `AI_API_KEY`。
