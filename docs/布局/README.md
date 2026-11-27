# BatonAI Desktop UI 1:1 矢量布局稿

本目录沉淀桌面端当前落地的 1:1 纯矢量设计稿（无截图、无位图），供 Affinity 直接打开编辑并反哺代码实现。

## 文件说明

- `batonai-desktop-all-in-one-v25-2624x8450.svg`：最新全景 1:1 纯矢量稿（左右并排 Light / Dark；全稿图标已从废弃的 Phosphor 运行时切换为仓库自研 `@batonai/ui/icons` 体系——Lucide 2.0 描边 + 8 枚精选 Phosphor Bold 几何 + `OpenAIBlossom` 358² 紧裁 + `AntigravityLogo` + `3407f94` 图标尺寸与暗色层次微调，并在底部增量追加 **v25 自研图标体系规范板** 与 **v25 Fork 场景 / 会话内修改模型 / 多 Provider 切换与降级场景板**；完整保留整页欢迎态、输入框 8 态、对话流元素、三栏工作台、侧栏/对话菜单、`⌘ K` 命令面板、应用图标与 v24 活跃对话工作台及「已归档」紧凑单行列表规范）。
- `batonai-composer-spec-v5-2624x1776.svg`：**输入框专项 1:1 纯矢量稿（v5 · 全英文文案）**（左右并排 Light / Dark，同步切换为自研 `@batonai/ui/icons`、修复描边/关闭按钮尺寸与暗色表面 Token；涵盖 4 档字符长度阶梯向上拉高、触达最大高度 `192px` 锁高内部滚动、ChatGPT 风格粘贴文本预览卡片、图片 / 视频真实缩略图渲染、对话流引用胶囊收起态 + Hover 浮层面板、运行中追问排队与工程尺寸规格表）。
- `batonai-conversation-stream-spec-v5-2624x4604.svg`：**对话流与 Assistant 渲染全场景 1:1 纯矢量稿（v5 · 增量新增，最新）**（左右并排 Light / Dark，由 `generate-conversation-stream-spec-v5-svg.mjs` 生成，使用本机 `Helvetica Neue` + `Menlo` 确保 Affinity 与浏览器渲染 1:1 一致；覆盖整窗对话流实景、Thinking 三态、Bash 五态、语义化工具/MCP/探索批处理/后台任务、内联 Diff 与边缘态、Markdown 表格/引用/三操作划词浮条、智能体生成图片/执行错误/回合底栏四态、静息无底无框子智能体五态与系统分隔、单行/多行/堆叠/离线审批、单选/多选/私密追问、用户富媒体/`@path`/`@session`/Steered/乐观发送三态、排队托盘与后台子任务停靠、页顶横幅/骨架屏/空态、T3 面包屑/溢出菜单/回合目录与流内来源分隔/历史分页窗口/只读子智能体底栏/旁支对话；`v1`–`v4` 历史稿完整保留归档）。
- `batonai-desktop-all-in-one-v24-2624x6514.svg` / `batonai-desktop-all-in-one-v23-2624x5298.svg` / `batonai-composer-spec-v4-2624x1776.svg`：历史迭代归档稿（保留不覆盖）。
- `batonai-task-board-v2-2624x3920.svg`：**任务看板统一侧栏与 Peek/全页交互 1:1 纯矢量稿（v2 · 增量新增，最新）**（左右并排 Light / Dark，由 `generate-task-board-v2-svg.mjs` 生成；移除左侧图标栏独立 Projects 入口，在 Tasks 内 1:1 复刻 `chovy-multica` 最新单侧栏 `WorkPanel`（`Views / Pinned / Projects` 树状折叠、Hover 无位移切换 `▸` 与 `+`、子节点 1px 连接线与活跃 Issue 保留高亮）；涵盖 01 全局看板+单侧栏、02 右侧 480px 浮层 Peek 预览与键鼠触发规范、03 `/tasks/:id` 全页详情双栏布局、04 从 WorkPanel 项目树进入的项目级看板与可折叠本地目录/Worktree 抽屉、以及 05 交互触发矩阵对照表）。
- `batonai-task-board-v1-2624x4460.svg`：**任务看板与项目分类 1:1 纯矢量稿（v1 · 历史留档）**（左右并排 Light / Dark，由 `generate-task-board-svg.mjs` 生成；早期双入口版，含独立 `/projects` 列表页）。
- `batonai-desktop-light-dark-1280x820.svg`：早期基础窗口稿（单窗口 `1280×820`）。
- `generate-affinity-svg.mjs`、`baton-icons-svg.mjs`（以及 `composer-state-panels.mjs`、`conversation-stream-board.mjs`、`page-alignment-board.mjs`、`conversation-workspace-v24-board.mjs`、`icon-system-v25-board.mjs`、`fork-model-provider-v25-board.mjs`、`generate-composer-spec-svg.mjs`）：与仓库 `design.md`、`packages/ui/src/icons/` 及代码 Token 保持 1:1 同步的矢量生成脚本，直接读取 `packages/ui/src/icons/sets/*.ts` 及官方 `claude.svg`、`openai-blossom-black.svg`。

