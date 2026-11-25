# BatonAI 桌面端 UI 架构与设计规范升级方案（Devin 体系化风格）

面向 BatonAI Electron 桌面端与 `@batonai/ui` 共享组件库的整体架构与视觉设计升级方案。本方案不机械照搬单张截图，而是提炼 **Devin（Devin 2.0 / 2.2 Web、Devin Desktop Agent Window、Devin Review、Customize）** 贯穿全产品的底层设计语言，并与 BatonAI 自身的业务模块和 [design.md](../design.md) 术语体系深度融合。

---

## 1. 已确认的产品与结构决策

1. **移除顶部标签栏（`TabBar`）**：顶栏收敛为 `38px` 一体式窗口拖拽控制条，仅承载 macOS 窗口红绿灯、二级对话栏折叠开关（`⌘B`）、项目范围切换下拉、单栈历史「后退 / 前进」（`⌘[` / `⌘]`）以及异常时才浮现的本地服务连接提示（正常已连接时不展示多余技术字样）。
2. **左侧图标栏严格对齐 BatonAI 业务模块**：不使用外部产品的通用占位图标，左侧固定窄图标栏（`IconRail`，`44px`）完整映射 BatonAI 真实业务入口：
   - **主入口区（上）**：`对话`、`搜索（⌘K）`、`收件箱`、`任务`、`智能体`、`技能`、`项目`。
   - **常驻区（左下角）**：**仅保留「设置」唯一入口**，移除「账号」头像与多余状态图标。
3. **彻底移除引导与推荐噪音卡片**：
   - 二级对话列表底部**不挂载**「快速开始」检查清单卡片。
   - 新对话撰写框下方**不挂载**任何智能体/技能营销推荐横幅，保持纯粹的高信噪比输入焦点。
4. **遵循体系化的 Devin 设计规范**：从表面层级、零阴影蚀刻线、双尺度圆角、字体与等宽遥测排版、执行态工作区联动五个维度建立设计准则，覆盖新对话、运行中对话、变更审查、任务看板与智能体/技能配置全场景。

---

## 2. Devin 设计语言拆解与 BatonAI 转化准则

综合 Devin Desktop（Agent Window / Command Center）、Devin Review 与 Devin 设计系统规范，其「克制而硬核的 AI 工程感」并非来自某一种装饰色或大圆角卡片，而是由以下五条系统性铁律构成：

### 2.1 零阴影静态表面与极细蚀刻线（Zero-Shadow Surfaces & Hairline Discipline）

- **静态容器禁加阴影**：卡片、列表、分栏、表单乃至居中对话撰写框均**不添加 `box-shadow`**（与 BatonAI 现有 `design.md`「圆角与阴影」规则完全一致）。阴影严格保留给真正脱离画布的瞬态浮层（下拉菜单、`Popover`、`⌘K` 命令面板、弹窗）以及分段控件的当前滑块。
- **两级表面明度差 + `1px` 半透明细线**：外框（顶栏 + 左窄栏）作为退后的底层（Recessed Chrome），内嵌一整张抬升的工作台主画布（Elevated Workspace Sheet）。内部区块依靠表面明度微差与 `1px` 低对比蚀刻线（亮色 `rgb(15 23 32 / 8%)`、暗色 `rgb(255 255 255 / 7%)`）划分边界，杜绝粗黑网格线与「卡片套卡片」。
- **无彩克制基底 + 单点机器状态色**：95% 界面面积保持冷静的中性微冷灰白（亮色）与深石墨曜石黑（暗色，不把整屏染成高饱和蓝绿背景）。彩色只用于真实语义信号：电光蓝/青色表示焦点与运行中脉冲、琥珀橙表示「等待你处理」、朱红表示失败或严重缺陷、翠绿表示已完成与代码新增。主操作按钮坚持高对比深墨/亮白中性色。

### 2.2 双尺度圆角与高密度工程排版（Dual-Scale Radius & Information Density）

