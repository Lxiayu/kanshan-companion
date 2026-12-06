# 10 — Agent 交接与新会话实施入口

> 当前状态：**D4 已完成；D5 视觉刷新、全透明桌宠与全流程验收已完成，剩余视频、macOS 包与公网部署（2026-12-02）。**
> 新会话请直接使用根目录 `NEW-SESSION-PROMPT.md`。

## 1. 必读顺序

1. `README.md`
2. `NEW-SESSION-PROMPT.md`
3. `docs/01-product-spec.md`
4. `docs/02-technical-design.md`
5. `docs/03-reuse-map.md`
6. `docs/04-development-plan.md`
7. `docs/08-resource-checklist.md`
8. `docs/09-decisions-and-risks.md`

## 2. 已确认的实施红线

- 只在 `kanshan-companion/` 内写代码；
- 不修改旧 `frontend/`、`cloudfunctions/`、`desktop/`；
- 以原版 Curator 工作台为底座复制到 `web-app/`，保留 `Layout/Sidebar/TopBar`、双栏对话、关卡路线与复习流程，再裁剪改造；Qoder kit 只有同版源码快照；
- 网页优先：IndexedDB/localStorage，无登录、无 CloudBase 用户数据；
- 桌面增强：Tauri 包装 `web-app/dist`，macOS 优先，Windows 兼容；
- 新命名空间：`com.kanshan.companion`、`kanshan_ai_*`、`kanshan://*`、`kanshan-sprint-v1`；
- 正式 AI 供应商留空；本地测试用 StepFun `step-5-preview`；
- 知乎 Access Secret 只在 gitignored `.env.local` 或服务端环境变量；
- 暂不签名；
- 公网部署由用户后置解决，不阻塞本地开发；
- 每个任务更新 `PROGRESS.md` / `DECISIONS.md`，保留证据；
- 12-06 冻结功能，只修阻断问题。

## 3. 实施顺序

### Step 1 — 网页底座

- 创建 `web-app/`；
- 从原版 `frontend/` 复制工作台脚手架与核心组件；不等待另一套 Qoder 工程；
- 删除 CloudBase、UserProvider、Login、同步、诊断、PDF/路线图等非核心；
- 保留 Tailwind 主题、UI 组件、学习/复习纯逻辑；
- 实现 4 阶段 AI 学习路线与页面内宠物。

### Step 2 — 共享纯逻辑

- `shared/companion-core.js` + node:test；
- `shared/learning-path.js`；
- 复制/裁剪 guided-learning-policy、material-search、tutor-tools、review-domain、fsrs；
- core bundle 机械守卫。

### Step 3 — 网页核心闭环

- 阶段 → 情绪 → 任务 → 专注 → 复盘 → 复习；
- 演示模式先行；
- IndexedDB/localStorage 持久化；
- 知乎引用卡与本地缓存。

### Step 4 — AI 与知乎

- StepFun 测试 Provider 适配（key 从 ZCode 配置/env，不写仓库）；
- 正式 Provider 留空；
- 知乎搜索代理（secret 服务端）；
- CLI/Skill/MCP 仅开发期使用，运行时走 HTTP API；
- 额度/缓存/限流/降级。

### Step 5 — 桌面增强

- Tauri `frontendDist` 指向 `web-app/dist`；
- 透明真实桌宠 + 托盘；
- macOS 优先；Windows 构建争取；
- 失败降级网页，不阻塞。

### Step 6 — 打包与材料

- 网页构建；
- 90 秒视频；
- macOS 包（可选）；
- 全量测试与安全扫描；
- 公网部署由用户完成；
- 计划书、仓库、视频、提交。

## 4. 本地配置

- `.env.example`：变量名模板；
- `.env.local`：已含知乎 Access Secret，gitignored；
- `resources/ai/stepfun-test-provider.md`：StepFun 测试配置；
- `resources/competition/zhihu-api-auth.md`：知乎鉴权、额度、测试证据；
- 不要把 `.env.local` 提交或打包进参赛仓库。

## 5. 计划命令（代码存在后）

```bash
# web app
cd kanshan-companion/web-app
npm install
npm run core
npm run dev
npm run build
npm run test

# desktop shell
cd ../desktop-shell
npm install
npm run desktop:build:debug

# Rust tests
cd src-tauri
cargo test --lib

# proxy
cd ../../zhihu-proxy
npm install
npm test
```

## 6. 检查点协议

每个 Phase 结束输出：

```text
当前里程碑：
已完成：
未完成：
阻塞：
下一步 2 小时任务：
验收证据（测试/截图/路径）：
范围变更（如有）：
```

用户只在以下情况介入：

- 报名/账号/权限；
- 公网部署；
- 正式 AI 供应商；
- 内容/视觉主观判断；
- 最终提交。

## 7. 测试与证据

- 纯逻辑：node:test；
- 网页：浏览器自动化 + 手动；
- Rust：cargo test --lib；
- 存储：IndexedDB/localStorage + SQLite；
- 安全：仓库/bundle/二进制/日志/视频扫描；
- 证据目录：`kanshan-companion/evidence/`（提交时筛选）；
- D5 全流程回归：`evidence/d5/ACCEPTANCE.md`（含导航根因、演示数据、测试/审计结果与浏览器运行时限制）。
- D5 对话布局与看山功能：`evidence/d5/chat-layout-pet/ACCEPTANCE.md`（含三档视口、笔记/资料 Tab、网页看山与桌宠证据）。
- D5 视觉刷新与全透明桌宠：`evidence/d5/visual-refresh/ACCEPTANCE.md`（含设计系统、页面层级、透明宠物与独立面板证据）。

## 8. 提交前自检

- [ ] 网页 3 分钟闭环；
- [ ] 断网演示；
- [ ] 知乎引用；
- [ ] 页面内宠物；
- [ ] 桌面宠物增强（macOS）；
- [ ] 公网体验链接；
- [ ] 安装包/视频/计划书；
- [ ] 无密钥/真实数据；
- [ ] 官方 IP 声明；
- [ ] 12-06 提交成功。

## 9. 新会话启动提示词

见根目录 `NEW-SESSION-PROMPT.md`。该文件已包含：

- 项目背景与赛道；
- 用户已确认决策；
- 复用策略与目录；
- AI/知乎配置与安全边界；
- 6 天计划；
- 交付与检查点；
- 公网部署后置的处理方式。