重新生成并打开：

```bash
node docs/布局/generate-affinity-svg.mjs
open -a Affinity docs/布局/batonai-desktop-all-in-one-v25-2624x8450.svg

# 输入框专项稿
node docs/布局/generate-composer-spec-svg.mjs
open -a Affinity docs/布局/batonai-composer-spec-v5-2624x1776.svg

# 任务看板交互稿 v2（统一 Tasks 单侧栏 + Peek/全页规范）
node docs/布局/generate-task-board-v2-svg.mjs
open -a Affinity docs/布局/batonai-task-board-v2-2624x3920.svg

# 对话流与 Assistant 渲染全场景稿 v5
node docs/布局/generate-conversation-stream-spec-v5-svg.mjs
open -a Affinity docs/布局/batonai-conversation-stream-spec-v5-2624x4604.svg
```

### 0. 浮层立体阴影与输入框阴影边框规范（v21 起，同步写入 `design.md`）

- **所有浮层 Panel 统一带多层立体投影**：包括权限、工作目录、Git 分支、三栏模型选择器、`/` 斜杠指令、`@` 引用菜单、引用胶囊 Hover 浮层面板、侧栏/页头 `…` 菜单、`⌘ K` 命令面板、划词浮条与回合悬停浮卡；采用「漫射环境影 + 近景接触影 + `0.6px` 极细外轮廓」，营造明确的抬升立体感（分 `sm` / `md` / `lg` 三档，亮/暗主题独立调优）。
- **所有描边统一用 Ring Shadow（`box-shadow`）通用 class + 仓库 token & 输入框聚焦永无 `outline`**：凡需要描边的场景一律通过 `packages/ui/src/tokens.css` 的 `--baton-ring-shadow-width: calc(1px * 0.125)` 与 `--baton-ring-shadow-color-*` token，调用 `styles.css` 定义的通用 `ring-shadow*` class（`ring-shadow` / `ring-shadow-control` / `ring-shadow-composer` / `ring-shadow-composer-active` 等）模拟内描边，不使用硬 `border`；所有输入框聚焦时永不出现 `outline`。
- **对话撰写区双层表面与 Ring Shadow 规范**：亮色采用 `#ffffff` 画布 → `#f5f7fa` 外托盘 → `#ffffff` 内卡，暗色采用自然抬升阶梯 `#151821` 画布 → `#1b202b` 外托盘 → `#232937` 内卡（外托盘与对话流背景清晰分离）。**外层上下文托盘**使用 `shadow-composer-tray`（极细 `inset` ring shadow + 克制轻浮柔影，整体弱于浮层 Panel）；**内层输入卡**使用通用类 `ring-shadow-composer`（激活/聚焦切换为 `ring-shadow-composer-active`），无硬 `border`、无投影、聚焦永无 `outline`。
- **输入框字符长度自适应拉高、引用胶囊与附件可视化渲染规范（专项 v3）**：底边锚定向上生长，编辑区默认 `min-h: 48px`（1–2 行稳定不跳动），随内容增多经 `field-sizing: content` 平滑拉高，触达最大上限 `MAX 192px`（`max-h-48`，约 8.5 行，整框 `284px`）后锁高并在内部纵向滚动（`overscroll-contain` + 上沿 `22px` 渐隐遮罩 + `3px` 细滚动条）；引用对话流内容时不内联展开正文，收敛为 `28px` 全圆角胶囊（如 `2 条引用`），hover 胶囊上方弹出带立体阴影的预览面板（支持定位原消息、单条移除与清空全部）；附件预览条统一 `68px` 高度（`rx: 10px`）：超长粘贴（≥ `5,000` 字 / `> 1,000` 行）渲染为 ChatGPT 风格 `178×68` 文本预览卡片（真实前 3 行渐隐 + `PASTED` 徽标 + 字数 + 展开按钮），图片渲染为 `68×68` 缩略图，视频渲染为 `98×68` 首帧缩略图（居中毛玻璃播放钮 + 左下时长角标），仅非媒体文件走同高结构化文件卡。

