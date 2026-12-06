# D4 知乎依据与桌面宠物验收（2026-12-02）

## 知乎代理

- 新增 `zhihu-proxy/`：Access Secret 仅服务端读取；
- 知乎搜索、24 小时缓存、每 IP 每小时 60 次限流、12 秒超时；
- 返回标题、作者、短摘要、链接、赞同数、权威等级；
- 明确错误码与 CORS 限制；
- 3 项 mock 测试通过，不消耗知乎额度。

## 前端知乎依据

- 新增 `lib/zhihu.js`：代理请求、本地 24h 缓存、失败降级；
- 使用 2026-12-01 已实测的真实知乎搜索样本作为离线缓存；
- 对话页新增「找知乎依据」，引用卡显示真实标题、作者、摘要与原文链接；
- 设置页可配置知乎代理 URL；
- 浏览器实测显示 2 条真实缓存引用。

## Tauri 透明桌宠 spike

- 新增 `desktop-shell/`，identifier 为 `com.kanshan.companion`；
- `frontendDist` 指向 `../../web-app/dist`，不维护第二套前端；
- 320×320 透明、置顶、无装饰、跳过任务栏的宠物窗口；
- 主窗口关闭改为隐藏，托盘可恢复/退出；
- 网页 `?pet=1` 模式复用同一 React 构建与看山 GIF；
- `cargo test` 编译通过；
- `tauri build --debug --no-bundle` 成功，产物：
  `desktop-shell/src-tauri/target/debug/kanshan-companion`；
- macOS 运行时截图确认主工作台与桌宠同时显示。

## 证据

- `zhihu-citations.png`：真实缓存引用卡；
- `desktop-pet.png`：macOS 主窗口 + 透明桌宠。

## 边界

- 本轮未重复调用真实知乎 API，引用来自此前已验证样本；
- 正式 AI 供应商仍未配置；
- Windows 打包未做，保留 Tauri 跨平台兼容目标。
