# BatonAI Desktop UI 1:1 矢量布局稿

本目录沉淀桌面端当前落地的 1:1 纯矢量设计稿（无截图、无位图），供 Affinity 直接打开编辑并反哺代码实现。

## 文件说明

### Mac 14" 标尺收口版（最新 · `1440×900` 主窗口 · `14 / 13 / 12 / 11px` 字阶 · `16 / 14px` 图标）

> 历史 `1280×820` 全景版（`v25` / `v2` / `v5` / `v5` / `v1`）全部完整留档不覆盖。新版本统一以 MacBook Pro 14" 真实工作窗口（`1440×900`，兼顾 27" `2560×1440` 下恒定字号 + 阅读列限宽 + 右栏并排展开）为基准，彻底消除 `<11px` 界面文字与 `<12px` 图标：
> - 主导航 / 正文 / 输入框：`14px`（对话回复正文 `14.5px / 23.5px`）
> - 卡片标题 / 对话列表标题 / 嵌套树 / 代码与思考正文 / 标签页：`13–13.5px`
> - 分组标题 / 辅助元信息 / 时间戳 / 计数：`12px`
> - 编号 / 徽章 / 角标下限：`11–11.5px`（仅 `18–20px` 项目双字母缩写徽标允许 `10px` 粗体）
> - 图标：左侧 IconRail 统一收口为 **6 项主入口**（`Chat / Search / Inbox / Tasks(SquareKanban) / Agents(Bot) / Skills(BookOpen)`，`20px`）+ 底部 `18px Settings`（移除独立 `Folder` Projects 入口）；左右侧栏折叠统一为无箭头 `PanelLeft` / `PanelRight`；主导航与按钮 `16px`，行内状态与元数据 `14px`，小箭头与关闭 `×` 下限 `12px`。
> - 壳层与侧栏统一规则：顶栏激活标签统一为合并反圆角（`topRadius: 8, flareRadius: 9`）；对话列表侧栏统一 `canvas` 底色、无横向 `44px` 分隔线贯通，底栏默认停靠收起 `Archived · 136 ^`（`40px` + 顶部细线）并在展开时向上动画推开。
> - 对话流与输入框统一规则：任务看板（Peek 与详情页）以 `@智能体` 评论驱动协作，**智能体回复内容** 100% 复用主对话的无框 Agent Conversation 流渲染（不在任务内平铺独立聊天对话页）；**新建对话欢迎页**将品牌标、欢迎语与双层输入框组成一个整体在主画布内垂直居中展示（`max-w-[760px]`，短视口可滚动不裁顶）；发送首条消息后的活跃对话与任务评论区统一收敛为**底部停靠的单层卡片输入框**（仅新建草稿发送前保留双层顶部工作目录/分支条）；**排队消息对齐 T3 Code 交互**，不再以灰托盘附着在输入框上方，而是以右对齐虚线用户气泡直接落在**对话流最底部**，气泡下方保持最简 `↑ Send now`、`✎`（编辑）、`×`（移除）与 `⋯`（更多菜单收纳「上移」「下移」与「直接发送到 Side」，同时支持拖拽气泡左侧把手调整顺序），点击重新编辑时**保留原有节点并施加微高亮强调色虚线边框**（底部显示 `Editing in the composer · Cancel`），再次发送时**原地更新该节点**而非移到队尾；全稿所有聚焦态零 `outline`、零蓝色外框。
> - 动效与质量验收：全站 6 份稿已完成 `M01–M28` 28 模块 Chromium 2× 亮/暗双色终审（P0 / P1 全清零）；`Overlay` 动效定稿为 `120ms / cubic-bezier(0.16, 1, 0.3, 1)`（代码落地时同步更新 `packages/ui/src/tokens.css`）。

