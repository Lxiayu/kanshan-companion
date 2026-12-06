# 03 — 旧项目复用 Map（网页优先版）

> 目标：**以原版 Curator 学习工作台为底座，最大化复用；新核心是陪伴闭环。**
> 2026-12-01 纠正：Qoder kit 只有与主前端一致的源码快照，实际复用基线为主 `frontend/` 完整工程；不得另做展示页。
> 用户已确认：这次继续使用原版内容开发，不重造轮子。
> 合规提醒：复用自有代码不等于旧项目可直接参赛；新仓库/新交互/新核心与如实披露仍需保留。

## 1. 复用总表

| ID | 旧文件/模块 | 新目标 | 策略 | 优先级 | 说明 |
|---|---|---|---|---|---|
| R01 | `frontend/src-tauri/Cargo.toml` | `desktop-shell/src-tauri/Cargo.toml` | 复制后裁剪 | P0 | 桌面增强；保留 Tauri/SQLite/notification/reqwest/keyring/chrono |
| R02 | `frontend/src-tauri/tauri.conf.json` | `desktop-shell/src-tauri/tauri.conf.json` | 复制后改造 | P0 | 新 identifier；frontendDist 指向 web-app/dist；新增 pet 窗口 |
| R03 | `frontend/src-tauri/capabilities/default.json` | `desktop-shell/src-tauri/capabilities/default.json` | 复制后扩展 | P0 | 宠物窗口权限 |
| R04 | `frontend/src-tauri/src/lib.rs` | `desktop-shell/src-tauri/src/lib.rs` | 复制后裁剪 | P0 | 托盘/关窗隐藏/Reopen/notification；删除 CloudBase 诊断/同步 |
| R05 | `frontend/src-tauri/src/ai.rs` | `desktop-shell/src-tauri/src/ai.rs` | 复制后改造 | P0 | reqwest+keychain；新服务名/命令命名空间 |
| R06 | `frontend/src-tauri/src/scheduler.rs` | `desktop-shell/src-tauri/src/scheduler.rs` | 复制后改造 | P0 | 本地复习提醒/每日任务 |
| R07 | `frontend/src-tauri/tests/ai_http.rs` | `desktop-shell/src-tauri/tests/ai_http.rs` | 复制后适配 | P0 | 真实 reqwest mock + SSRF |
| R08 | `frontend/src/lib/local-ai.js` | `desktop-shell/src/lib/ai-desktop.js` | 复制后改造 | P0 | invoke 封装；命令改 kanshan_ai_* |
| R09 | `frontend/src/lib/local-db.js` | `desktop-shell/src/lib/storage-sqlite.js` | 复制后改造 | P0 | SQLite 引擎；新最小 schema |
| R10 | `frontend/src/lib/data-store.js` | `web-app/src/lib/storage-web.js` | 参考后重写 | P0 | 网页用 IndexedDB/localStorage；移除 cloud |
| R11 | `frontend/src/lib/local-chat.js` | `web-app/src/lib/socratic.js` | 复制后裁剪 | P0 | 提示词/工具/JSON/重试；移除 taskCard/phase 复杂度 |
| R12 | `frontend/src/lib/scheduler.js` | `web-app/src/lib/scheduler-web.js` | 复制后改造 | P0 | 页面内到期提醒；移除 CloudBase sync |
| R13 | `scripts/core-entry.mjs` | `scripts/core-entry.mjs` | 复制后裁剪 | P0 | 只导出 shared 纯模块 |
| R14 | `scripts/build-core.mjs` | `scripts/build-core.mjs` | 复制后改造 | P0 | esbuild CJS→ESM；输出 web-app core |
| R15 | `scripts/core-build.test.mjs` | `scripts/core-build.test.mjs` | 复制后适配 | P0 | 机械守卫 |
| R16 | `cloudfunctions/shared/guided-learning-policy.js` | `shared/guided-learning-policy.js` | 直接复制 | P0 | 苏格拉底提示词/单问题约束 |
| R17 | `cloudfunctions/shared/material-search.js` | `shared/material-search.js` | 复制后裁剪 | P0 | 本地/知乎材料检索 |
| R18 | `cloudfunctions/shared/tutor-tools.js` | `shared/tutor-tools.js` | 复制后裁剪 | P1 | 工具循环 |
| R19 | `cloudfunctions/shared/review-domain.js` | `shared/review-domain.js` | 复制后简化 | P0 | 复习卡/到期队列 |
| R20 | `cloudfunctions/shared/fsrs.js` | `shared/fsrs.js` | 复制后简化 | P1 | UI 只暴露 1/3/7 |
| R21 | `cloudfunctions/shared/session-memory.js` | `shared/session-memory.js` | 直接复制 | P1 | 跨会话摘要 |
| R22 | `cloudfunctions/shared/context-assembler.js` | `shared/context-assembler.js` | 直接复制 | P1 | 上下文预算 |
| R23 | `cloudfunctions/shared/mastery-model.js` | `shared/mastery-model.js` | 直接复制 | P1 | 理解度/证据 |
| R24 | `cloudfunctions/shared/knowledge-trace.js` | `shared/knowledge-trace.js` | 直接复制 | P2 | 可选 |
| R25 | `frontend/src/components/ui/Button.jsx` | `web-app/src/components/ui/Button.jsx` | 直接复制 | P0 | 无外部依赖 |
| R26 | `frontend/src/components/ui/SocraticCard.jsx` | `web-app/src/components/ui/SocraticCard.jsx` | 直接复制 | P0 | 卡片容器 |
| R27 | `frontend/src/components/ui/EvidenceGem.jsx` | `web-app/src/components/ui/EvidenceGem.jsx` | 直接复制 | P0 | 证据标签 |
| R28 | `frontend/src/components/ui/ResizableSplitter.jsx` | `web-app/src/components/ui/ResizableSplitter.jsx` | 复制后可选 | P2 | 材料/对话分栏 |
| R29 | `frontend/src/components/domain/MaterialSidebar.jsx` | `web-app/src/components/zhihu/ZhihuCitationCard.jsx` | 参考后重写 | P1 | 材料卡结构 + 知乎来源 |
| R30 | `frontend/src/index.css` | `web-app/src/index.css` | 复制后裁剪 | P0 | Tailwind 4 主题 |
| R31 | `frontend/vite.config.js` | `web-app/vite.config.js` | 复制后适配 | P0 | React + Tailwind |
| R32 | `frontend/src/lib/chat-domain.js` | `shared/chat-domain.js` | 复制后裁剪 | P1 | 消息归一化 |
| R33 | `frontend/src/lib/review-domain.js` | `web-app/src/lib/review.js` | 复制后裁剪 | P0 | 到期队列/评分 |
| R34 | `frontend/src/lib/spaced-repetition.js` | `shared/review-domain.js` | 参考后合并 | P1 | 简化 1/3/7 |
| R35 | `frontend/src/lib/dashboard-domain.js` | `web-app/src/lib/progress.js` | 复制后裁剪 | P2 | 轻量进度 |
| R36 | `frontend/src/lib/rag-materials-domain.js` | `web-app/src/lib/zhihu.js` | 复制后扩展 | P1 | 材料类型/归一化 |
| R37 | `frontend/src/lib/local-chat.test.js` | `web-app/src/lib/socratic.test.js` | 复制后适配 | P0 | SQLite/IndexedDB 测试模式 |
| R38 | `frontend/src/lib/scheduler.test.js` | `web-app/src/lib/scheduler.test.js` | 复制后适配 | P0 | 日期/到期测试 |
| R39 | `frontend/src/pages/ChatStudio.jsx` | `web-app/src/pages/ChatStudio.jsx` | 复制后替换 IO | P0 | 保留 PDF + 对话/笔记/引用/资料/历史完整工作台 |
| R40 | `frontend/src/pages/Reviews.jsx` | `web-app/src/pages/Reviews.jsx` | 复制后替换 IO | P0 | 保留三视图、预测滑杆、复述、四评分、键盘流 |
| R41 | `frontend/src/pages/Dashboard.jsx` | `web-app/src/pages/Dashboard.jsx` | 复制后替换 IO | P0 | 保留 Hero、备课、主题进度、足迹、FSRS、材料、考试计划 |
| R42 | 主 `frontend/` 完整工程 | `web-app/` | 实际复用基线 | P0 | Qoder kit 仅含同版源码快照，不等待另一套工程 |
| R43 | 官方刘看山 GIF/三视图 | `assets/kanshan/` | 已复制 | P0 | 6 GIF + 3 JPG |
| R44 | 官方知乎 Skill | `resources/zhihu-skill/` | 已复制 | P0 | Agent/API 参考 |
| R45 | `frontend/package.json` | `web-app/package.json` | 复制后裁剪 | P0 | 移除 CloudBase/Tauri/vditor；保留 ReactFlow、PDF、Markdown、Recharts |
| R46 | `frontend/index.html` | `web-app/index.html` | 复制后适配 | P0 | 新标题/meta/入口 |
| R47 | `frontend/src/main.jsx`、`App.jsx` | `web-app/src/` | 复制后裁剪 | P0 | 删除 UserProvider/Login/CloudBase/同步/路由复杂度 |
| R48 | `frontend/src/lib/ai.js` | `web-app/src/lib/ai-web.js` | 参考后重写 | P0 | 网页演示模式 + 代理/BYOK；不 import 云端路由 |

