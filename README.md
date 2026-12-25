# Day Planner · 悬浮球日程面板（MV3 独立移植版）

这是 **`dsh-day-planner` 面板的原样移植**（faithful port），不是仿写版：侧边栏里运行的就是原插件
`src/client.tsx`（18,102 行，含 Axis / List / 迷你日历 / 双击内联编辑 / Form+Raw 新增 / Track Time /
子步骤 / 笔记悬浮预览 / 完成音效 / Aura·Dusk·Copper·Slate·Obsidian 主题），只把 Harness 的外壳换成
浏览器扩展：网页边缘的悬浮球 → 侧边栏 / 页内抽屉。

[中文说明](#中文说明) · [English notes](#english-notes)

---

## 中文说明

### 预览

| 时间轴（明亮 · 原版 Axis） | 时间轴（暗色） |
| --- | --- |
| ![时间轴明亮](docs/screenshot-timeline.png) | ![时间轴暗色](docs/screenshot-dark-axis.png) |

| 清单 + 迷你日历（暗色） | 工具 / 偏好设置 |
| --- | --- |
| ![清单](docs/screenshot-list.png) | ![工具](docs/screenshot-tools.png) |

| 新增待办（Form / Raw） | 悬浮球 → 页内抽屉 |
| --- | --- |
| ![新增](docs/screenshot-add.png) | ![抽屉](docs/screenshot-drawer.png) |

### 移植了什么（不是重写）

| 层 | 来源 | 说明 |
| --- | --- | --- |
| UI | `dsh-day-planner/src/client.tsx` | **逐行照搬**，仅改动 5 处私有日记目录字符串 + 末尾追加导出块 |
| 音效 | `dsh-day-planner/src/soundcn/*` | 6 个文件原样保留（success-chime / confirmation-001·002 / glass-001 / sound-engine） |
| 样式 | `client.tsx` 内置 263 KB CSS | 原封不动注入，`body[data-ds-dark-theme]` 700 条暗色规则全部生效 |
| 解析 / 变更 | `dsh-day-planner/index.mjs` | `parseDayWithCaldav` / `computeDayProgress` / 动作处理器移植为同构 TypeScript（`src/dsh-port/server-core.ts`） |
| 后端 | `api/dsh-day-planner/*` | 浏览器内虚拟后端（`src/dsh-port/api-bridge.ts`），三种模式同一套 UI |
| CalDAV | `dsh-day-planner/integrations.mjs` | `PROPFIND`/`REPORT`/`PUT`/`DELETE` 客户端 + RRULE 展开器 + EXDATE 注入，移植到 `src/dsh-port/caldav/` |
| 块引用 | `index.mjs` 的 `resolveEmbedTarget` | 独立版无 vault，改为按日记源解析并缓存（`src/dsh-port/embed-resolver.ts`） |

唯一的 shim 是 Harness 的两个 UI 原语（`Tooltip` / `Button`），以及 `--dsw-alias-*` 设计令牌
（12 个变量、亮/暗两套，见 `src/dsh-port/dsw-theme.css`）。

### 悬浮球与侧边栏（v0.3.2）

- 侧边栏打开时，该窗口所有标签页的悬浮球自动隐藏（悬停快捷条一并隐藏），关闭后原位、原侧恢复；每个窗口独立判断。
- 关闭判定不依赖不存在的 ：打开时记录 windowId，面板文档每 4 秒心跳，// 立即置为关闭，超过 10 秒无心跳视为已关闭（防止崩溃后永久隐藏）。
- 设置项 **面板打开时隐藏悬浮球**（默认开）。

### 三种数据源（设置页切换）

1. **本地 Markdown（默认，零配置）**
   日记存在 `chrome.storage.local`（`## Day Planner` 区块格式）。所有动作（完成 / 进行中 / 推迟 /
   新增 / 重排 / 聚拢 / 设置标记 / 编辑行 / 子步骤增删改）都在本地按服务端同一套规则改写原文本。
2. **FastNoteSync 直连**
   读取 **只用** `GET /api/note?vault=&path=`；写入 `POST /api/note` 并带显式 `id`（新建为 `skip`）、
   `vault`、`path`、`content`、`size`（字节）。解析与动作引擎与本地模式完全一致。
3. **Day Planner API（Harness 服务端）**
   `plan` / `range` / `note` / `action` / `prefs` / `integrations` / `integrations/test` /
   `caldav/reconcile` / `font/stfangsong.woff2` **1:1 转发**到你的服务地址，于是 CalDAV 融合、
   双链/嵌入解析、STFangsong 字体等只有服务端才有的能力原样可用（动作名零错配）。

浏览器内后端产出的 payload 字段与服务端一致：`items` / `date` / `today` / `isToday` / `nowHhmm` /
`nowMins` / `contentHash` / `stats.progress` / `current` / `next` / `subtodos` / `startMins` /
`endMins` / `durationMins` / `supMins` / `subMins` / `status` / `marker` / `body` / `raw` / `line` /
`section` / `tags` / `anchor` / `hasEmbed` / `hasAnchor` / `canonicalKey` …

#### 原生 CalDAV（v0.3.1：只要邮箱 + 密码）

默认视图只有两个输入框：**邮箱** 和 **应用专用密码**，点一次「发现并连接」。面板内的 CalDAV 卡片同样支持留空地址：点「测试连接」时会先用邮箱自动发现，成功后把真实集合 URL 写回输入框并持久化。

- **自动发现**：未填服务器地址时，按域依次尝试 `https://<domain>/.well-known/caldav`、`mail.<domain>`、`dav.<domain>`、`caldav.<domain>`，再退回各 origin 根路径的 `PROPFIND`；找到后沿 `current-user-principal` → `calendar-home-set` 取到集合，`Depth: 1` 枚举日历并只保留支持 **VEVENT** 的集合。
- **记住结果**：解析出的服务器与集合 URL 存入 `chrome.storage.local`，下次启动直接使用；换密码或点「重新发现」才会重跑。手动 URL 在「高级设置」里，发现成功后会预填。
- **协议**：`PROPFIND`（发现）/ `REPORT calendar-query`（读取）/ `PUT`、`DELETE`（反向同步）；HTTP Basic。
- **后台执行**：所有 CalDAV 请求经 MV3 service worker（`CALDAV_FETCH`）发出，宿主权限在 worker 内生效，不受页面 CORS / 预检限制。
- **错误人话**：无权限 → 请先点「授予访问权限」；连不上 → 无法连接服务器，检查地址；401 → 账号或应用专用密码不正确；403 → 该账号没有日历权限；404 → 找不到日历集合，正在尝试自动发现；405 → 该地址不是日历集合；真超时 → 服务器 20 秒内无响应，并附已尝试的 URL 列表。
- **解析**：手写 RFC 5545 子集（零第三方依赖）：DAILY / WEEKLY(BYDAY) / MONTHLY(BYMONTHDAY) / YEARLY、COUNT、UNTIL、EXDATE、RECURRENCE-ID、全天事件、DTSTART/DTEND/DURATION、TZID 与 UTC → UTC+8。
- **反向同步**：`[x]`/`[-]` → 循环事件追加 EXDATE 并 bump DTSTAMP/SEQUENCE，一次性事件 DELETE。

### 跨文件块引用（v0.3.0）

`![[2026-12-22#^cal-20261222-5e3c60]]` 现在会在 payload 发出前解析：读取目标日记 → 找到 `^anchor` 行 → 去掉任务语法/时长/锚点 → 以「日期小标签 + 干净文本」渲染；解析结果按目标内容缓存，31 天范围视图不会重复拉取。目标日记缺失、锚点不存在、循环引用或认证失败时降级为 `12-22 · 未找到引用`，绝不把 `[[...]]` 或 `^cal-…` 泄漏给读者。普通 `[[双链|别名]]` 同样只显示可读别名。

### FastNoteSync 直连（v0.2.1 修复后）

| 字段 | 正确填法 | 常见错误 |
| --- | --- | --- |
| Vault | `obsidian`（单个名称） | 填成 `notes/xxx/dailynotes` 这类路径 |
| Daily Notes Directory / 日记路径模板 | `notes/dailynotes`，或模板 `notes/dailynotes/{{YYYY-MM-DD}}.md` | 只写 `notes/dailynotes.md`（缺少日期） |
| Auth Token | 面板 Sync 卡片或设置页任一处填写即可 | —— 两处现在共用同一份配置 |
| 访问权限 | 首次使用点「授予访问权限」 | 未授权时浏览器直接拦截 fetch |

- **Test 是真实请求**：会真的发出 `GET <base>/api/note?vault=…&path=<今天>.md`，返回 HTTP 状态、真实延迟、vault、探测路径，以及 `404（今天还没有日记）` / `401/403 认证失败` / `code 308 令牌过期` 的真实结果。
- **远程模式绝不写入演示数据**：404 只显示空日程；认证/网络错误会在面板顶部常驻红条（含「设置」按钮），不再用示例任务掩盖问题。
- 面板 Sync 卡片与设置页是**同一份配置**（`chrome.storage.local`）；令牌只以 `…abcd` 形式回显，从不导出。

![同步失败提示](docs/screenshot-sync-error.png)

### 升级与配置迁移（v0.3.5）

Chrome 按**扩展 ID** 隔离 `chrome.storage.local`；解压版扩展的 ID 由**加载目录**推导，除非 manifest 里带 `key`。所以：

- **同一目录覆盖升级 → 自动继承**：把新构建解压覆盖到旧目录，点「重新加载」，配置原样保留。
- **每次换目录 → 会被当成新扩展**（旧数据仍在旧 ID 下，不是被清空）。
- 从 v0.3.5 起 manifest 内置固定 `key`，**ID 与目录无关**：`ninbhkhmaolpdfndbbfaipekfnhmbljh`，任何目录加载都是同一身份、同一份存储。
  - 该 key 由 RSA 2048 公钥（SPKI DER，base64）生成；**换掉 key 等于换身份，存储会再次“清空”**，请勿修改。
  - 重新生成方式：`openssl genrsa -out k.pem 2048 && openssl rsa -in k.pem -pubout -outform DER | base64 -w0`，把输出填入 `public/manifest.json` 的 `key`；ID = SHA-256(公钥 DER) 前 16 字节按 a–p 映射。
- **设置页顶部「配置迁移」**：导出为 `day-planner-config-YYYYMMDD-HHmm.json`（默认不含令牌/密码，可勾选包含），导入支持文件与粘贴，校验版本后**合并**而非整体替换。

### 已经丢了配置怎么办

旧值仍在**旧 ID** 名下。任选其一：

1. 把任意版本解压回**旧目录**并加载 → 打开设置页 →「导出配置」→ 卸载该条目 → 用 v0.3.5 从新目录加载 →「导入配置」。
2. 若旧条目还在 `chrome://extensions`，先不要移除：在同一路径加载一次旧构建，导出后再删旧条目。
3. 在新构建里直接填回 FastNoteSync 地址/令牌与 CalDAV 邮箱/密码（其余默认值可接受），之后用固定 key 的版本就不会再丢。

## 安装

1. 在 Releases 下载 `day-planner-extension-v0.3.3.zip` 并解压；
2. `chrome://extensions` → 开启开发者模式 → **加载已解压的扩展程序** → 选择解压目录；
3. 任意网页右侧出现悬浮球：**点击**开侧边栏（不支持时自动降级为页内抽屉），**悬停**出快捷操作
   （快速新增 / 在此站点隐藏 / 设置），**拖动**可沿边缘移动并自动吸附；
4. 快捷键 `Alt+Shift+P` 呼出面板。

### 设置

- 悬浮球右键菜单的「设置」或扩展详情页的「扩展选项」打开设置页：数据源（三种模式 + 地址/令牌）、
  悬浮球（开关 / 尺寸 / 不透明度 / 面板或抽屉 / 隐藏站点）、本地日记编辑与导入导出、语言与主题。
- 面板内部的原版「工具」菜单（☰）保留全部偏好：视图、缩放、隐藏已完成、Track Time 延迟、
  双击编辑、完成音效、Aura / Dusk / Copper、Slate / Obsidian、迷你日历等，写入
  `api/dsh-day-planner/prefs`（本地模式即 `chrome.storage.local`）并持久化。

### 已知边界

- **本地 / FastNoteSync 模式**没有 vault，`[[双链]]` 与 `![[嵌入]]` 按 Obsidian 的“未解析链接”
  样式渲染（同样的 DOM 结构与回退标题），不会跨文件取正文；需要真实解析时用 Day Planner API 模式。
- **CalDAV** 只在 Day Planner API 模式下可用（独立扩展不内置 CalDAV 客户端）。
- **STFangsong 字体**：为了不把 5.6 MB 有版权的字体二进制放进公开仓库，`@font-face` 仍指向
  `api/dsh-day-planner/font/stfangsong.woff2`（连服务端即生效），否则回落到
  `Georgia / Noto Serif CJK SC / Songti SC / serif`。
- 侧边栏由浏览器控制宽度，与 Harness 右栏宽度接近但不完全相同；页内抽屉宽度 `min(430px, 94vw)`。

### 从源码构建

```bash
npm install
npm run typecheck   # tsc --noEmit（严格模式；移植文件带 @ts-nocheck）
npm test            # 50 个测试：解析引擎 / 变更 / API 工具 / 设置页渲染
npm run build       # esbuild → dist/（图标由 sharp 从 icon.svg 光栅化）
npm run package     # day-planner-extension-v0.3.3.zip
```

`dist/` 本身就是可直接加载的扩展目录。

### 目录

```
src/dsh-port/
├── client.tsx              # 原版 UI（18,102 行，仅 5 处字符串 + 导出块改动）
├── soundcn/                # 原版音效（6 文件）
├── server-core.ts          # 服务端解析 / 变更引擎的同构移植
├── api-bridge.ts           # api/dsh-day-planner/* 浏览器虚拟后端
├── dsw-theme.css           # Harness 设计令牌（亮 / 暗）
├── ui-primitives-shim.tsx  # Tooltip / Button 垫片
└── mount.tsx               # 挂载 DayPlannerBody + 主题桥
src/sidepanel/main.tsx      # 只负责挂载，不重绘任何 UI
src/content/index.ts        # 悬浮球 + 页内抽屉
src/background/index.ts     # sidePanel / 快捷键 / 降级信号
src/options/                # 扩展设置页
```

### 隐私

无遥测、无第三方请求；本地模式完全离线；远程模式只与你填写的服务通信；仓库内不含任何私有域名、
内网地址、令牌或个人日记路径。MIT 许可。

---

## English notes

A **faithful standalone MV3 port** of the `dsh-day-planner` sidebar panel — not a lookalike rewrite.

- The side panel mounts the original `DayPlannerBody` from `dsh-day-planner/src/client.tsx`
  (18,102 lines): Axis timeline, List view with mini-calendar, double-click inline editing,
  Form/Raw add, Track Time recenter, sub-todos, note hover previews, completion chimes, and the
  Aura / Dusk / Copper / Slate / Obsidian theme presets. Only five private vault-path strings were
  changed and an export block appended; the 263 KB stylesheet is injected untouched.
- A scoped `window.fetch` bridge implements `/api/dsh-day-planner/*` in the browser:
  `local` (chrome.storage Markdown, fully offline), `fastnotesync` (GET to read, POST with an
  explicit id to write) and `day-planner-api` (1:1 forward to your server, so CalDAV fusion, vault
  link resolution and the STFangsong font keep working).
- The parsing/mutation engine is a straight TypeScript port of the plugin's server core, so payloads
  and actions (`done`, `doing`, `postpone`, `add`, `reorder`, `gather`, `setMarker`, `editLine`,
  `toggleSubtodo`, `addSubtodo`, `deleteSubtodo`, `editSubtodo`) match the real backend.
- Floating ball + side panel + in-page drawer, `Alt+Shift+P`, per-site hiding, three extension themes.

Build: `npm install && npm run typecheck && npm test && npm run build && npm run package`.
Load `dist/` via `chrome://extensions` → Developer mode → Load unpacked. MIT licensed.