- **外柔内锐的圆角分级**：
  - **外层容器与对话入口**：内嵌工作台卡片使用 `10px` 圆角；居中对话撰写区使用 `16px–20px` 圆角；分段切换器与发送按钮使用胶囊全圆角，传递可亲近的对话入口感。
  - **内部工程原语**：一旦进入列表、看板卡片、执行步骤、审批卡、代码块、Diff 文件块、快捷键徽标，圆角立即收紧至 **`4px–6px`**（表格行与分栏为 `0px`），保持 IDE 级的精密紧凑度。
- **紧凑行高纪律**：对象列表行与表头统一 `36px`，常规控件高度 `28px / 32px`，页头收紧至 `40px–44px`。

### 2.3 `Inter` 中等字重 + 等宽遥测微标签（UI Sans + Monospace Telemetry）

- **界面字体（`Inter` + 系统中文）**：正文与列表坚持 `400` 常规字重，页面与区块标题使用 `500` 中等字重配 `-0.015em` 微收字距（避免 `700` 粗体带来的笨重感）。所有时间、耗时、计数、行数变更统一开启 `font-variant-numeric: tabular-nums` 等宽数字对齐。
- **等宽字体（`SF Mono` / `Geist Mono`）专属语义**：凡属工程环境与机器遥测的信息——工作目录名、Git 分支/Worktree、Diff 增删统计（`+38 -12`）、运行耗时（`1m 24s`）、快捷键提示（`⌘K`、`⌘L`）、Shell 命令单行预览与源码路径——统一使用 `11px–12.5px` 等宽字体，在视觉上清晰区分「自然语言意图」与「工程上下文」。

### 2.4 过程透明与静默内联干预（Transparent Progress & Quiet Inline Controls）

- **折叠式步骤轨迹（Progress Group）**：连续的文件读取、搜索、Shell 命令与编辑收敛在同一执行组内，组首显示状态图标、单行摘要与耗时，展开后以左侧 `1px` 竖向轨迹线串联各条命令，成功回合默认折叠中间过程、突出最终结论。
- **静默权限与命令审批卡（Quiet Approval Card）**：当智能体进入「等待你处理」（子任务内显示「等你确认」）时，审批卡片以内联细边容器原位呈现，支持直接查看或修改待执行命令，按钮右侧显式标注快捷键（如 `Enter` 允许、`Esc` 拒绝），编辑与确认过程不触发上下文跳动。
- **运行中插队与可编辑队列（Steer & Editable Queue）**：撰写框在智能体运行期间保持可输入——既可直接插队纠正方向，也可排队发送下一条指令；已入队尚未执行的指令在输入框上方以紧凑队列条展示，支持发送前随时原位编辑或撤回；提交被拒时自动将原文退回撰写框并展示原因。
- **`⌘L` 摘录引用与 `@` 结构化上下文**：在对话回复、工具输出或 Diff 代码行中选中文本，可通过浮动操作或 `⌘L` 一键带行号摘录至撰写框；输入框内通过 `@` 统一唤起文件、目录、`SKILL.md` 技能与 MCP 服务引用。

### 2.5 主从分栏与统一工作区抽屉（Session Workspace & Master-Detail）

- **运行态并排工作区（Workspace Pane）**：Devin 的核心体验在于「对话流」与「工程产物」同屏联动。对话详情右侧可按需展开可调宽工作区面板，承载 **文件变更 Diff（Changes，支持按文件折叠与已读标记）**、**工作目录文件树（Files）**、**旁路只读提问（Side Chat）** 与 **子智能体运行详情**。点击左侧任一执行步骤可直接定位右侧对应文件变更或终端输出。
- **配置与任务视图（Command Center / Customize 模式）**：进入「任务」「智能体」「技能」「项目」等模块时，二级对话栏自动收起，释放 100% 工作台宽度。「任务」支持紧凑表格与按运行状态分列的看板视图（对应 Agent Command Center）；「智能体」与「技能」采用单行过滤页头 + `36px` 表格或主从详情布局（对应 Devin Customize），不嵌套多余卡片。

