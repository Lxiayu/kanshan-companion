# 对话页布局与看山功能验收（2026-12-02）

## 1. 问题与根因

- 桌面：对话工作台看起来像“大页面里套小页面”，左右内容被父级边框裁切。
- 手机：对话根容器比视口更宽，右侧出现黑边/裁切，输入框和底部导航边界不正常。
- 根因：`Layout` 已把 `/chat` 设为 full-bleed 并移除页面内边距，但 `ChatStudio` 仍使用旧的负边距和 `100dvh` 高度计算，导致根容器越出 `main`。

修复前实测：

- 390×844：`main` 宽 390px，对话根宽 422px、x=-16；
- 1440×900：`main` 宽 1184px，对话根宽 1248px、x=224。

## 2. 布局修复

- `ChatStudio` 加载态与主态改为 `h-full min-h-0 min-w-0`，删除负边距和视口高度反算；
- `Layout` 的 `main` 与 full-bleed 包装层补 `min-h-0 min-w-0`；
- `ResizableSplitter`、PDFReader、右侧工作台补最小尺寸约束；
- 引用/资料 Tab 使用 `flex-1 min-h-0 min-w-0`；
- 笔记 Tab 根节点参与弹性高度，主编辑区补 `min-w-0`；
- 手机笔记默认全宽纯编辑，笔记列表改为抽屉；双栏模式在手机上改为上下分区。

修复后实测：

| 视口 | 文档宽度 | 对话根宽 | 输入框 | 结果 |
|---|---:|---:|---|---|
| 375×812 | 375 | 375 | 349px 宽，底部导航上方 | 通过 |
| 390×844 | 390 | 390 | 364px 宽，底部导航上方 | 通过 |
| 1440×900 | 1440 | 1184，与 `main` 完全对齐 | 582px 宽 | 通过 |

## 3. 看山快捷操作

### 网页看山

- 单击/轻触看山打开快捷面板；
- 动作：继续学习、复习 N 张、开始/查看专注、今日任务；
- 无任务时“生成任务并专注”会复用 `generateMission` 后进入 `/focus`；
- 面板支持 Esc/点击外部关闭；
- 手机面板锚定在看山左侧，桌面面板显示在看山上方，均不越出视口；
- 保留拖动、双击收起、动画开关。

### 桌宠

- 显示当前任务、到期卡数量、专注状态；
- 按钮：继续学习、复习 N 张、开始/查看专注、打开主窗口、隐藏；
- Rust `open_main_window(target)` 仅允许 `today/learn/review/focus`，显示并聚焦主窗口后发送 `pet:navigate`；
- 主窗口监听事件并使用 React Router 导航；
- WorkbenchProvider 监听 `storage` 事件，主窗口与桌宠窗口同步本地状态；
- 每分钟刷新到期卡数量；
- 非 Tauri 环境下点击桌宠按钮会显示“暂时无法打开主窗口，请从托盘恢复”，不会白屏。

## 4. 浏览器证据

| 测试点 | 证据 |
|---|---|
| 桌面修复前 | `chat-desktop-before.png` |
| 手机修复前 | `chat-mobile-before.png` |
| 桌面修复后 | `chat-desktop-fixed.png` |
| 390px 手机修复后 | `chat-mobile-390-fixed.png` |
| 375px 手机修复后 | `chat-mobile-375-fixed.png` |
| 手机笔记全宽编辑 | `notes-mobile-fixed.png` |
| 手机资料页 | `materials-mobile-fixed.png` |
| 手机看山快捷面板 | `pet-mobile-menu.png` |
| 看山快捷复习 | `pet-mobile-review.png` |
| 看山生成任务并专注 | `pet-mobile-focus.png` |
| 桌面看山快捷面板 | `pet-desktop-menu.png` |
| 320px 桌宠窗口 | `pet-window-320.png` |

## 5. 自动化验证

- web-app：**187 / 187 测试通过**；
- zhihu-proxy：**3 / 3 测试通过**；
- Rust：**2 / 2 路由映射测试通过**；
- lint、build：通过；
- web-app / zhihu-proxy / desktop-shell 依赖审计：**0 漏洞**；
- Tauri debug build：成功，产物 `desktop-shell/src-tauri/target/debug/kanshan-companion`；
- `git diff --check`：通过。

## 6. 边界

- 已通过浏览器验证桌宠 Web 视图、按钮渲染与非 Tauri 错误降级；
- 已通过 Rust 单测验证路由白名单；
- 当前 macOS 辅助访问权限未开放，无法用 System Events 自动点击真实 Tauri 桌宠按钮；真实桌面窗口的“打开主窗口/导航”仍需用户手动做一次冒烟确认。
