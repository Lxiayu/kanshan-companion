# 02 — 技术设计（网页优先版）

## 1. 总体架构

```text
┌──────────────────────────────────────────────────────────────┐
│                      看山学伴（新比赛项目）                   │
│                                                              │
│  ┌────────────────────────────┐   ┌────────────────────────┐  │
│  │ 网页主应用（React）         │   │ 桌面壳（Tauri，增强）   │  │
│  │ - 页面内宠物                │   │ - 复用网页构建产物       │  │
│  │ - 阶段/情绪/任务/专注/复盘  │   │ - 透明真实桌面宠物       │  │
│  │ - 复习/进度/设置            │   │ - macOS 优先，Windows兼容│  │
│  └─────────────┬──────────────┘   └───────────┬────────────┘  │
│                │                               │             │
│  ┌─────────────▼───────────────────────────────▼───────────┐  │
│  │ 共享纯逻辑 core（JS）                                  │  │
│  │ 阶段路线 / 情绪任务 / 状态机 / 苏格拉底 / 复习 / RAG     │  │
│  └─────────────┬───────────────────────────────┬───────────┘  │
│                │                               │             │
│  ┌─────────────▼────────┐              ┌────────▼─────────────┐  │
│  │ 本地数据适配层       │              │ 知乎 API 代理         │  │
│  │ Web: IndexedDB/LS   │              │ CloudBase/Serverless │  │
│  │ Desktop: SQLite     │              │ - Access Secret      │  │
│  └──────────────────────┘              │ - 缓存/限流/引用清洗  │  │
│                                        └────────┬─────────────┘  │
│                                                 │ HTTPS        │
│                                         ┌───────▼────────┐      │
│                                         │ 知乎开放 API    │      │
│                                         │ 搜索/直答       │      │
│                                         └────────────────┘      │
└──────────────────────────────────────────────────────────────┘

开发期：官方 Skill / Zhihu CLI / MCP 可用于内容准备、额度查询与接口验证
运行时：HTTP API 走代理；秘密不进入网页或桌面二进制
```

## 2. 已确认的载体策略

1. **网页优先**：公网网页是主交付与评委入口；
2. **页面内宠物**：网页内的主要陪伴交互，不依赖浏览器权限；
3. **桌面增强**：Tauri 跨平台壳，提供真实桌面宠物；先 macOS，再 Windows；
4. **同一套核心**：网页与桌面共享 `shared/` 逻辑、素材、UI 组件与数据契约；
5. **公网部署后置**：先本地开发与构建；用户后续解决公开 URL；
6. **暂不签名**：macOS ad-hoc/未签名先验证，正式签名后置。

## 3. 目录设计（review 通过后创建）

```text
kanshan-companion/
  web-app/                       # 主应用：从原版网页/Qoder版裁剪改造
    index.html
    vite.config.js
    package.json
    src/
      main.jsx
      App.jsx
      index.css                 # 复制旧 Tailwind 主题
      core/                     # build-core.mjs 生成，gitignore
      components/
        ui/                     # 复用 Button/SocraticCard/EvidenceGem
        pet/InPagePet.jsx
        companion/CompanionBubble.jsx
        learning/LearningPath.jsx
        mood/MoodPicker.jsx
        mission/MissionCard.jsx
        focus/FocusHUD.jsx
        chat/ChatPanel.jsx
        chat/MessageBubble.jsx
        review/ReviewPanel.jsx
        progress/ProgressPanel.jsx
        settings/SettingsPanel.jsx
        zhihu/ZhihuCitationCard.jsx
      lib/
        storage-web.js          # IndexedDB/localStorage
        ai-web.js               # 演示模式 + 代理/BYOK 适配
        companion.js
        socratic.js
        review.js
        scheduler-web.js        # 页面内提醒；桌面端由 Rust 调度
        zhihu.js
  desktop-shell/                 # 增强：Tauri 包装同一 web-app
    src-tauri/
      Cargo.toml
      tauri.conf.json            # frontendDist 指向 ../web-app/dist
      capabilities/default.json
      src/
        lib.rs
        ai.rs                    # 复用改造
        scheduler.rs             # 复用改造
        pet.rs                   # 真实桌面宠物窗口
      tests/
        ai_http.rs
    package.json                 # Tauri 命令与构建脚本
  zhihu-proxy/
    index.js                     # CloudBase Function / serverless
    package.json
    README.md
  shared/
    companion-core.js
    learning-path.js             # 新：AI 学习路线数据/规则
    chat-domain.js
    guided-learning-policy.js
    material-search.js
    tutor-tools.js
    review-domain.js
    fsrs.js
    session-memory.js
    context-assembler.js
    mastery-model.js
    knowledge-trace.js
  scripts/
    core-entry.mjs
    build-core.mjs
    core-build.test.mjs
  assets/kanshan/
  resources/
  docs/
```