- `batonai-desktop-all-in-one-v26-2944x9704.svg`：**桌面端全景 1:1 纯矢量稿（v26 · 最新）**（左右并排 Light / Dark，单窗 `1440×900`；由 `generate-affinity-v26-svg.mjs` 及 `*-v26*.mjs` 生成；覆盖欢迎态对话页、Composer 8 态、对话流元素、三栏工作台对齐（`48 + 276 + 730 + 380 + 6 = 1440`）与共享浮层、应用图标、活跃对话工作台（`740px` 阅读列 + `280px` 右侧资源栏）与归档紧凑单行列表（`32px` 行高）、`12 / 14 / 16 / 20px` 自研图标阶梯规范、Fork / 会话内改模型 / 多 Provider 切换全场景）。
- `batonai-task-board-v3-2944x5320.svg`：**任务看板统一侧栏、Multica 单行顶栏、Peek / 全页详情与双模新建弹窗 1:1 纯矢量稿（v3 · 最新）**（左右并排 Light / Dark，单窗 `1440×900`；由 `generate-task-board-v3-svg.mjs` 及 `task-board-v3-{shared,board,detail}.mjs` 生成；1:1 对齐 Multica `origin/main` 单行 `44px IssueViewHeader`（左 `View ⌄` + `ListFilter`，右紧凑运行中智能体胶囊 + `Columns3` Display + `SquarePen` 新建 + 项目页 `|` `PanelRight`，彻底移除双行筛选/常驻搜索栏），列头仅留 `…` + `+`；右侧 `520px` 浮层 Peek 悬于顶栏下方并带源卡片 `ring-2` 高亮、`24px` 属性胶囊与 `CommentTriggerChips`；全页 `/tasks/:id` 详情保持**纯粹左右结构**（`headerPlacement="content"`：左 `810px` 含自有 `44px` 页头与 `IssueAgentHeaderChip`、正文反应条、子任务 `16×16` 优先级⇄复选框零抖动悬停切换、自动折叠 `› 4 activities`、`@智能体` 评论悬停条 + 复用无框 Agent 对话流回复 + 带 `CommentTriggerChips` 的单层评论框 + 右沿 `ThreadMinimap` 刻度轨 | 右 `320px` 无横线分节的满高属性 / `+ Add property` / Git Worktree / PR 检查状态 / Execution log 柱状图侧栏）；Row 05 对齐 Multica 双模新建任务弹窗（`672px` 手动 ↔ `576px` 智能体原地 `220ms` 变形、`CreateRunHint`、`DraftDot`、`Create another`，无内联新建），并补齐 27" 宽屏停靠规范）。
- `batonai-conversation-stream-spec-v6-2944x5256.svg`：**对话流与 Assistant 渲染全场景 1:1 纯矢量稿（v6 · 最新）**（左右并排 Light / Dark，单侧 `1440px`，双列 `690px` 卡片；由 `generate-conversation-stream-spec-v6-svg.mjs` 及 `conversation-stream-v6-*.mjs` 生成；回复正文 `14.5px / 23.5px`、用户消息 `14px`、思考与代码块/工具行 `13px`、元信息与 Diff 统计 `12px`、微标下限 `11px`，完整覆盖整窗实景与 14 张全场景卡片）。
- `batonai-composer-spec-v6-2944x2040.svg`：**输入框专项 1:1 纯矢量稿（v6 · 最新）**（左右并排 Light / Dark，单侧 `1440px`，`podW = 648px`；由 `generate-composer-spec-v6-svg.mjs` 生成；`14px / 22.5px` 编辑器，底边锚定向上拉高阶梯 `52 → 98 → 176 → MAX 204px`（整框 `156 / 202 / 280 / 308px`），`38px` 上下文栏、`46px` 工具栏（`16px` `+`/`@` 图标）、`74px` 粘贴/图片/视频/文件卡片、`32px` 引用胶囊 + `464px` 悬停浮层与工程规格表）。
- `batonai-project-picker-v2-2992x1956.svg`：**新建对话项目选择器 1:1 纯矢量稿（v2 · 最新）**（左右并排 Light / Dark，单窗 `1440×900`；由 `generate-project-picker-v2-svg.mjs` 生成并切换至自研 `baton-icons-svg.mjs`；`600px` CommandDialog、`52px` 搜索栏（`15px` 文字 + `18px` 图标）、`46px` 项目行（`22×22` 图标 + `14px` 标题 + `12px` 路径 + `16px` 置顶/勾选图标）、钻入态与搜索过滤/空态回退及规格卡）。
- `batonai-interaction-motion-v1-2944x2590.svg`：**全页面交互与过渡动效专项 1:1 纯矢量稿（v1 · 新增）**（左右并排 Light / Dark，单侧 `1440px`；由 `generate-interaction-motion-v1-svg.mjs` 及 `interaction-motion-v1-sections.mjs` 生成；定义 4 档克制动效 Token 阶梯（`micro 100ms` / `overlay 120ms` / `panel 220ms cubic-bezier(0.22,1,0.36,1)` / `ambient 1.4s`）与 `prefers-reduced-motion` 降级矩阵，覆盖左右栏 `PanelLeft`/`PanelRight` 满高收起、底部 `Archived` 抽屉向上动画展开、对话发送前后输入框双层→单层变形与向上增高、流底排队气泡原地编辑/排序与工具折叠、任务浮层 Peek 滑入/步进/看板拖拽与批量操作、`⌘K` 钻入推入动画及全站 6 大页面动效清单）。
- `batonai-agent-config-v2-2944x5320.svg`：**智能体详情与设置弹窗 1:1 纯矢量稿（v2 · 视觉精修版）**（左右并排 Light / Dark，单窗 `1440×900`；由 `generate-agent-config-v2-svg.mjs` 生成；基于 `multica-ai/multica` 源仓库 `ObjectPage` + `320px` 属性检查器 + `1024×765` 设置弹窗架构与 BatonAI Mac 14" 标尺深度精修：建立「画布 → 柔底分组卡 → 清晰控件」三阶表面色深、详情页对齐 Task v3 纯左右满高检查器（三段分层消除底部空白死区）+ `58px` 渐变微光头像徽章与元信息胶囊 + 柔底编辑质感指令块 + 实景 MCP/记忆预览卡、设置弹窗采用 `208px` 满高图标侧栏与 `736px` 纯单列工作区（无右侧新对话预览栏）、非对称资料抬头卡、零嵌套发丝分隔卡片，以及「`268px` 语义记忆导航（默认分类筛选 + 双行标题卡并标注子目录，顶栏支持一键切换目录树视图 + 置顶 `MEMORY.md` 索引 + 底栏回收站）+ `548px` 纯净 Markdown 文档/源码双模阅读编辑区」）。