## 2. P0：必须复用

- 原版网页脚手架、主题、UI 组件：R25–R27、R30–R31、R42、R45–R47；
- 共享学习/复习核心：R11、R13–R20、R32–R34；
- 完整工作台页面：R39–R42，以及 Analytics、Roadmap、PDF/笔记/引用组件；
- 桌面壳/AI/调度：R01–R09；
- 官方素材与 Skill：R43–R44；
- 网页 AI 适配：R48。

## 3. P1：尽量复用

- 跨会话记忆/上下文/掌握度：R21–R23；
- 材料检索/引用卡：R17、R29、R36；
- ChatStudio/Reviews 完整模式：R39–R40；
- 测试模式：R37–R38。

## 4. P2：只参考

- `knowledge-trace.js`：复杂 BKT 非核心；
- 旧云端同步/迁移：不使用；
- `ResizableSplitter.jsx`：桌面保留，移动端增加 PDF/工作台切换。

## 5. 禁止进入新项目

| 旧模块 | 原因 |
|---|---|
| `frontend/src/lib/cloudbase.js` | 网页不做 CloudBase 用户数据；旧 key 已泄露 |
| `frontend/src/lib/sync-engine.js`、`local-sync.js` | 不做云同步 |
| `frontend/src/lib/desktop-diagnostics.js`、`desktop-export.js`、`desktop-diff.js` | 旧诊断/迁移工具 |
| `frontend/src/contexts/UserContext.jsx`、`hooks/useUser.js` | 不做登录 |
| `frontend/src/pages/Login.jsx`、`InitPage.jsx` | 不做登录 |
| 旧 CloudBase 登录、同步、诊断、真实数据库 | 超出范围且不安全 |
| 旧 `.env.local`、CloudBase key、真实用户数据 | 严禁复制 |
| 旧同步/导出/诊断命令 | 新壳只保留 AI/调度/窗口/通知 |