**复用方式**：从旧 `frontend/` 或用户提供的 Qoder 版复制网页脚手架、页面与组件进入 `web-app/`，再删除 CloudBase/登录/同步耦合；桌面壳只包装 `web-app/dist`，不复制第二套前端。

## 4. 模块边界

### 4.1 `shared/companion-core.js`（新，纯函数）

- AI 学习阶段解锁；
- 情绪 → 任务推荐；
- 任务 → 专注阶段；
- 专注/复盘/复习 → 角色状态；
- 气泡文案选择；
- 连续天数与轻量进度。

接口：

```js
resolveLearningStage({ completedStages, understanding, reviewsDone })
recommendMission({ stage, mood, availableMinutes, dueCount })
resolveCompanionState({ event, mood, focusProgress, lastInteractionAt })
selectBubble({ state, progress, mood })
applyReviewRating(card, rating, now)
```

约束：无 IO、无 React、无 Tauri；node:test 全覆盖。

### 4.2 `shared/learning-path.js`（新）

- 4 个阶段：小白、上手、进阶、大师；
- 每阶段目标、原创摘要、3–4 个问题、2–3 张卡、学会标志；
- 阶段解锁规则；
- 不把旧闭包材料作为主路线，避免与旧作品过于相似。

### 4.3 `shared/learning-core`（复用旧 shared）

- `guided-learning-policy.js`：系统/用户提示词、单问题约束；
- `material-search.js`：本地材料/知乎材料检索排序；
- `tutor-tools.js`：工具循环（裁剪）；
- `review-domain.js` / `fsrs.js`：复习调度（UI 简化 1/3/7）；
- `session-memory.js` / `context-assembler.js`：跨会话摘要与上下文预算；
- `mastery-model.js` / `knowledge-trace.js`：可选理解度。

### 4.4 网页数据层 `storage-web.js`

- 复用旧 `local-db.js` 的查询语义思路，但浏览器优先用 IndexedDB；
- 简单实体可放 localStorage；
- 数据模型：profile、learning_progress、missions、focus_sessions、conversations、messages、review_cards、zhihu_cache、settings；
- 无账号、无云同步；
- 损坏数据回退种子；一键重置；
- 日期索引统一 ISO/epoch，避免旧项目 `due_at` 为 null 的问题。

### 4.5 桌面数据层

- 复用旧 `local-db.js` + 最小 SQLite schema；
- 与网页共享实体接口，便于逻辑复用；
- 不做 outbox/同步。

### 4.6 AI 层

**正式供应商**：用户尚未开通，配置留空。

**本地测试**：

- StepFun `step-5-preview`；
- Base URL：`https://api.stepfun.com/step_plan/v1`；
- Key 从本机 ZCode 配置或环境变量读取，不写仓库；
- 详细见 `resources/ai/stepfun-test-provider.md`。

**网页**：

- 默认演示模式；
- 真 AI 走服务端代理或用户 BYOK（需处理 CORS）；
- 不在前端保存共享 key。

**桌面**：

- 复用 `ai.rs` reqwest + keychain；
- 新服务名 `com.kanshan.companion.ai`；
- 可复用用户现有供应商配置，但正式比赛模型待用户开通。

### 4.7 页面内宠物

- React 组件，固定/可拖动于页面角落；
- 不依赖透明窗口权限；
- 状态来自 `companion-core`；
- 可收起、静音、切换动画；
- 移动端缩为小头像 + 气泡，不遮挡输入框。

### 4.8 真实桌面宠物

- Tauri 透明、置顶、可拖动、不抢焦点窗口；
- 复用网页 GIF 与状态；
- 主窗口关闭后宠物继续；
- 托盘显示/隐藏/退出；
- macOS 优先；Windows 构建目标保留；
- 失败时自动降级页面内宠物，不阻塞网页交付。

### 4.9 知乎代理

- CloudBase Function 或等价 serverless；
- Access Secret 从环境变量读取；
- 首选知乎搜索；直答备选；
- 缓存：搜索 24h、直答 24h、热榜 1h；
- 限流：每 IP 60 次/小时；直答全局 ≤100/天；
- 错误/额度耗尽返回明确错误码；
- 客户端降级本地缓存；
- 不在响应/日志中回传 secret。

### 4.10 开发期 CLI / Skill / MCP