### 历史版本归档（`1280×820` 基线，保留不覆盖）

- `batonai-desktop-all-in-one-v25-2624x8450.svg`：v25 全景 1:1 纯矢量稿（左右并排 Light / Dark；全稿图标已从废弃的 Phosphor 运行时切换为仓库自研 `@batonai/ui/icons` 体系——Lucide 2.0 描边 + 8 枚精选 Phosphor Bold 几何 + `OpenAIBlossom` 358² 紧裁 + `AntigravityLogo` + `3407f94` 图标尺寸与暗色层次微调，并在底部增量追加 **v25 自研图标体系规范板** 与 **v25 Fork 场景 / 会话内修改模型 / 多 Provider 切换与降级场景板**；完整保留整页欢迎态、输入框 8 态、对话流元素、三栏工作台、侧栏/对话菜单、`⌘ K` 命令面板、应用图标与 v24 活跃对话工作台及「已归档」紧凑单行列表规范）。
- `batonai-composer-spec-v5-2624x1776.svg`：**输入框专项 1:1 纯矢量稿（v5 · 历史留档）**（左右并排 Light / Dark，同步切换为自研 `@batonai/ui/icons`、修复描边/关闭按钮尺寸与暗色表面 Token；涵盖 4 档字符长度阶梯向上拉高、触达最大高度 `192px` 锁高内部滚动、ChatGPT 风格粘贴文本预览卡片、图片 / 视频真实缩略图渲染、对话流引用胶囊收起态 + Hover 浮层面板、运行中追问排队与工程尺寸规格表）。
- `batonai-conversation-stream-spec-v5-2624x4604.svg`：**对话流与 Assistant 渲染全场景 1:1 纯矢量稿（v5 · 历史留档）**（左右并排 Light / Dark，由 `generate-conversation-stream-spec-v5-svg.mjs` 生成，使用本机 `Helvetica Neue` + `Menlo` 确保 Affinity 与浏览器渲染 1:1 一致；覆盖整窗对话流实景、Thinking 三态、Bash 五态、语义化工具/MCP/探索批处理/后台任务、内联 Diff 与边缘态、Markdown 表格/引用/三操作划词浮条、智能体生成图片/执行错误/回合底栏四态、静息无底无框子智能体五态与系统分隔、单行/多行/堆叠/离线审批、单选/多选/私密追问、用户富媒体/`@path`/`@session`/Steered/乐观发送三态、排队托盘与后台子任务停靠、页顶横幅/骨架屏/空态、T3 面包屑/溢出菜单/回合目录与流内来源分隔/历史分页窗口/只读子智能体底栏/旁支对话；`v1`–`v4` 历史稿完整保留归档）。
- `batonai-desktop-all-in-one-v24-2624x6514.svg` / `batonai-desktop-all-in-one-v23-2624x5298.svg` / `batonai-composer-spec-v4-2624x1776.svg` / `batonai-project-picker-v1-2672x1760.svg`：历史迭代归档稿（保留不覆盖）。
- `batonai-task-board-v2-2624x3920.svg`：**任务看板统一侧栏与 Peek/全页交互 1:1 纯矢量稿（v2 · 历史留档）**（左右并排 Light / Dark，由 `generate-task-board-v2-svg.mjs` 生成；移除左侧图标栏独立 Projects 入口，在 Tasks 内 1:1 复刻 `chovy-multica` 最新单侧栏 `WorkPanel`（`Views / Pinned / Projects` 树状折叠、Hover 无位移切换 `▸` 与 `+`、子节点 1px 连接线与活跃 Issue 保留高亮）；涵盖 01 全局看板+单侧栏、02 右侧 480px 浮层 Peek 预览与键鼠触发规范、03 `/tasks/:id` 全页详情双栏布局、04 从 WorkPanel 项目树进入的项目级看板与可折叠本地目录/Worktree 抽屉、以及 05 交互触发矩阵对照表）。
- `batonai-task-board-v1-2624x4460.svg`：**任务看板与项目分类 1:1 纯矢量稿（v1 · 历史留档）**（左右并排 Light / Dark，由 `generate-task-board-svg.mjs` 生成；早期双入口版，含独立 `/projects` 列表页）。
- `batonai-desktop-light-dark-1280x820.svg`：早期基础窗口稿（单窗口 `1280×820`）。
- `generate-affinity-v26-svg.mjs`、`generate-task-board-v3-svg.mjs`、`generate-composer-spec-v6-svg.mjs`、`generate-conversation-stream-spec-v6-svg.mjs`、`generate-project-picker-v2-svg.mjs` 与 `baton-icons-svg.mjs`：与仓库 `design.md`、`packages/ui/src/icons/` 及 Mac 14" 标尺同步的 1:1 矢量生成脚本。

