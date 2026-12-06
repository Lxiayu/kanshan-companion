# PROGRESS — 项目进度

> 更新规则：每个里程碑/每天结束时更新；实现阶段由 Agent 维护。

## 当前状态

- 阶段：**D4 完成；D5 全流程回归与演示数据打磨进行中**
- 更新时间：2026-12-02
- 是否开始写实现代码：**是**
- 参赛形式：个人
- 提交目标：2026-12-06

## 已完成

- 核对赛事官网、官方技术指南、官方 Skill 与评分规则；
- 下载并整理官方刘看山 GIF/三视图；
- 复制官方知乎 Skill；
- 梳理旧 Curator 可复用模块与组件；
- 编写产品、技术、复用、设计、开发计划、测试、提交、资源、风险、Agent 交接文档；
- 用户确认：网页优先、桌面增强、复用原版、AI 供应商暂空、StepFun 测试、AI 学习路线、个人参赛、暂不签名、公网部署后置；
- 知乎 Access Secret 已验证：额度查询 HTTP 200；1 次知乎搜索 HTTP 200；
- StepFun `step-5-preview` 已验证：HTTP 200，正常返回；
- Access Secret 保存到 gitignored `.env.local`，不进入文档/仓库；
- **D1：创建独立 `web-app/`，复制并裁剪旧版 Vite/React/Tailwind 脚手架与 Button/SocraticCard/EvidenceGem；**
- **D1：移除 CloudBase、登录、云同步、PDF/路线图/诊断与远程字体依赖；**
- **D1：实现四阶段 AI 学习路线、阶段详情、localStorage 持久化与配置状态弹窗；**
- **D1：实现页面内看山 GIF 宠物，可拖动、收起、静音；**
- **D1：14 项测试、lint、build、依赖/CSP/素材/密钥守卫通过；浏览器桌面与 375px 移动端验收通过；独立审查 4 项 Important 已修复。**
- **方向纠正：用户明确比赛版必须深度沿用已有学习工作台，不能重做展示页；已核对 Qoder kit 只有源码快照，主 `frontend/` 为复用基线。**
- **D2：复用旧 `Layout/Sidebar/TopBar/ResizableSplitter/LevelStreamView/review-domain`，重构为学习首页/对话/路线/复习/设置五页工作台。**
- **D2：实现情绪签到、角色 GIF/文案联动、任务推荐纯函数、本地任务/对话/复习卡持久化；基础演示复盘与翻卡评分已打通。**
- **D2：33 项测试、lint、build、守卫通过；桌面与 375px 移动端工作台验收通过；独立审查 5 项 Important 已修复。**
- **D3：复核官方评分与赛道要求，新增六步陪伴旅程、独立专注页、计时/暂停/结束、低频气泡与角色状态联动；**
- **D3：实现 AI Provider 接口、JSON 契约校验、8 秒超时、失败重试一次与演示降级；设置页可配置服务端代理 URL，不保存 Key；三轮复盘可完成 L1 并生成复习卡；**
- **D3：45 项测试、lint、build、守卫通过；桌面与 375px 移动端专注验收通过；独立审查 4 项 Important 已修复。**
- **工作台恢复（2026-12-02）：用户纠正后恢复旧版 Dashboard、ReactFlow Roadmap、Reviews 三视图/四评分、Analytics 完整统计、ChatStudio PDF/笔记/引用/历史；**
- **工作台恢复：新增「资料」Tab 展示全部本地文件与划线；PDF worker 改为本地打包；PDF 摘录真正写入笔记；历史记录打开时实时加载；**
- **工作台恢复：175 项测试、lint、build 通过；桌面与 375px 移动端验收通过。**
- **恢复审查修复：新建主题/引导、自定义节点与自动进阶、移动端开始学习、快捷消息/引用持久化、PDF/笔记可靠性、考试计划、统计口径、复习队列刷新。**
- **D4：新增知乎搜索代理（服务端 secret、24h 缓存、限流、超时、错误码）与前端真实缓存引用卡；3 项代理测试通过；**
- **D4：新增 Tauri 透明桌宠壳（320×320、置顶、无装饰、托盘、关窗隐藏），复用 web-app/dist；cargo test 与 debug 构建通过，macOS 运行时截图验收。**
- **D5 回归：修复底部导航在对话页卡住的根因——`TopicContext` action 每次主题变化重建，触发同步 effect 循环并阻断路由提交；改为稳定 callback，新增回归测试。**
- **D5 演示数据：首次启动/重置注入 6 条 AI 学习对话、7 张复习卡、近 7 天专注/评分/复盘记录；对话、复习、统计页不再默认空白。**
- **D5 可视化复测：屏幕激活后截图与真实点击恢复；628×729 视口下五个底部导航、对话发送、复习翻面评分、统计范围切换均通过，证据见 `evidence/d5/`。**
- **D5 对话页布局：修复 full-bleed 负边距/视口高度导致的桌面嵌套与手机裁切；375/390/1440 三档无横向溢出，手机笔记改为全宽编辑 + 抽屉列表。**
- **D5 看山功能：网页看山新增继续学习/复习/专注/今日任务快捷操作；桌宠新增任务与到期卡展示、主窗口导航、跨窗口同步；Rust 路由白名单 2 项测试通过。**
- **D5 视觉刷新：完成「山径研习」设计系统、本地字体、字号 token、Markdown 排版、Shell 与六大页面层级升级；Dashboard 改为山径 Hero，卡片密度降低。**
- **D5 全透明桌宠：删除宠物本体边框/背景/容器阴影；桌宠窗口缩至 160×168，新增独立 300×220 四向面板窗口与 Rust 位置计算。**
- **D5 能力实验室（学习证据引擎）：概念体检、迁移训练、信心校准、知识新鲜度、目标编译五个能力；新增 evidenceRecords/learningGoal 状态与 14 项纯逻辑测试；导航与 Dashboard 入口已接入。**
- **D5 提交前最终回归（2026-12-07）：真实 AI 对话与知乎实时搜索跑通；修复 10 个真实问题——手机 Hero 裁切、手机看山遮挡（改 TopBar 槽位 + 全宽抽屉）、看山默认位置、知乎检索词泛化、复习完成页被空态吞掉、一轮提前结束、完成数显示 0、预测校准恒 100%、lg 按钮强制全宽、dev server CSP 白屏。**
- **公网部署完成（2026-12-07）：https://37o5jlml5m7wa034mfq.traesite.cn 在线，Node 服务模式，AI/知乎均真实可用；公网实测七页刷新、真实对话（额度 299→298）、知乎依据、复习全流程、375px 布局全部通过；顺带修复「缺失静态资源回退成 HTML」的 bug。**
- **当前测试：web-app 217 项 + server 9 项 + zhihu-proxy 3 项 + Rust 5 项全绿；lint/build、三包依赖审计、Tauri debug build 通过。**