---

## 3. 视觉与 Token 规范升级（`packages/ui/src/tokens.css`）

摒弃偏色过重的蓝绿底色，确立**微冷灰白亮色（ Crisp Slate Light）**与**中性深石墨暗色（Obsidian Graphite Dark）**双主题，确保长时编码与阅读不疲劳：

### 3.1 颜色语义表

| 语义角色          | CSS 变量                                           | 亮色（Light）         | 暗色（Dark）          | 设计说明                                            |
| ----------------- | -------------------------------------------------- | --------------------- | --------------------- | --------------------------------------------------- |
| 一体式外框底色    | `--baton-surface-shell`                            | `#eff2f5`             | `#0c0d10`             | 顶栏拖拽区 + 左侧 `44px` 图标栏，无内部分割线       |
| 外框图标悬停底色  | `--baton-surface-shell-hover`                      | `#e3e8ed`             | `#171a20`             | 顶栏与左栏未选中图标悬停态                          |
| 左栏激活块底色    | `--baton-rail-active-fill`                         | `#dde3e9`             | `#1f242d`             | 左栏激活入口圆角块（`8px` 圆角）                    |
| 左栏激活前景色    | `--baton-rail-active-text`                         | `#111418`             | `#f2f4f8`             | 左栏激活入口高对比图标色                            |
| 工作台卡片底色    | `--baton-surface-panel`                            | `#ffffff`             | `#131519`             | 内嵌圆角工作台主画布与同平面二级对话栏              |
| 撰写区底色        | `--baton-surface-composer`                         | `#ffffff`             | `#16191e`             | 静态 `1px` 细边，**无阴影**                         |
| 浮层底色          | `--baton-surface-elevated`                         | `#ffffff`             | `#1b1f26`             | 菜单、`Popover`、`CommandDialog`（配细边 + 短投影） |
| 柔和填充色        | `--baton-secondary-fill`                           | `#f2f4f7`             | `#1c2027`             | `+ 新对话` 按钮、分段轨道、行内代码与次级胶囊       |
| 代码与遥测底色    | `--baton-surface-code`                             | `#f7f9fb`             | `#0f1115`             | 展开的命令输出、Diff 块背景、审批卡命令预览区       |
| 正文主色          | `--baton-text-default`                             | `#14171c`             | `#eceff4`             | 主要阅读文字与标题                                  |
| 次要说明色        | `--baton-text-muted`                               | `#5f6773`             | `#949ca8`             | 元数据、未选中导航、辅助说明                        |
| 工作台外框细边    | `--baton-border-shell`                             | `#dcdfe4`             | `#22262e`             | 内嵌圆角工作台卡片外轮廓                            |
| 常规细边 / 分割线 | `--baton-border-subtle` / `--baton-border-divider` | `#e3e6eb` / `#edf0f3` | `#262b34` / `#1d2129` | 撰写框描边、分栏竖线、列表行极细分隔线              |
| 强调与焦点色      | `--baton-accent-fill` / `--baton-link`             | `#2563eb`             | `#60a5fa`             | 键盘焦点环、链接、运行中指示与勾选                  |

### 3.2 布局尺度常量

- `--baton-titlebar-height: 38px`（macOS `trafficLightPosition: { x: 14, y: 12 }` 垂直居中）。
- `--baton-rail-width: 44px`（全断点恒定纯图标栏，彻底移除 `≥900px` 展开为 `224px` 文字侧栏的逻辑）。
- `--baton-shell-gutter: 6px`（内嵌工作台卡片右侧与底部的窗口呼吸留白）。
- `--baton-radius-sheet: 10px`（内嵌工作台卡片圆角）；`--baton-radius-composer: 18px`（对话撰写区圆角，无阴影）。
- `--baton-page-header-height: 44px`（由 `48px` 收紧，提升工作区有效视口占比）。