重新生成并打开（最新 Mac 14" 标尺版）：

```bash
# 桌面端全景 v26
node docs/布局/generate-affinity-v26-svg.mjs
open -a Affinity docs/布局/batonai-desktop-all-in-one-v26-2944x9704.svg

# 任务看板交互稿 v3
node docs/布局/generate-task-board-v3-svg.mjs
open -a Affinity docs/布局/batonai-task-board-v3-2944x5320.svg

# 对话流与 Assistant 渲染全场景稿 v6
node docs/布局/generate-conversation-stream-spec-v6-svg.mjs
open -a Affinity docs/布局/batonai-conversation-stream-spec-v6-2944x5256.svg

# 输入框专项稿 v6
node docs/布局/generate-composer-spec-v6-svg.mjs
open -a Affinity docs/布局/batonai-composer-spec-v6-2944x2040.svg

# 新建对话项目选择器稿 v2
node docs/布局/generate-project-picker-v2-svg.mjs
open -a Affinity docs/布局/batonai-project-picker-v2-2992x1956.svg

# 全页面交互与过渡动效专项稿 v1
node docs/布局/generate-interaction-motion-v1-svg.mjs
open -a Affinity docs/布局/batonai-interaction-motion-v1-2944x2590.svg

# 智能体详情与设置弹窗稿 v2（视觉精修版）
node docs/布局/generate-agent-config-v2-svg.mjs
open -a Affinity docs/布局/batonai-agent-config-v2-2944x5320.svg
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
