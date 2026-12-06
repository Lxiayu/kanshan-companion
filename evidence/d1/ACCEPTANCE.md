# D1 验收证据（2026-12-01）

## 本地运行

- 命令：`npm --prefix kanshan-companion/web-app run dev`
- 地址：http://127.0.0.1:5173/
- 页面标题：`看山学伴 · 一起把 AI 学会`

## 自动检查

| 检查 | 结果 |
|---|---|
| ESLint | 通过，0 error / 0 warning |
| node:test | 14/14 通过（`npm test` 会先构建，确保干净检出可复现） |
| Vite production build | 通过，JS 247.20 kB / gzip 79.03 kB |
| 源码/产物禁用依赖守卫 | 无 CloudBase、旧 envId、跨仓库 import、UserProvider、sync-engine |
| CSP/远程脚本守卫 | CSP 存在，`script-src 'self'`，无远程 script，无旧 PWA manifest |
| 官方素材守卫 | dist 含 6 个看山 GIF |
| 常见密钥模式扫描 | src/dist 无命中 |
| 生产依赖审计 | `npm audit --omit=dev` 0 vulnerabilities |
| `.env.local` | 被 gitignore 排除 |

复现命令：

```bash
npm --prefix kanshan-companion/web-app run build
npm --prefix kanshan-companion/web-app run lint
npm --prefix kanshan-companion/web-app run test
```

## 浏览器运行时

- 首屏 DOM：四阶段 radio、阶段详情、设置按钮、看山 GIF 与气泡均可见；
- 看山 GIF：`complete=true`，原始尺寸 `320×320`；
- 阶段切换：L1 → L3 后 `aria-checked=true`，详情同步更新；
- 刷新持久化：L3 选择刷新后保留，localStorage 键为 `kanshan-sprint-v1:profile`；
- 设置弹窗：明确显示「演示模式」「我的 AI Key 未连接」「知乎依据本地缓存」；
- 网络：performance resource entries 的外部请求数 = 0，无 CloudBase/登录/远程字体请求；
- 移动端：375×812，`documentElement.scrollWidth === 375`，无横向溢出；
- 宠物拖动：从右下角拖至 (826, 518.5)，位置实时更新；拖动面 `touch-action: none`，避免移动端滚动接管；
- 静音状态：D1 无音频，按钮明确禁用并标注「语音尚未启用」，不伪造可用状态；
- 宠物收起：刷新后仍为收起态，仅显示小头像，展开按钮可见。

## 验收中修复的问题

1. 宠物父级 pointer capture 吞掉控制按钮 click：拖动处理器现在排除按钮目标；
2. 收起后仍渲染完整宠物：完整宠物容器在收起态隐藏，只保留头像入口；
3. 独立审查修复：localStorage getter 异常安全回退、拖动面 `touch-action: none`、无音频时禁用静音按钮、依赖守卫纳入 JSX。

## 截图

- `desktop.png`：1280×900 桌面首屏、L1 选中、看山展开；
- `mobile-collapsed.png`：375×812 移动端、看山收起；
- `mobile-before-fix.png`：修复前移动端状态（保留为缺陷证据）。

## 范围说明

D1 只完成网页底座、四阶段选择与页面内宠物。情绪签到、任务推荐、专注、复盘、复习、知乎代理、Tauri 桌面壳尚未实现，按 D2–D4 推进。