---

## 4. BatonAI 骨架与业务导航映射

```mermaid
flowchart TB
  subgraph Shell["AppShell 一体式外框 (--baton-surface-shell, 无内部分割线)"]
    TopBar["TopChrome (38px 拖拽条): 红绿灯 · 对话栏开关(⌘B) · 项目范围下拉 · 后退/前进(⌘[/⌘]) · 异常时本地服务重连胶囊"]
    subgraph Body["主体行"]
      Rail["IconRail (44px 固定纯图标栏)\n上: 对话 / 搜索(⌘K) / 收件箱 / 任务 / 智能体 / 技能 / 项目\n下: 设置 (唯一常驻入口)"]
      subgraph Sheet["内嵌圆角工作台卡片 (rounded-[10px] border bg-panel, 右/下留白 6px)"]
        ConvSidebar["二级对话栏 (240px, 仅『对话』路由显示, 支持拖拽调宽与 ⌘B 收起)\n轻页头(对话 + ⋯ + 归档) → 满宽『+ 新对话』 → 按项目/最近分组对话流"]
        Stage["主画布 (flex-1)\n① 新对话居中输入台(无底部横幅)  ② 对话详情 + 右侧工作区面板(Diff/文件/旁路对话)  ③ 满宽业务模块页"]
      end
    end
  end
```

### 4.1 左侧业务图标栏（`IconRail`）完整清单

严格复用 `@batonai/ui/icons` 线性图标，遵循 `design.md` 产品术语，悬停右侧弹出带快捷键的 `Tooltip`：

| 区域     | 顺序 | 名称（Tooltip）  | 路由 / 动作          | 图标（`@batonai/ui/icons`） | 角标与状态规则                                                                    |
| -------- | ---- | ---------------- | -------------------- | --------------------------- | --------------------------------------------------------------------------------- |
| 主入口区 | 1    | **对话**         | `/conversations`     | `MessageSquare`             | 默认主入口；存在「等待你处理」的对话时右上角显示警告色圆点                        |
| 主入口区 | 2    | **搜索**（`⌘K`） | 打开 `CommandDialog` | `Search`                    | 全局检索对话内容、任务、智能体、技能与功能入口                                    |
| 主入口区 | 3    | **收件箱**       | `/inbox`             | `Inbox`                     | 存在未读通知/待处理请求时右上角显示未读计数                                       |
| 主入口区 | 4    | **任务**         | `/tasks`             | `SquareCheck`               | 任务列表与看板；存在「等待你处理」的任务时显示警告色圆点                          |
| 主入口区 | 5    | **智能体**       | `/agents`            | `Bot`                       | 自定义智能体（Provider、指令、MCP、记忆）管理                                     |
| 主入口区 | 6    | **技能**         | `/skills`            | `BookOpen`                  | `SKILL.md` 技能库浏览与编辑                                                       |
| 主入口区 | 7    | **项目**         | `/projects`          | `Folder`                    | 本地工作目录与项目配置管理                                                        |
| 底部常驻 | 1    | **设置**         | `/settings`          | `Settings`                  | **左下角唯一入口**（外观主题、快捷键、本地服务状态与诊断）；移除原 `account` 入口 |

### 4.2 顶栏控制区（`TopChrome`，无标签栏）

- **左区对齐锚点**：当二级对话栏展开时，顶栏左区宽度与「左栏 `44px` + 对话栏当前宽度」联动对齐：左侧依次排布系统窗口按钮、`PanelLeftClose / PanelLeftOpen` 对话栏折叠开关（`⌘B`，仅在对话路由下可切换，其它模块自动收起）、项目范围切换下拉（`全部项目` / 指定工作目录）；右侧紧贴下方分栏竖线放置 `ArrowLeft` / `ArrowRight` 历史后退与前进按钮（`⌘[` / `⌘]`）。当二级对话栏收起时，后退/前进自然收拢至项目范围下拉右侧。
- **右区按需状态提示**：严格遵守 `design.md`「本地服务连接」规范——**「已连接」时不显示任何 `daemon` 或状态文案**，保持顶栏极致干净；仅在「正在重新连接…」或「连接失败」时在顶栏右侧显示紧凑状态胶囊，点击直达设置页本地服务诊断面板。

