# 官方知乎 Skill 资源说明

- 来源：https://developer-cdn.zhihu.com/zhihu-cli/releases/stable/skill/zhihu-cli-skill.zip
- 版本：0.7.5（以 `SKILL.md` 为准）
- 获取日期：2026-12-01
- 用途：开发期查询知乎 CLI/HTTP API/OAuth/比赛规则；运行时 Access Secret 只能放服务端。

## 重要边界

1. 本目录是官方 Skill 的参考副本，**不要在没有用户授权时运行 `scripts/setup.sh` / `setup.ps1`**；这些脚本会下载并安装 CLI。
2. 开发期优先阅读：
   - `SKILL.md`
   - `references/hackathon.md`
   - `references/http-api.md`
   - `references/hackathon-oauth.md`
   - `references/oauth.md`
   - `references/cli.md`
3. 不在仓库保存 Access Secret、App Key、OAuth Token；
4. 运行时知乎请求走 `zhihu-proxy/`，secret 只在 CloudBase/服务端环境变量；
5. 接口调用遵守官方频次/内容规范，禁止批量发布、刷屏、恶意灌水；
6. 本目录脚本属于下载的第三方资源，执行前需人工 review。
