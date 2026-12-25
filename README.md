# Day Planner · 悬浮球日程面板

一个独立的 Manifest V3 浏览器扩展：网页边缘的悬浮球，点一下就在侧边栏打开今天的日程计划。
读写 **Obsidian Day Planner 语法**，内置三种数据源：本地 Markdown（零配置）、Day Planner API、FastNoteSync。

[中文说明](#中文说明) · [English](#english-notes)

---

## 中文说明

### 预览

| 悬浮球（平铺在网页边缘） | 时间轴面板 |
| --- | --- |
| ![悬浮球](docs/screenshot-floating-ball.png) | ![时间轴](docs/screenshot-timeline.png) |

| 列表视图 | 设置页 |
| --- | --- |
| ![列表](docs/screenshot-list.png) | ![设置](docs/screenshot-options.png) |

### 这是什么

Day Planner 把一个轻量的日程面板嵌进你正在浏览的任何网页：

- 网页右侧（或左侧）边缘常驻一个**悬浮球**，可以沿边缘上下拖动，松手自动吸附到最近的一侧；
- **悬停**悬浮球会展开一条细长的快捷操作条：快速新增 / 在此站点隐藏 / 打开设置；
- **点击**悬浮球打开浏览器**侧边栏**；如果当前浏览器不支持侧边栏（或你选择了抽屉模式），会自动降级为**页面内滑动抽屉**，功能完全一致；
- 侧边栏里是一条紧凑的日程面板：**左侧内容 + 最右侧竖向图标栏**（时间轴 / 列表 / 新增 / 设置，底部是主题、设置页、隐藏已完成）。

不注入任何第三方脚本，不上传任何数据，不依赖任何服务器即可使用。

### 功能一览

| 模块 | 能力 |
| --- | --- |
| 时间轴 | 按时间排布任务卡片、显示当前时间红线、自动滚动到「现在」、回到当前时间按钮 |
| 列表 | 状态筛选（全部 / 待办 / 进行中 / 已完成 / 已延后）、关键词搜索、子任务展开 |
| 新增 | 标题、开始时间、预计时长、分组、固定日程；也支持直接粘贴一行原始 Markdown |
| 设置 | 数据源切换、连接测试、权限授予、主题、语言、自动刷新、悬浮球尺寸与站点隐藏列表 |
| 主题 | 暗色 / 明亮 / 纸感三套，`color-scheme` 同步、细滚动条 |
| 交互 | 勾选完成、标记进行中、延后、按时间排序、按预计时长排序 |

### 安装（从 Release）

1. 在 Releases 页面下载 `day-planner-extension-v0.1.0.zip`；
2. 解压到一个固定目录；
3. 打开 `chrome://extensions`，右上角开启**开发者模式**；
4. 点击**加载已解压的扩展程序**，选择解压出来的目录；
5. 打开任意网页，右侧边缘就会出现悬浮球。

Edge 等 Chromium 内核浏览器同理（`edge://extensions`）。

### 使用

- **点悬浮球**：打开侧边栏 / 抽屉；
- **Alt + Shift + P**：键盘快捷键，随时呼出面板；
- **点扩展工具栏图标**：同样打开面板；
- **拖动悬浮球**：沿边缘上下移动，松手自动吸附；
- **悬停悬浮球**：快捷新增、在此站点隐藏、打开设置；
- 面板顶部可以切换日期，箭头前后翻页。

### 三种数据源

在**设置页**（右键扩展图标 → 选项，或面板右栏的设置入口）里切换：

#### 1. 本地 Markdown（默认，零配置）

日程以 Markdown 文本保存在扩展的 `chrome.storage.local` 中。首次打开某一天会自动写入一份示例日程，方便立刻看到效果。

- 在设置页可以直接编辑任意日期的日记原文；
- 支持导出 / 导入 JSON 备份；
- 完全离线，不会发出任何网络请求。

#### 2. Day Planner API

对接自建的日程服务：

| 方法 | 路径 | 请求体 | 说明 |
| --- | --- | --- | --- |
| POST | `/api/dsh-day-planner/plan` | `{ "date": "2026-12-25", "forceRefresh": true }` | 读取某天的计划，返回 Markdown 或任务数组 |
| POST | `/api/dsh-day-planner/action` | `{ "action": "done", "date": "...", "keyword": "...", "rawLine": "...", "time": "09:00" }` | 服务端动作：`done` / `reopen` / `doing` / `postpone` / `add` / `sort`（`sortBy: "time" \| "sup"`） |
| POST | `/api/dsh-day-planner/note` | `{ "date": "...", "content": "<完整 Markdown>" }` | 动作接口不可用时的回退：整篇写回 |

扩展会先尝试动作接口，返回 404/405 时自动回退到整篇写回；两者都不支持时面板会明确提示只读。

如果接口需要鉴权，在设置页填写访问令牌，扩展会带上 `Authorization: Bearer <token>`。

#### 3. FastNoteSync 直连

直接读写 FastNoteSync 笔记库里的日记文件：

- 读取：`GET /api/note?vault=<vault>&path=<path>`（**只读，绝不用 POST 读取**）；
- 写入：`POST /api/note`，请求体包含显式 `id`（新建时为 `skip`）、`vault`、`path`、`content`、`size`（字节数）。

日记路径模板默认 `notes/dailynotes/{{YYYY-MM-DD}}.md`，支持 `{{YYYY-MM-DD}}`、`{{YYYY}}`、`{{MM}}`、`{{DD}}` 四个占位符。

> 跨域访问需要在设置页点一次**授予访问权限**，扩展会通过 `chrome.permissions.request` 只申请你填写的那个域名。

### 支持的 Day Planner 语法

```markdown
- [ ] 09:00 整理待办清单 <sup>15m</sup> #work ^anchor
- [/] 09:30 撰写周报提纲
  - [ ] 子任务会挂在父任务下面
- [<] 14:00 - 15:00 团队同步会议
- [x] 17:30 DONE 复盘笔记 <sub>25m</sub>
- [ ] 20:00 阅读 [[书单|读书笔记]] 📅 2026-12-26
```

| 标记 | 含义 |
| --- | --- |
| `[ ]` | 待办 |
| `[/]` | 进行中 |
| `[x]` / `[X]` | 已完成 |
| `[<]` | 固定日程（占用一段时间） |
| `[>]` | 已延后 |
| `[!]` | 重要 |
| `[?]` | 待确认 |
| `[-]` | 已取消 |

另外支持：`HH:mm` 与 `HH:mm - HH:mm`、`<sup>25m</sup>` 预计时长、`<sub>12m</sub>` 实际耗时、`#tags`、`^anchor`、`[[wikilink|label]]`、`📅 YYYY-MM-DD`、缩进子任务、frontmatter 与代码块自动跳过。

所有编辑都是**行级最小改动**：未触碰的行原样保留，frontmatter、注释、其他插件写的内容都不会丢失。

### 从源码构建

环境要求：Node.js 20+（开发时使用 Node 22）。

```bash
npm install
npm run typecheck   # TypeScript 严格模式
npm test            # Vitest 单元测试
npm run build       # 输出 dist/
npm run package     # 打包 day-planner-extension-v0.1.0.zip
```

`npm run build` 会先用 `sharp` 把 `public/icons/icon.svg` 光栅化成 16/32/48/128 的 PNG 图标，再用 esbuild 打包 background / content script / 两个 React 页面，最后把静态资源复制到 `dist/`。

产物结构：

```
dist/
├── manifest.json
├── background.js        # service worker (MV3)
├── content.js           # 悬浮球 + 页内抽屉
├── sidepanel.html
├── options.html
├── assets/{sidepanel,options}.js
├── styles/{sidepanel,options}.css
└── icons/icon-{16,32,48,128}.png
```

`dist/` 本身就是可直接「加载已解压的扩展程序」的目录。

### 权限说明

| 权限 | 用途 |
| --- | --- |
| `sidePanel` | 打开浏览器侧边栏 |
| `storage` | 保存设置、悬浮球位置、隐藏站点、本地日程 |
| `activeTab` | 在当前标签页打开面板 / 抽屉 |
| `optional_host_permissions` | 仅当你配置远程数据源并手动授权后，才允许访问对应域名 |

扩展只声明了 `<all_urls>` 的内容脚本匹配用于渲染悬浮球，不读取页面内容，也不采集任何信息。

### 隐私

- 没有统计、没有遥测、没有远程配置；
- 默认模式下所有数据都在你自己的浏览器里；
- 远程模式只与你填写的服务通信；
- 导出的备份是纯文本 JSON，随时可以删掉。

### 许可证

MIT，见 [LICENSE](LICENSE)。

---

## English notes

A standalone Manifest V3 extension that puts an Obsidian-style Day Planner behind an Immersive-Translate-style floating ball.

- **Floating ball**: docked to the page edge, drag it vertically, it snaps to the nearest edge on release. Hover for a slim quick-action pill (quick add / hide on this site / settings). Click to open the panel.
- **Side panel first, drawer as fallback**: `chrome.sidePanel.open()` is used when available; otherwise the same UI is rendered as an in-page slide-over iframe.
- **Three data sources**: local Markdown in `chrome.storage.local` (default, zero setup), a self-hosted Day Planner HTTP API (`/plan`, `/action`, `/note`), and FastNoteSync REST (`GET` to read, `POST` with an explicit `id` to write).
- **Obsidian Day Planner grammar**: `[ ]`, `[/]`, `[x]`, `[<]`, `[>]`, `[!]`, `[?]`, `[-]`, `HH:mm` ranges, `<sup>` estimates, `<sub>` actuals, `#tags`, `^anchors`, `[[wikilinks]]`, `📅` due dates, indented sub-todos, frontmatter/code-fence aware.
- **Line-level mutations**: every edit touches only the target line, so the rest of your note stays byte-identical.

Build:

```bash
npm install
npm run typecheck
npm test
npm run build
npm run package
```

Load `dist/` via `chrome://extensions` → Developer mode → Load unpacked.

No telemetry, no third-party requests, MIT licensed.