## 已沉淀的 UI 规范与实现对照

### 1. 窗口与壳层尺寸

- **顶栏（`AppTopBar` / `TabBar`）**：高度 `40px`，保留多标签页、macOS 红绿灯（`x: 14, y: 13`）、侧栏折叠（`⌘B`）、前进/后退历史（`⌘[` / `⌘]`）、新建标签 `+` 与静默守护进程状态；激活标签采用类 Multica 底部反圆角（`r=9`）一体化连接样式，与下方工作台画布共用 `canvas` 表面及连续 `1px` `borderShell` 轮廓线，零色阶断层。
- **左侧图标栏（`IconRail`）**：宽度 `48px`，保留全局「搜索（`⌘K`）」，激活态左侧 `2px` 竖条指示器；左下角仅保留「设置」。
- **工作台画布**：外边距 `6px`，圆角 `10px`（`--baton-radius-sheet`）；主撰写框圆角 `14px`（`--baton-radius-composer`），最大内容宽度 `720px`。

### 2. 对话流侧栏（`288px`，Devin 头部 + T3 卡片与状态分组）

- **头部（`ConversationSidebarHeader`）**：
  - 顶行 `40px`：左「对话」（`14px`），右仅保留 `…` 菜单按钮（移除独立搜索输入框图标）。
  - `…` 菜单按 Devin 结构分为「显示（排序：最近更新 / 创建时间 / 按标题；筛选：全部 / 未读 / Claude Code / Codex；分组：按状态 / 不分组）」与「操作（添加项目文件夹 / 导入本地对话 / 恢复项目）」。
  - 满宽柔底「+ 新对话」按钮高度 `28px`，右侧无框等宽 `⌘ N`。
- **三行工程卡片（`ConversationCardItem`）**：
  - 第 1 行：`18×18` 项目图标 + 项目名（`11px`）；右侧显示状态徽章（`✓ 已完成` / `⟳ 进行中 <耗时>` / `● 待确认`）或等宽相对时间（`11px`）与置顶图标，悬停无位移切换为快捷操作。
  - 第 2 行：会话标题（`12px font-medium`），双击原位重命名，`⌘+Click`/中键在新标签打开。
  - 第 3 行：精简等宽工作目录（`11px`）+ `16px` 官方 Claude Code / OpenAI Codex 矢量图标。
- **状态分组（`ConversationArchivedSection`）**：
  - 主列表直接展示活跃/已完成三行工程卡片（`68px`）；底部原位折叠「进行中」与「已归档（`Archived`）」。
  - **已归档紧凑单行列表**：展开后每项压缩为单行 `28px`（`30px` 行距），仅展示 `16×16` 项目图标 + 单行截断标题（`12px`）+ 右对齐等宽相对时间（`11px`），隐藏工作目录与 Provider 图标；默认置灰（灰度项目徽标 + 次要灰文字），仅在 Hover / 选中时出现柔底胶囊并还原项目确定性彩色徽标与主色标题；无项目条目使用虚线方框图标；长列表底部以 `⌄ Show 25 more` 分页展开。

### 3. 项目图标三层降级（`ProjectIcon` + Daemon 本地探测）

1. **无项目（`isDefault`）**：`18×18` 虚线圆角空项目框。
2. **仓库自带图标**：Daemon 只读探测项目目录下常见图标路径（`icon.{svg,png}`、`favicon.{svg,png}`、`public/{favicon,icon}.{svg,png}`、`assets/icon.{svg,png}`、`app/icon.{svg,png}`、`src/app/icon.{svg,png}` 及 `apps/*/{public,src/app,resources}/...`，限 `64KB`、防符号链接越界与 SVG `<script>`），以 `icon_data_url` 透传并在加载失败时自动回退。
3. **确定性色板字母徽标**：按规范化仓库根路径（自动剥离 `.claude/worktrees/*` 与 `.worktrees/*` 后缀，保证同仓库不同 worktree 颜色一致）做 FNV-1a 哈希，映射到 8 组亮/暗自适应低饱和语义色 token（`--baton-project-badge-0..7`）。