## 6. 复用实施规则

1. **先复制，再修改**：P0 文件复制进 `web-app/`/`desktop-shell/` 后改造，不在旧目录改。
2. **改命名空间**：`com.kanshan.companion`、`kanshan_ai_*`、`kanshan://*`、`kanshan-sprint-v1`。
3. **保留来源注释**：`// Adapted from Curator: <path>`，方便审计与披露。
4. **最终仓库自包含**：提交前搜索 `../frontend`、`../cloudfunctions`，确保无跨仓库 import。
5. **网页数据层重写**：复用旧查询/UI 思路，但存储换 IndexedDB/localStorage；不复用 CloudBase。
6. **桌面只包装网页**：`frontendDist` 指向 `web-app/dist`，不维护第二套前端。
7. **core 入口白名单**：只打包纯模块；机械守卫继续执行。
8. **测试一起复制**：复用测试模式，不复制旧业务断言。
9. **官方素材单独放**：附来源与使用范围说明。

## 7. 预期收益

- 网页脚手架/主题/组件：省 1–2 天；
- 学习/复习/RAG：省 2–3 天；
- 桌面壳/AI/通知：省 2–3 天；
- 官方 GIF：省 1–2 天角色设计与动画。

**净效果**：6 天内可以把时间集中在「AI 学习路线 × 页面内宠物 × 陪伴专注」新核心与 Demo 打磨上。

## 8. D2 已落地复用

- `Layout.jsx` / `Sidebar.jsx` / `TopBar.jsx`：保留持久工作台壳层，删除登录、CloudBase 与云端统计；
- `ResizableSplitter.jsx`：双栏学习材料 + 复盘对话；
- `LevelStreamView.jsx`：四阶段关卡流；
- `review-domain.js`：到期队列、错题本、掌握地图；
- `Button.jsx` / `SocraticCard.jsx` / `EvidenceGem.jsx`：继续复用基础 UI；
- 新增 `WorkbenchContext` 只负责本地状态，不引入旧数据库/认证层。