## 未完成

- IndexedDB 实体层（当前 localStorage + IndexedDB 文件/笔记已跑通闭环）；
- D3 增量：正式 AI 供应商配置与真实 Key 联调（Provider 接口已就绪）；
- D4 增量：知乎检索已默认走站内 `/api/zhihu/search`，无需额外代理（部署时可用 `ZHIHU_ACCESS_SECRET` 覆盖内置演示 Secret）；
- D5：90 秒视频、macOS 包（公网部署已完成）；
- D6：计划书、仓库、视频、最终提交。

## 下一步

1. 录制 90 秒真实操作视频（对话追问 → 知乎依据 → 复习校准 → 能力实验室）；
2. 准备 macOS 包与部署说明（部署环境需配置 `ZHIHU_ACCESS_SECRET` 与 AI 演示 Key）；
3. 用户处理报名与公网部署；不阻塞本地开发；
4. 全量测试、密钥扫描与最终材料检查。

## 证据路径

- D1 验收：`evidence/d1/ACCEPTANCE.md`
- D1 桌面截图：`evidence/d1/desktop.png`
- D1 移动端截图：`evidence/d1/mobile-collapsed.png`
- D2 验收：`evidence/d2/ACCEPTANCE.md`
- D2 工作台截图：`evidence/d2/workbench-*.png`
- D3 验收：`evidence/d3/ACCEPTANCE.md`
- D3 截图：`evidence/d3/journey-dashboard.png`、`focus-complete.png`、`focus-mobile.png`
- 工作台恢复验收：`evidence/restoration/ACCEPTANCE.md`
- 工作台恢复截图：`evidence/restoration/*.png`
- D4 验收：`evidence/d4/ACCEPTANCE.md`
- D4 截图：`evidence/d4/zhihu-citations.png`、`desktop-pet.png`
- D5 全流程回归验收：`evidence/d5/ACCEPTANCE.md`
- D5 对话布局与看山功能验收：`evidence/d5/chat-layout-pet/ACCEPTANCE.md`
- D5 视觉刷新与全透明桌宠验收：`evidence/d5/visual-refresh/ACCEPTANCE.md`
- D5 能力实验室验收：`evidence/d5/capability-lab/ACCEPTANCE.md`
- D5 提交前最终回归：`evidence/d5/final-regression/ACCEPTANCE.md`
- 评分对齐：`resources/competition/s3-scoring-alignment-2026-12-01.md`
- 网页构建：`web-app/dist/`
- 规划文档：`docs/`
- 官方素材：`assets/kanshan/`
- 比赛规则：`resources/competition/`
- 知乎 Skill：`resources/zhihu-skill/`
- AI 测试：`resources/ai/`
