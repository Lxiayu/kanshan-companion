# D5 视觉刷新与全透明桌宠验收（2026-12-02）

## 1. 研究与设计方向

参考来源：

- dsh-pet / dsh-desktop-pet：全帧透明、无边框、小窗承载、四向自适应面板、收起徽章、状态驱动交互；
- Anthropic `frontend-design`：避免暖奶油 + 衬线 + 陶土色 + 统一圆角卡片的通用默认风格；
- UI/UX Pro Max：复用语义 token、分批迁移硬编码样式、验证对比度/焦点/响应式；
- Duolingo / Notion / Anki：轻量正反馈、渐进披露、主动回忆，避免过度游戏化。

最终方向：**山径研习**。雾白/纸灰底、深松绿、苔藓绿、河流蓝、少量陶土橙；中文宋体标题 + Inter 正文；减少统一卡片，增加开放分区、细分隔线和非对称留白。

## 2. 设计系统修复

- 修正 Tailwind v4 字号 token：`--font-*` → `--text-*`，标题/指标/标签层级恢复；
- 自托管 `Inter Variable` 与 `Newsreader Variable`，运行时无外部字体请求；
- 中文标题使用 `Songti SC / Noto Serif CJK SC / Source Han Serif SC / SimSun` 系统栈；
- 新增 radius、shadow、border 语义 token；
- 移除遗留 indigo 阴影/粒子色，统一 evidence 与图表语义色；
- 新增 `.markdown-preview`，修复无 typography 插件时的 Markdown 排版；
- 新增 `.contour-backdrop` 山径/等高线背景，仅用于 Hero 和空状态。

浏览器计算样式验证：

- 375px 首页 `h1` 字号 `42.4px`，行高 `43.248px`；
- 字体栈包含 `Newsreader Variable`；
- `document.fonts.status = loaded`；
- 文档宽度等于视口宽度。

## 3. 页面层级刷新

- **Dashboard**：山径 Hero 合并问候、当前目标、进度、继续学习 CTA；右侧进度环与四阶段山径；陪伴旅程压缩为细 stepper；右栏卡片变轻。
- **ChatStudio**：新增节点上下文 header；显示已有 feedback / XP 反馈；助手消息与思考状态使用看山形象；快捷按钮统一语义样式。
- **Reviews**：新增页面标题与队列摘要；完成后展示预测 vs 实际；机判展示多条 misconceptions；增加看山完成鼓励。
- **Analytics**：头部、时间筛选与指标合并为 summary hero；提升一条“看山怎么看”洞察；习惯与洞察面板扁平化。
- **Roadmap**：新增标题/进度/继续学习 header；修复 full-bleed 与移动端滚动；移动端关卡展示概念和证据要求。
- **Settings**：合并为 AI/来源、提醒、数据/隐私三组；手机端输入与时间选择自动单列。

## 4. 全透明桌宠

- 官方 GIF 保持原始颜色、透明背景与帧率；
- 删除网页看山和桌宠本体的 border、background、backdrop-blur、shadow 容器；
- 宠物窗口 `html/body/#root` 强制透明；
- 桌宠窗口缩小为 `160×168`，新增 `.shadow(false)`、`.focusable(false)`、`.accept_first_mouse(true)`；
- 新增独立 `pet-panel` 窗口（300×220）承载状态与动作；
- Rust 根据宠物位置与 monitor work area 计算上下左右面板位置；
- 网页看山面板同样四向自适应，靠近边缘自动翻转；
- 保留继续学习、复习、专注、打开主窗口、隐藏等动作。

浏览器验证：

- `html` 与 `body` 背景均为 `rgba(0,0,0,0)`；
- 宠物拖拽区背景透明、无边框、无阴影；
- 独立面板显示任务、到期卡和四个动作；
- 桌面网页看山面板位于宠物左侧，完全在视口内。

## 5. 自动化验证

- web-app：**191 / 191 测试通过**；
- zhihu-proxy：**3 / 3 测试通过**；
- Rust：**5 / 5 测试通过**；
- lint、build：通过；
- 三包依赖审计：**0 漏洞**；
- Tauri debug build：成功；
- `git diff --check`：通过。

## 6. 证据

| 页面/状态 | 截图 |
|---|---|
| 桌面首页 | `dashboard-desktop.png` |
| 390px 首页 | `dashboard-mobile-390.png` |
| 375px 首页 | `dashboard-mobile-375.png` |
| 桌面对话 | `chat-desktop.png` |
| 手机对话 | `chat-mobile.png` |
| 复习 | `reviews-desktop.png` |
| 统计 | `analytics-desktop.png` |
| 桌面路线 | `roadmap-desktop.png` |
| 手机路线 | `roadmap-mobile.png` |
| 设置 | `settings-desktop.png` |
| 全透明桌宠 | `pet-transparent.png` |
| 独立桌宠面板 | `pet-panel.png` |
| 桌面看山快捷面板 | `pet-desktop-menu.png` |

## 7. 边界

- 已验证桌宠 Web 视图、独立面板 Web 视图、Rust 路由/位置单测与 Tauri debug build；
- 当前 macOS 辅助访问权限未开放，无法用 System Events 自动点击真实 Tauri 桌宠窗口；真实桌宠按钮仍需用户手动做一次冒烟确认；
- 精确 GIF 轮廓点击穿透未实现，本轮通过 160×168 小窗 + 独立面板将遮挡降到最低。