- 官方 Skill 已放入 `resources/zhihu-skill/`；
- CLI 用于开发期搜索、额度查询、内容准备；
- MCP over SSE 可供 Agent 调用四类能力；
- 运行时不依赖 CLI；HTTP API 走代理；
- 所有调用遵守额度与频次，先查 quota，再调用。

## 5. 数据模型

| 表/实体 | 关键字段 | 用途 |
|---|---|---|
| `profile` | stage, mood, streak, last_active_date, settings_json | 当前陪伴状态 |
| `learning_progress` | stage_id, understanding, completed, completed_at | AI 学习路线进度 |
| `mood_checkins` | mood, created_at | 情绪签到 |
| `missions` | stage_id, mood, duration_min, title, steps_json, status | 任务推荐 |
| `focus_sessions` | mission_id, started_at, ended_at, duration_sec, status | 专注记录 |
| `conversations` | stage_id, material_id, started_at, completed, understanding | 复盘会话 |
| `messages` | conversation_id, role, content, evidence_json, created_at | 对话 |
| `review_cards` | stage_id, front, back, concept, due_at, interval_days, reviews, last_rating | 复习队列 |
| `zhihu_cache` | query_hash, source, result_json, fetched_at, expires_at | 本地降级缓存 |
| `settings` | key, value | 通知/安静时段/AI 模式 |

## 6. 角色状态机

```text
greeting → stage_select → checking_in → mission_ready → focusing ↔ paused
                                                  │
                                                  ▼
                                            reflecting → review_ready
                                                  │
                                                  ▼
                                            celebrating → stage_complete
                                                  │
                                                  ▼
                                               next_stage
```

状态 → 动画：

| 状态 | GIF | 气泡示例 |
|---|---|---|
| greeting | greeting | 今天也一起学一点吧 |
| stage_select | idle | 想从哪一站开始？ |
| tired | sleepy | 累了就先做 5 分钟，不算失败 |
| focusing | computer | 我在这里，慢慢来 |
| paused | sleepy | 休息好了就继续 |
| reflecting | idle | 先用自己的话说说看 |
| celebrating | sway | 这次是真的学会了 |
| stage_complete | greeting | 下一站，已经为你打开 |

## 7. AI 提示词契约

```json
{
  "content": "下一个问题（一次只问一个）",
  "understandingLevel": 0.0,
  "shouldAdvance": true,
  "feedback": "一句证据判断",
  "concepts": ["概念"],
  "evidence": { "quote": "学生原话片段", "quality": "weak|partial|good" }
}
```

- 演示模式：预置分支 + 关键词匹配；
- 真 AI：JSON 解析、单问题约束、evidence 子串校验、失败重试一次；
- 知乎材料作为 RAG 上下文；
- 失败降级演示模式。

## 8. 安全与隐私

- `.env.local` 已保存知乎 Access Secret，并被 `.gitignore` 排除；**不要提交/打包进参赛仓库**；
- 文档只记录变量名与配置方法，不记录 secret；
- AI key 只进 keychain/环境变量；
- 知乎 secret 只在后端；
- 本地数据可清除；不采集通讯录/文件/位置；
- 官方刘看山仅比赛期间使用；
- CSP 限制远程脚本；不用 `dangerouslySetInnerHTML`；
- 提交前扫描仓库、bundle、二进制、日志、截图、视频。

## 9. 构建与部署

- 网页：`web-app` 构建静态产物；公网部署由用户后续解决；
- 桌面：Tauri `frontendDist` 指向 `web-app/dist`，macOS/Windows；
- 代理：CloudBase/serverless，secret 环境变量；
- 暂不签名；
- 本地开发不依赖公网 URL；先准备可部署产物与说明。

## 10. 降级策略

| 故障 | 降级 |
|---|---|
| 页面内宠物遮挡/性能差 | 缩为头像 + 气泡，或关闭动画 |
| 桌面透明窗口失败 | 只交网页 + 页面内宠物 |
| Windows 构建不及 | 先交网页 + macOS |
| 知乎 API 失败/额度耗尽 | 本地预置真实缓存，明确标注 |
| AI 未开通/失败 | 演示模式 |
| 公网部署未解决 | 先本地录屏 + 安装包；提交前必须补体验链接 |

## 11. 技术 spike

1. 网页内宠物与核心闭环（最先做）；
2. 原版网页组件裁剪后无 CloudBase 依赖；
3. StepFun 测试 Provider 接入（已验证 HTTP 200）；
4. 知乎搜索代理与缓存（已验证 Access Secret + 1 次搜索）；
5. Tauri 透明桌面宠物（macOS）；
6. Windows 构建兼容（后置）。