### 4.3 二级对话栏（`ConversationList`）

- 与右侧主画布共处同一张圆角工作台卡片内，共享 `--baton-surface-panel` 底色，仅以右侧 `1px` `--baton-border-divider` 极细竖线分隔。
- **顶部轻页头**：去掉原 `48px` 通栏底边 `PageHeader`，采用无底边紧凑单行（左侧 `13px` 中等字重「对话」，右侧 `⋯` 更多菜单与归档筛选图标）。
- **新建动作**：页头正下方放置满宽柔和填充按钮 `+ 新对话`（`h-8 rounded-md bg-secondary`，右侧弱化展示 `⌘N` 提示）。
- **分组对话流**：支持按「等待你处理 / 最近 / 项目工作目录」分组（项目组头悬停提供 `+` 直接在该目录发起新对话）；每行展示运行状态图标、对话标题与等宽相对时间；右键菜单与行尾 `⋯` 对齐（重命名、归档、开启旁路/子对话、删除），移除「在新标签页打开」。**底部不挂载任何「快速开始」卡片**。

### 4.4 主画布四类核心场景

1. **新对话居中输入台（`NewConversationPanel` + `ConversationWelcome`）**：
   - 移除顶部 `48px PageHeader` 与冗余的返回列表按钮。
   - 在纯净白卡视觉黄金中心（`max-w-[680px]`）垂直排布两层核心元素，**下方不放置任何营销或智能体推荐横幅**：
     - **身份与切换行**：左侧展示当前选中的智能体图标与名称（默认显示 BatonAI 标识，选择自定义智能体后切换为该智能体身份）；右侧为紧凑分段胶囊 `Claude Code | Codex`（或智能体快速选择器）。
     - **无阴影精密撰写框（`MessageComposer`）**：`18px` 圆角 + `1px` `--baton-border-subtle` 静态细边；底栏左侧集成 `+`（附件）、`@`（引用文件/技能/MCP）、等宽字体目录胶囊、模型与推理强度选择；右侧为权限档位与分体胶囊发送按钮（主区发送，副区展开排队发送）。
2. **对话详情与右侧工作区（`ConversationDetail` + `WorkspacePane`）**：
   - 顶部收敛为 `40px` 极简详情条：左侧仅在 `<768px` 单栏窄视图下显示返回按钮，常规展示对话标题、运行状态标记与等宽分支/目录路径；右侧提供工作区面板切换开关（`变更 Diff`、`文件`、`旁路对话`）与 `⋯` 菜单。
   - 消息流内采用 Devin 风格单竖线折叠工具组、静默内联审批卡与可编辑排队消息条；选中任意代码或回复支持 `⌘L` 引用至输入框。
3. **任务与运行总览（`TasksPage` — Command Center 模式）**：
   - 二级对话栏自动收起，支持在页头「显示」`Popover` 中切换 `36px` 紧凑表格或按状态分列的看板（`排队中` / `运行中` / `等待你处理` / `已完成`），卡片使用 `6px` 锐利圆角、`1px` 细边与等宽耗时/目录微标签。
4. **智能体与技能管理（`AgentRoute` / `SkillRoute` — Customize 模式）**：
   - 满宽单层 `36px` 行列表（无阴影、无嵌套卡片），页头左侧标题与筛选，右侧纯图标显示设置与 `+` 创建入口；点击条目进入干净的主从详情页编辑指令、`SKILL.md`、MCP 与记忆。

---

## 5. 无顶栏标签下的导航服务收敛方案

移除顶部 `TabBar` 后，`IUiConfigurationService` 采用**单工作台历史栈模式**平滑演进，不破坏现有依赖注入与页面生命周期契约：

1. **`UiConfigurationService`**：运行时仅维护单一主路由历史栈（单 `TabRouter` 实例）；`openPage` / `openPath` 统一在当前历史栈 `navigate`；完整保留 `goBack()` / `goForward()`、`confirmLeave` 未保存离开拦截以及页面级 `retain` `IDisposable` 自动释放。
2. **快捷键更新（`use-tab-shortcuts.ts`）**：移除多标签专属快捷键（`⌘T`、`⌘W`、`⌘1–9`、`⌃Tab`），保留 `⌘[` / `⌘]` 历史后退前进、`⌘K` 全局命令面板，新增 `⌘B` 切换二级对话栏折叠、`⌘N` 发起新对话草稿。

---

## 6. 分阶段实施清单

### 阶段一：共享设计 Token 与 `AppShell` 外框重构（`packages/ui`）

- 更新 `packages/ui/src/tokens.css` 与 `packages/ui/src/styles.css`：落地上表定义的微冷灰白亮色与深石墨暗色变量、双尺度圆角、`38px` 顶栏与 `44px` 固定窄图标栏尺寸。
- 重构 `packages/ui/src/components/app-shell/app-shell.tsx`、`icon-rail.tsx`、`icon-rail-item.tsx`：移除 `900px` 文字侧栏展开逻辑与左上角品牌格，改为一体式无分割线外框 + 右下 `6px` 留白的内嵌圆角工作台卡片；将 `tabBar` 插槽替换为无标签顶栏控制插槽。
- 更新 `packages/ui/src/components/agent-conversation/conversation-welcome.tsx` 与撰写区样式：实现无阴影细边撰写框、身份与分段切换行，确保无底部推荐横幅。

### 阶段二：对话模块去噪与侧栏联动（`packages/features/agent-conversation`）

- 更新 `conversation-page.tsx` 与 `conversation-view-state.ts`：接入受控的二级对话栏折叠状态（`⌘B` 联动与持久化）。
- 重构 `list/conversation-list.tsx`：改为无底边轻页头 + 满宽 `+ 新对话` 按钮 + 分组对话流，无底部「快速开始」卡片，移除「在新标签页打开」。
- 重构 `detail/new-conversation-panel.tsx` 与 `detail/conversation-detail-header.tsx`：新对话页移除顶部 `PageHeader` 与返回箭头；详情页头收紧至 `40px–44px` 并在宽屏分栏下隐藏返回箭头。

### 阶段三：桌面端业务导航对齐与单栈路由收敛（`apps/desktop`）

- 修改 `apps/desktop/src/renderer/ui-configuration/registrations/planned-pages.ts`：移除 `account` 页面注册，保留 `inbox`、`tasks`、`projects`，确保左下角 `footer` 仅剩 `settings`（连同 `conversations`、`search`、`agents`、`skills` 构成完整业务导航）。
- 收敛 `ui-configuration-service.ts`（含单测）、`app.tsx` 与 `use-tab-shortcuts.ts`：移除 `<TabBar>`，接入顶栏侧栏开关、项目范围下拉、历史后退/前进与按需显示的本地服务异常提示。
- 校准 `apps/desktop/src/main/services/window/impl/window-service.ts`：默认窗口提升至 `1280×820`（保持最小 `960×640`），对齐 macOS 红绿灯坐标。

### 阶段四：设计规范同步与真实浏览器验收

- 同步更新根目录 `design.md`（「整体观感」「页面结构」「图标栏与历史导航」「键盘操作」「颜色与表面」章节）。
- 更新 `packages/ui/stories/desktop-layout.stories.tsx` 及相关测试，执行 `pnpm check`、`pnpm typecheck`、`pnpm test`，并按 `.agents/skills/verify-ui/SKILL.md` 在真实 Chromium 中完成亮/暗双主题、多断点与键盘焦点验收。
