# T3 Code 主页面移植实施方案

> 日期：2026-12-12
> 状态：方案已确认（2026-12-12）；尚未开始实施
> 基线：T3 Code `7289d32435`（本地 worktree `t3code-worktrees/ui-extract`），BatonAI `a10fa15d`（分支 `codex/t3-ui-port`）
> 取代：[T3 Code 桌面对话 UI 复刻实施方案](t3-chat-ui-replication-plan.md)。那份方案是在 BatonAI 现有结构里对照重写，本方案改为搬运源码后按 T3 的 UI 从头搭框架，M1–M8 的落位表不再适用。
> 执行：各阶段的操作步骤和任务卡在 [`t3-ui-port/`](t3-ui-port/README.md)。

把 T3 Code 的主页面搬进 BatonAI。先把源码原样挪进仓库，再按 BatonAI 的代码规范、照 T3 的 UI 从头搭一套新框架，替换现有的应用外框和会话 UI。daemon 不改。

## 1. 已定决策

| 编号 | 事项             | 决定                                                                                                 |
| ---- | ---------------- | ---------------------------------------------------------------------------------------------------- |
| D1   | 做法             | 先挪代码，再改写，两步分开                                                                           |
| D2   | 阶段一的终点     | 代码落进仓库即可，不要求能编译、能运行                                                               |
| D3   | 阶段二的方式     | 按 BatonAI 的代码规范、照 T3 的 UI 从头搭框架，不适配现有设计                                        |
| D4   | P0 范围          | 主页面：外框、侧栏、时间线、消息正文、工具活动、Composer、发送队列、模型选择、审批问答、会话详情面板 |
| D5   | 空壳             | 命令面板，右侧面板的 diff、终端、文件、浏览器预览                                                    |
| D6   | 不做             | GitHub / PR、设置页、智能体、任务看板、技能、收件箱、T3 的运行时自定义主题                           |
| D7   | 空壳触点         | 保留外观，点击走简化行为；终端 chip 不出现                                                           |
| D8   | 主题             | 全局换成 T3 的默认亮、暗两套                                                                         |
| D9   | 边线             | 用 T3 的实体 `border`，不换算成 ring-shadow                                                          |
| D10  | 暂存位置         | 仓库根 `vendor/t3code/`，并在 `biome.json` 中忽略                                                    |
| D11  | 底层包           | 涉及 UI 的纯逻辑带上，业务层不带                                                                     |
| D12  | Composer 编辑器  | 用 T3 的 Tiptap                                                                                      |
| D13  | 应用外框         | 换成 T3 的「侧栏 + 会话区 + 右侧面板」                                                               |
| D14  | BatonAI 独有页面 | 先不挂进新框架，设置页也不挂                                                                         |
| D15  | 逻辑层           | 按新 UI 重新设计接口                                                                                 |
| D16  | 新旧共存         | 不做开关。旧代码放进「保留但不使用」的模块                                                           |
| D17  | daemon           | 不改。缺数据的 UI 保留外观、行为简化，缺口列清单                                                     |

哪些规范继续约束，哪些让位给 T3：

| 继续遵守                                                 | 改用 T3 的                                  |
| -------------------------------------------------------- | ------------------------------------------- |
| 七层分层和依赖方向（[架构文档 §7.10](architecture.md)）  | 主题色值、字体、圆角刻度                    |
| service / manager / model 的写法与注册（§7.6）           | 实体 `border` 边线和焦点 ring               |
| 业务数据只走 data-service，不设 view-model 层（§7.1）    | 页面结构和各区域尺寸                        |
| MobX、`observer` + `useService`（§7.7、§7.12）           | 基础控件（base-ui）及其复合部件 API         |
| 一个文件一个组件，`.tsx` 不超过 200 行，kebab-case       | 会话编辑器（Tiptap）                        |
| 展示组件在 `packages/ui`，只收 props，带单测和 Storybook | 图标观感（Lucide，见 [§9 Q2](#9-确认记录)） |
| 语义 token，不写裸色值（UI-COLOR-01）                    |                                             |
| 文案用 `defineMessages`，zh-CN 与 en-US 两套             |                                             |
| 全局词汇表（§9.8）                                       |                                             |

## 2. 范围与规模

模块划分按 T3 `apps/web/src` 的目录和文件名规则得出，行数不含测试，为近似值。

| 模块                         | T3 代表文件                                                                                   | 文件数 | 行数      | P0         |
| ---------------------------- | --------------------------------------------------------------------------------------------- | ------ | --------- | ---------- |
| A1 会话页容器与外框          | `ChatView.tsx`（4816）、`AppSidebarLayout.tsx`、`RightPanelTabs.tsx`                          | 73     | 22 289    | 做实       |
| A2 侧栏                      | `Sidebar.tsx`（4175）、`sidebar/SidebarThreadRow.tsx`（2490）                                 | 45     | 17 711    | 做实       |
| A3 时间线、滚动、查找        | `MessagesTimeline.tsx`、`MessagesTimeline.logic.ts`（3278）、`useTimelineFollow.ts`           | 32     | 11 290    | 做实       |
| A4a 消息正文与 Markdown      | `ChatMarkdown.tsx`（2405）、`TimelineUserMessageRow.tsx`、`TimelineAssistantRows.tsx`         | 64     | 17 016    | 做实       |
| A4b 工具、推理、计划、子代理 | `TimelineWorkEntryRow.tsx`、`TimelineWorkGroupRows.tsx`、`V2LifecycleRow.tsx`                 | 31     | 7 946     | 做实       |
| A5 Composer                  | `ChatComposer.tsx`（5008）、`ComposerPromptEditorTiptap.tsx`、`composerDraftStore.ts`（5122） | 102    | 31 688    | 做实       |
| A6 发送、停止、队列          | `useComposerSend.ts`（2007）、`QueuedRunsControl.tsx`                                         | 13     | 5 211     | 做实       |
| A7 模型与运行模式选择        | `ModelPickerContent.tsx`、`TraitsPicker.tsx`、`ComposerModelEffort.tsx`                       | 31     | 7 159     | 做实       |
| A8 审批、问答、请求卡片      | `usePendingThreadRequests.ts`、`ComposerPendingUserInputPanel.tsx`                            | 18     | 4 445     | 做实       |
| A10 会话详情面板             | `ThreadDetailsPanel.tsx`、`ThreadDetails*.tsx`                                                | 21     | 4 756     | 做实       |
| C1 基础控件                  | `components/ui/*`                                                                             | 50     | 7 643     | 同步       |
| C3 通用 lib、hooks、图标     | `lib/*`、`hooks/*`、`session-logic.ts`                                                        | 211    | 31 664    | 随模块按需 |
| A9 命令面板                  | `CommandPalette.tsx`                                                                          | 15     | 6 641     | 空壳       |
| G6 / B1 / B2 / B3            | diff、文件、终端、预览                                                                        | —      | 约 63 000 | 空壳       |

- P0 的 Web 清单共 **691 个文件、约 16.9 万行**，另有同名测试 221 个、约 4.6 万行。
- 已从 A 组剔除：用量页（`components/usage/`）、T3 自更新相关的侧栏文件、`GitHubStarPrompt`。
- 16.9 万行是输入量。去掉数据绑定、i18n 包装和 T3 独有能力后，落地代码会明显更少。

## 3. 阶段一：挪

### 3.1 暂存目录

```text
vendor/t3code/
  README.md              基线提交、用途、只读声明、清单生成规则
  LICENSE                T3 Code 的 MIT 许可原文
  MANIFEST.tsv           路径、sha256、所属模块、类型、行数、状态
  apps/web/src/…         保持上游路径
  packages/shared/src/…
  packages/client-runtime/src/…
```

保持上游路径，是为了以后能直接和上游对 diff，也让清单里的每一行都能对回 T3 的文件。

### 3.2 清单规则

**Web 部分**

- A1–A8、A10 的全部文件，按 [§2](#2-范围与规模) 的剔除项过滤。
- 这些文件沿 import 追到的 C1、C3 文件。追踪只在 P0、C1、C3 之间进行，不跨进空壳模块和不做的模块。
- 以上文件的同名测试（`.test.ts`、`.test.tsx`、`.browser.test.tsx`）。测试是现成的行为说明，改写逻辑时用作对照。
- `index.css` 整份。
- `i18n/translations/en.json` 和 `zh.json`：英文源文案和 T3 自带的中文译文，写文案表时作初稿。
- 不带：数据绑定层（`state/`、`connection/`、`rpc/`、`environments/`）、空壳模块、不做的模块、商标素材（`T3Wordmark`、`T3AppIcon`、`assets/` 里的品牌图）。

**packages 部分**（D11 的判定）

判定规则：纯函数、不做 IO、不依赖 atom 和 RPC、服务于展示、交互或文本处理的，算 UI 逻辑，带上。读写服务端状态、管理连接、定义协议的，算业务层，不带。

| 包                     | 带上（节选）                                                                                                                                                                                                                                                                           | 不带（节选）                                                                                                                                                 |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `shared`               | `composerContextReferences`、`composerInlineTokens`、`composerTrigger`、`assistantCitations`、`fileLinks`、`markdown*`、`toolActivity`、`toolOutput`、`orchestrationTiming`、`proposedPlanText`、`htmlRender`、`mediaPreview`、`keybindings`、`path`、`textDirection`、`searchRanking` | `serverSettings`、`connectAuth`、`remote`、`projectSettings`、`projectScripts`、`usageLimits`、`pullRequest*`、`speech`、`terminal*`、`preview`              |
| `client-runtime`       | `work-log/*`、`user-message`、`text-paste`、`media-*`、`markdown-images`、`thread-row-layout`、`turn-fold-replies`、`queued-run-edit`、`model-traits`、`model-search`、`composer-model-mentions`、`clock`                                                                              | `environment`、`errors`、`connection`、`rpc`、`operations`、`source-control-clients`、`side-thread`、`handoff*`、`link-request`、`voice-input`、`read-aloud` |
| `client-runtime/state` | 仅展示推导：`thread-status`、`thread-sort`、`turn-item-presentation`、`subagent-display`、`provider-instance-display`、`thread-activity-announcement`、`context-window`、`item-support`                                                                                                | 其余 34 个子路径（`runtime`、`shell`、`threads`、`entities`、`server` 等）                                                                                   |
| `contracts`            | 不带                                                                                                                                                                                                                                                                                   | 全部                                                                                                                                                         |

- 按这条规则，P0 引用的 191 个包子路径里带 83 个，连同它们的包内依赖共 **110 个文件、约 3.5 万行**，另有测试约 75 个。
- 带来的文件仍会 import `contracts` 和 `effect`，在暂存区里是悬空引用。阶段一不编译，不影响。改写时需要查类型定义就看上游 worktree。
- 最终清单由脚本生成，随阶段一的 PR 一起评审。

### 3.3 步骤

1. 用脚本按 [§3.2](#32-清单规则) 生成 `MANIFEST.tsv`。脚本是 `docs/t3-ui-port/tools/t3_vendor.py`，预先生成的清单是 `docs/t3-ui-port/phase-1-manifest.tsv`，共 1101 个文件。
2. 按清单从 `7289d32435` 原样拷贝，不改任何内容，不重新格式化。
3. 放入 `LICENSE` 和 `README.md`。README 注明这是 T3 Code 源码的非官方衍生用途，不使用其名称和标识。
4. 调整检查范围（见下表）。
5. 逐文件校验 sha256 与上游一致，校验清单无遗漏、无多余。
6. 作为一个只含拷贝的独立提交和独立 PR 合入。

| 改动                                                            | 原因                                                                                                |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `biome.json` 的 `files.includes` 增加 `!vendor`                 | Biome 扫描全仓库，且有不分路径的插件规则（已获同意，D10）                                           |
| `scripts/arch/lint-suppressions.mjs` 跳过 `vendor/`             | LINT-01 扫描全仓库，T3 源码里有 `@ts-ignore` 之类的写法（[§9 Q6](#9-确认记录)，执行时列出改前改后） |
| `.gitattributes` 把 `vendor/t3code/**` 标为 `linguist-vendored` | 评审时折叠                                                                                          |

其余检查不受影响：`vendor/` 不在 pnpm workspace 里，架构检查只扫 `apps/` 和 `packages/`，Tailwind 的 `@source` 也不包含它。

### 3.4 完成标准

- 清单内文件全部到位，哈希与上游基线一致。
- `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm test:boundaries` 的结果与合入前相同。
- `apps/`、`packages/` 下没有任何改动。

## 4. 阶段二的前提：旧代码停放

同步 T3 的控件之后，`packages/ui` 里 25 个同名控件的 API 会变（T3 是复合部件，BatonAI 现在是单组件加 props），旧页面无法继续编译。所以按 D16，在阶段二开始时把旧代码整体移出 workspace，放到 `legacy/`，与 `vendor/` 同样处理：不编译、不检查、不维护观感。

| 停放的内容 | 现位置                                                                                                                                                                                            |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 旧外框     | `apps/desktop/src/renderer/` 下的 `app.tsx`、`app-top-bar.tsx`、`app-command-palette.tsx`、`use-app-dialogs.ts`、`appearance-*`、`command-location.ts`、`ui-configuration/`，以及三个相关启动 job |
| 旧 feature | `packages/features/agent-conversation`、`agent`、`task-board`、`daemon-status`                                                                                                                    |
| 旧会话层   | `packages/session-base`、`packages/delegation-base`                                                                                                                                               |
| 旧 UI 组件 | `packages/ui/src/components` 下的全部现有组件、对应 stories、`browser/` 测试与 62 张视觉基线                                                                                                      |

保留在原位、继续使用的：

- `packages/bedrock`、`packages/infra`、`packages/proto`。
- `packages/data-service`：与布局无关，是新框架的数据来源。
- `apps/desktop` 的主进程、preload，以及渲染进程里与布局无关的部分：`src.ts`、`startup/`（除三个旧 job）、`daemon-endpoint/`、`desktop-bridge/`、`host-file/`、`host-web-preview/`。
- `packages/ui` 的非组件基础设施：`i18n/`、`theme/theme.ts`、`lib/cn.ts`、Storybook 配置。

停放需要的配置改动：`biome.json` 的 `files.includes` 增加 `!legacy`，`lint-suppressions.mjs` 跳过 `legacy/`，`apps/desktop/package.json` 去掉对旧 feature 的依赖，渲染进程的 `services.ts` 按新框架重写。

停放范围是否如上，见 [§9 Q1](#9-确认记录)。

## 5. 规范修订清单

阶段二的代码会违反下列现行条目，必须先修订。每条在实施时单独列出改前改后，逐条确认。

**AGENTS.md**

| 位置     | 现行规则                                | 修订方向                                                     |
| -------- | --------------------------------------- | ------------------------------------------------------------ |
| L34      | 所有边线用 ring-shadow，不写硬 `border` | 边线用 `border` 加语义色 `border-border`                     |
| L34      | 聚焦的输入框不显示 `outline`            | 采用 T3 的焦点样式（`outline-ring/50`，输入框 `ring-[3px]`） |
| L33      | 新页面先查 `design.md` 的共享组合       | 共享组合一节重写后再生效                                     |
| 模块索引 | 列有旧 service                          | 由 `make gen-index` 重新生成                                 |

**design.md**

| 行                    | 章节                                         | 处理                                                  |
| --------------------- | -------------------------------------------- | ----------------------------------------------------- |
| 13、17–20、25–38、463 | 整体观感、页面结构、图标栏与顶栏导航、桌面端 | 按 T3 外框重写（见 [§6.5](#65-外框)）                 |
| 314、350–352          | 焦点与局部表面的 ring-shadow                 | 改为 T3 的焦点 ring                                   |
| 335–346               | 颜色与表面                                   | 按 T3 token 重写（见 [§6.3](#63-主题与-token)）       |
| 364–365               | 滚动条                                       | 改为 T3 的 6px 常显滚动条                             |
| 374–413               | 圆角与阴影、Composer 结构                    | 圆角改为 4/6/8/12/16/20px 刻度；删除 ring-shadow 条目 |
| 417–439               | 文字与密度                                   | 按 T3 字号重写，下限放宽到 `text-3xs`（10px）         |
| 443–446               | 图标                                         | 见 [§9 Q2](#9-确认记录)                               |
| 484–519               | 共享组合                                     | 整节重写为新框架的组合                                |
| 660–665、675、695     | 浏览器测试基线与 ring 例外                   | 基线随旧组件停放，新框架重建                          |

**检查脚本**

| 规则                                                                 | 处理                                                                          |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| UI-COLOR-01（禁裸色值和调色板工具类）                                | 保留。T3 源码里的 `text-white`、`bg-black/65` 等在改写时换成 token            |
| UI-RADIUS-01（圆角只允许固定刻度）                                   | 允许列表增加 `2xl`、`3xl`，其余保留                                           |
| UI-ARBITRARY-01（feature 和 app 里禁任意值工具类）                   | 保留。T3 视图里的 `w-[…]`、`text-[13px]` 在改写时换成 token 或 `(--var)` 写法 |
| UI-IMPORT-01（`@base-ui/*`、`lucide-react` 只能在 `packages/ui` 内） | 保留，已允许 base-ui                                                          |
| TS-CMP-06（`.tsx` 不超过 200 行）                                    | 保留                                                                          |
| TS-LAYER-01 的分层表                                                 | 增加新 feature 的包名；`delegation-base` 暂时为空                             |
| `deadcode.yaml`                                                      | 无需登记：停放的代码已在 workspace 之外                                       |

## 6. 新框架设计

### 6.1 词汇对照

新框架的代码、接口和文案一律用 BatonAI 的词汇（§9.8），不沿用 T3 的命名。

| T3                                            | BatonAI           | 说明                                        |
| --------------------------------------------- | ----------------- | ------------------------------------------- |
| thread                                        | conversation      | 界面文案「对话」                            |
| thread shell                                  | conversation 摘要 | `ListConversations` 的列表项                |
| run                                           | turn              | T3 的一次运行对应一个回合                   |
| turn item                                     | item              | 种类见下表                                  |
| runtime request                               | interaction       | `approval` 或 `question`                    |
| queued run                                    | submission        | 属于 queue                                  |
| project                                       | folder project    | `AddFolderProject` 登记的目录               |
| subagent / child thread                       | delegation        | 子会话通过 `parent_session_id` 关联         |
| draft thread                                  | draft             | 两边都只存在于客户端                        |
| runtime mode                                  | permission mode   | `default`、`auto`、`full_access`            |
| model selection                               | settings          | `model`、`reasoning_effort`、`service_tier` |
| settled                                       | archived          | 见 [§9 Q9](#9-确认记录)                     |
| environment、checkpoint、snooze、thread group | 无                | 对应 UI 不出现                              |

| T3 item 类型                                                                                                                                                 | BatonAI                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------- |
| `user_message`、`assistant_message`                                                                                                                          | `Message`（`role`）、`assistant_text`               |
| `reasoning`                                                                                                                                                  | `reasoning`                                         |
| `command_execution`                                                                                                                                          | `command`                                           |
| `file_change`                                                                                                                                                | `file_change`                                       |
| `dynamic_tool`、`web_search`、`file_search`                                                                                                                  | `tool_call`（按 `tool` 名区分）                     |
| `todo_list`                                                                                                                                                  | `tool_call`，`tool` 为 `TodoWrite`，从 `input` 解析 |
| `subagent`                                                                                                                                                   | `delegation`                                        |
| `compaction`、`error`                                                                                                                                        | `compaction`、`error`                               |
| `approval_request`、`user_input_request`                                                                                                                     | `Interaction`                                       |
| `proposed_plan`、`checkpoint`、`handoff`、`fork`、`thread_created`、`secret_request`、`link_request`、`feedback_request`、`handoff_request`、`system_notice` | 无对应，行不出现                                    |

### 6.2 分层落位

```text
apps/desktop/src/renderer/
  shell/                          新外框：路由、区域布局、右侧面板宿主、命令面板空壳
packages/ui/                      重建：T3 主题、基础控件、各模块的纯展示组件
packages/session-base/            重建：单个会话的运行时与视图（时间线、Composer、交互）
packages/features/conversation-list/   新：侧栏
packages/features/conversation/        新：会话页、模型选择、详情面板
packages/data-service/            保留，按需增加仅客户端的展示数据服务
packages/infra/、bedrock/、proto/   保留
legacy/                           停放的旧代码
vendor/t3code/                    暂存的 T3 源码，改写完一个模块删一批
```

| T3 的东西                                         | 落到哪一层                                                        | 理由                                             |
| ------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------ |
| `components/ui/*`                                 | `packages/ui/src/components/`                                     | 基础控件                                         |
| 行、气泡、卡片、选择器等不含数据获取的组件        | `packages/ui/src/components/` 下按模块分目录                      | 纯展示，只收 props                               |
| 时间线行投影、滚动跟随、队列、交互、Composer 状态 | `packages/session-base`                                           | 属于「一个会话」，以后智能体聊天和子会话可以复用 |
| 会话列表分区、行状态推导、草稿、搜索              | `features/conversation-list`                                      | 侧栏独有                                         |
| 会话头部、设置、provider 与模型、详情面板         | `features/conversation`                                           | 会话页独有                                       |
| `AppSidebarLayout`、路由、右侧面板的 tab 框       | `apps/desktop` 的 `shell/`                                        | 架构文档规定路由、导航和页面布局归 app           |
| zustand store、`localStorage`                     | 所属 service 的 model；需要持久化的走 data-service 的展示数据服务 | feature 内禁止直接用 `localStorage`              |

`session-base` 沿用现有架构的原则：不直接取业务数据，由 feature 注册会话来源（source），来源内部转调 data-service。

### 6.3 主题与 token

- **取值来源**：T3 的默认亮、暗色是 `index.css` 里的字面量，不依赖运行时调色板。需要的片段是 L98–167（几何与滚动条）、L185–190（字体）、L192–313（Tailwind 映射）、L809–836（全局 `border-border` 与 body）、L1218–1339（亮、暗 token）、L1344–1388（侧栏子树的独立配色）、L2526–2530（diff 色）。
- **命名**：变量继续用 `--baton-*`，`tokens.css` 从头重写，现有 780 条声明不保留。Tailwind 颜色名采用 T3 的 57 个（`background`、`card`、`muted`、`sidebar-row-hover`、`message-action` 等），视图里搬来的 className 可以原样使用。
- **同名异义**：`accent`、`input`、`primary`、`destructive` 四个名字两边含义不同，一律采用 T3 的含义。`primary` 由中性色变为蓝色，`accent` 由蓝色填充变为悬停表面。
- **暗色切换**：保留 BatonAI 的 `data-theme="dark"`，在 `styles.css` 定义 `@custom-variant dark (&:is([data-theme="dark"], [data-theme="dark"] *))`，T3 控件里的 91 处 `dark:` 类直接生效。
- **对比度系统**：T3 的 `--contrast-*` 在默认值下等于原值，不搬，Tailwind 映射直接指向 token。
- **刻度**：圆角 4/6/8/12/16/20px；字号增加 `text-2xs`（11px）、`text-3xs`（10px）、`text-4xs`、`text-5xs`，并登记到 `cn()` 的 tailwind-merge 配置。
- **工具类**：搬入 `surface-glass`、`dialog-glass`、`dropdown-glass`、`dialog-backdrop`、`topbar-scroll-fade`、`virtualized-scroll-fade`、`live-tool-shine`、`live-activity-focus*`、`visible-animate-spin`、`surface-grain`。现有 44 个 `ring-shadow*` 工具类随旧组件删除。
- **不搬**：`themePalette.ts`、`themeCss.ts`、`themeBackground.ts`、`appearanceContrast.ts`、`appearanceFonts.ts`，以及 `index.css` 里朗读高亮、Clerk、预览宽度等与 P0 无关的规则。

### 6.4 基础控件

T3 的 56 个控件文件里，P0 引用到 50 个。同步规则：

1. **保留复合部件 API**（`Dialog`、`DialogPopup`、`DialogHeader` 这种），因为搬来的视图大量按这个 API 写。
2. **按部件拆文件**：每个部件一个文件，放在同名目录下，用 `memo` 包裹，由 `packages/ui/src/components.ts` 逐文件导出（沿用现有做法，不建目录级 `index.ts`）。这样满足一个文件一个组件和 200 行上限。`sidebar.tsx`（1041 行）、`toast.tsx`（880 行）、`shared-tooltip.tsx`（567 行）、`menu.tsx`（453 行）都按部件拆开。
3. **文件名改 kebab-case**：`anchoredCopyToast.ts`、`sidebarState.ts`、`toastHelpers.ts`、`toast.logic.ts` 等。
4. **文案**：8 个文件里的 `gt-react` 文案改用 `ui-messages`。
5. **图标**：16 个文件里的 `lucide-react` 改经 `@batonai/ui/icons`。
6. **裸色值**：`text-white`、`--theme(--color-white/…)` 之类换成 token。
7. **去耦**：`toast`、`toast.logic` 两个文件里的 `@t3tools/*` 引用去掉。
8. 每个控件带单测和 Storybook。

| 类别                | 控件                                                                                                                                                                                                                                                                   |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 同名替换（24）      | `alert`、`alert-dialog`、`badge`、`button`、`calendar`、`checkbox`、`collapsible`、`combobox`、`command`、`dialog`、`empty`、`input`、`kbd`、`label`、`popover`、`scroll-area`、`select`、`separator`、`sheet`、`skeleton`、`spinner`、`switch`、`textarea`、`tooltip` |
| 新增                | `menu`、`toast` 及辅助、`sidebar`、`shared-tooltip`、`autocomplete`、`toggle`、`toggle-group`、`radio-group`、`number-field`、`input-group`、`group`、`middle-truncate` 等                                                                                             |
| P0 用不到，暂不同步 | `color-picker`、`discovery-list`、`draft-input`、`preview-card`、`qr-code`、`table`                                                                                                                                                                                    |

### 6.5 外框

区域和尺寸取自 T3 的 `AppSidebarLayout.tsx`、`ChatView.tsx` 和 `index.css`。

| 区域            | 规格                                                                      | P0 内容                                                          |
| --------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| 侧栏            | 默认 256px，可拖拽，最小 13rem，可整体收起；窗口宽度小于 768px 时变为抽屉 | 见下                                                             |
| 会话列头部      | 高 52px（`--workspace-topbar-height`）                                    | 面包屑（项目 / 对话标题，可改名）、操作菜单、面板开关            |
| 会话列画布      | 正文最大宽度 46rem（`--chat-content-max-width`）                          | 横幅区、时间线、回到底部按钮                                     |
| Composer 停靠区 | 画布底部；新对话时居中显示                                                | 子会话审批、Composer、上下文条（P0 只显示工作目录）              |
| 详情面板        | 宽 17.5rem，放得下时内嵌在画布，否则从头部弹出                            | 见 [§7](#7-阶段二波次明细) 二-5                                  |
| 右侧面板        | 默认 540px，最小 360px，可拖拽、可最大化；窗口宽度小于 980px 时变为抽屉   | tab 框做实；diff、文件、预览、终端四类内容为空壳；子任务面板做实 |
| 命令面板        | `⌘K` 唤起                                                                 | 空壳：面板框加占位                                               |

侧栏自上而下：

1. 顶部：侧栏开关、品牌位（BatonAI 自己的标识）、后退与前进。
2. 项目范围菜单（筛选、添加项目）、搜索框、新建对话按钮。
3. 草稿区。
4. 置顶分区。
5. 进行中分区：按项目分组，每组可「显示更多」。
6. 底部折叠架：运行中、已归档。T3 的 Snoozed 架不出现。
7. 底部：本地服务连接状态。T3 的工具菜单（设置、PR、Issue、用量）和更新提示不出现。

路由用 `react-router`（已是依赖），单一路由器，不再有标签页：

| 路径                 | 内容                                                       |
| -------------------- | ---------------------------------------------------------- |
| `/`                  | 在最近使用的项目下开一个草稿；没有项目时显示添加项目的空态 |
| `/c/:conversationId` | 会话页                                                     |
| `/draft/:draftId`    | 草稿页                                                     |

会话页组件在路由切换时保持同一个实例，与 T3 一致。

待核实：T3 桌面端为窗口按钮预留的左侧留白（`--workspace-controls-left`）需要和 BatonAI 主进程的窗口配置对齐，在二-2 开始时确认。

### 6.6 service 接口草案

以下是职责和主要成员的草案，用来说明切分方式。正式的 `*.interface.ts` 在二-0 产出并评审。

**`ISessionBaseService`**（`packages/session-base`，重建）

- 职责：拥有若干相互独立的会话，每个会话由注册的来源提供数据。
- 会话：`open(key, source)`、`destroy(key)`、`session(key)`、`retry`、`loadOlder`、`readTurnNavigation`。
- 会话 model（只读）：回合窗口、条目、流式文本、活动状态（运行中、压缩中、等待用户）、队列、待处理交互、历史是否还有更早内容、错误。
- 命令：`send`、`steer`、`interrupt`、`answer`、`updateQueue`（`pause`、`resume`、`remove`、`replace`、`reorder`、`send_now`）。
- Composer：文档内容、附件、提及、引用、粘贴折叠、队列项编辑、历史召回、是否可发送。
- 视图：时间线、各类行、Composer、队列控件、审批与问答面板，从 `@batonai/session-base/views` 导出。

**`IConversationListService`**（`features/conversation-list`，新）

- 职责：侧栏的全部状态。
- model：项目分组、分区（置顶、进行中、运行中、已归档）、行（标题、预览、时间、行状态、未读）、草稿、搜索词与结果、选中项。
- 行状态由摘要推导：`running` → 运行中；`pending_interaction_count > 0` → 等待处理；`completion.seq > read_completion_seq` → 未读；其余为就绪。
- 命令：`rename`、`archive`、`restore`、`pin`、`remove`、`markCompletionRead`、`addProject`、`createDraft(projectId)`、`setProjectFilter`。

**`IConversationService`**（`features/conversation`，新）

- 职责：一个会话页的页面级状态，并为 `session-base` 提供会话来源。
- 打开：`openConversation(id)`、`openDraft(id)`；草稿在首次发送时调用 `CreateConversation` 转为正式对话。
- 设置：`settings`、`setModel`、`setReasoningEffort`、`setServiceTier`、`setPermissionMode`；`providers`、`models`。
- 详情面板：工作目录、用量（`ReadUsage`）、资源与改动（`ListResources`、`ReadChange`）、子任务（`DelegationService`）。
- 其它：`compact`、`fork`、头部信息、右侧面板的打开状态与当前 tab。

**外框**（`apps/desktop` 渲染进程）

- 取代 `IUiConfigurationService`。拥有路由、侧栏开合与宽度、右侧面板宿主、命令面板空壳、全局对话框宿主。
- 需要记住的布局状态经 data-service 的展示数据服务持久化。

### 6.7 能力对照

T3 主页面要用的能力，对照 daemon 现有接口。daemon 不改（D17），「无」和「部分」的项按最右列处理。

| T3 的界面能力                                  | daemon                                                             | P0 的处理                                                                 |
| ---------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| 按项目分组的会话列表                           | 有：`ListConversations` 返回 `projects[]` 与 `project_id`          | 做实                                                                      |
| 标题、最近活动、预览                           | 有                                                                 | 做实                                                                      |
| 未读标记                                       | 有：`completion.seq` 对比 `read_completion_seq`                    | 做实；「标为未读」不出现                                                  |
| 行状态                                         | 部分：只有 `idle`、`running`，加上待处理交互数、队列数             | 做实四种：运行中、等待处理、未读、就绪。T3 的离线、受限、失败等状态不出现 |
| 置顶、归档、改名、删除                         | 有：`UpdateConversation`、`DeleteConversation`                     | 做实                                                                      |
| Settled、Snooze、手动排序、分组                | 无                                                                 | Settled 架用归档承载；其余不出现，行不可拖拽                              |
| 草稿                                           | 两边都只在客户端                                                   | 做实                                                                      |
| 跨会话搜索                                     | 无                                                                 | 只按标题和预览在本地筛选                                                  |
| 历史分页、回合导航                             | 有：`ListTurns`、`GetTurnNavigation`                               | 做实，包括时间线小地图                                                    |
| 文本与推理的流式输出                           | 有：`item.delta`                                                   | 做实                                                                      |
| 工具行、命令输出流、文件改动                   | 有                                                                 | 做实                                                                      |
| 待办列表                                       | 部分：以 `TodoWrite` 的 `tool_call` 到达                           | 从 `input` 解析后按 T3 的待办样式渲染                                     |
| 计划模式与计划卡片                             | 无                                                                 | 不出现                                                                    |
| 子代理                                         | 有：`delegation` 条目与 `DelegationService`                        | 做实，用 T3 的子代理行和面板样式                                          |
| 附件                                           | 有：`POST /files`、`ImportFile`                                    | 做实                                                                      |
| `@` 提及文件                                   | 部分：只有目录列举，没有模糊搜索                                   | 按目录逐级补全                                                            |
| 斜杠命令、技能                                 | 部分：`compact`、`clear` 是客户端内置；技能列表来自 `SkillService` | 做实这两类，T3 的 provider 命令不出现                                     |
| 发送、停止、排队                               | 有                                                                 | 做实                                                                      |
| 编辑、重排、移除队列项，立即发送，插入当前回合 | 有：`UpdateQueue`、`Steer`                                         | 做实                                                                      |
| 审批                                           | 有：`approved`、`declined`，范围 `once`、`session`                 | 做实                                                                      |
| 多题问答                                       | 有                                                                 | 做实                                                                      |
| 密钥、链接、反馈、交接请求卡片                 | 无                                                                 | 不出现                                                                    |
| 模型列表                                       | 有：`ListModels`                                                   | 做实                                                                      |
| 模型特性                                       | 部分：只有推理强度和 service tier                                  | 只显示这两项                                                              |
| 运行模式                                       | 部分：三档 `permission_mode`，T3 是四档                            | 显示三档                                                                  |
| 回合用量、上下文窗口、账户额度                 | 有：`Turn.usage`、`ReadUsage`                                      | 做实                                                                      |
| 回退到检查点、编辑后重发                       | 无                                                                 | 按钮不出现                                                                |
| 从某回合分叉                                   | 有：`ForkConversation`                                             | 做实                                                                      |
| 旁支对话                                       | 有：`CreateSideConversation`                                       | P0 不出现（T3 的旁支面板不在 P0 范围）                                    |
| 分支与 worktree                                | 无                                                                 | 上下文条只显示工作目录                                                    |
| 多环境                                         | 无                                                                 | 环境徽标和选择器不出现                                                    |
| 会话内查找                                     | 无服务端支持                                                       | 只在已加载的内容里查找                                                    |
| 标题重新生成、朗读、语音输入、访客分享         | 无                                                                 | 不出现                                                                    |

### 6.8 空壳触点

| 触点                          | T3 的行为              | P0 的行为                                   |
| ----------------------------- | ---------------------- | ------------------------------------------- |
| 消息里的文件链接              | 在文件面板打开         | 用系统默认应用打开                          |
| 文件附件卡片                  | 在文件面板预览         | 用系统默认应用打开；图片仍用内置的放大查看  |
| 网页链接                      | 在预览面板打开         | 用系统浏览器打开                            |
| 工具行、回合末尾的改动统计    | 打开 diff 面板         | 只展示，不可点；行内已有的 diff 展开保留    |
| 头部的面板开关                | 切到对应 tab           | 打开右侧面板，显示该 tab 的占位             |
| 终端抽屉开关、终端上下文 chip | 打开终端、带入选中内容 | 不出现                                      |
| `⌘K`                          | 打开命令面板           | 打开空壳面板                                |
| 上下文条里的分支工具栏        | 切分支、建 worktree    | 不出现，只显示工作目录                      |
| 快捷键                        | 可在设置里自定义       | 只用默认键位，带上 `keybindings` 的解析逻辑 |

## 7. 阶段二波次明细

体量按输入行数粗分：小（1 万行以内）、中（1–2 万行）、大（2 万行以上）。

| 波次             | 内容                                                                                                       | 输入（`vendor/t3code/`）                                                                                    | 输出                                                 | 体量 | 依赖   |
| ---------------- | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ---- | ------ |
| 二-0 设计        | 规范修订稿；三个 service 与外框的 `*.interface.ts`；落位表（每个 T3 文件去哪、丢弃哪些）；能力缺口清单定稿 | 全部，只读                                                                                                  | 文档与接口文件，无实现                               | 小   | 阶段一 |
| 二-1 停放与地基  | 旧代码移入 `legacy/`；`tokens.css` 与 `styles.css` 重写；50 个控件同步；引入 base-ui、Tiptap 等依赖        | `components/ui/`、`index.css`、`lib/utils.ts`                                                               | `packages/ui`                                        | 中   | 二-0   |
| 二-2 外框        | 路由、侧栏框、会话列框、右侧面板 tab 框与空壳、命令面板空壳、连接状态                                      | `AppSidebarLayout`、`RightPanelTabs`、`rightPanelStore`、`ChatHeader`、`PanelLayoutControls`、`ChatCanvas`  | `apps/desktop` 的 `shell/`、`packages/ui` 的布局组件 | 中   | 二-1   |
| 二-3a 侧栏       | 列表、分区、行、草稿区、搜索、行菜单                                                                       | `Sidebar*`、`sidebar/`、`ThreadStatusIndicators`、`threadActionMenu.logic`                                  | `features/conversation-list`、`packages/ui`          | 大   | 二-2   |
| 二-3b 时间线     | 行投影、虚拟列表、跟随与锚点、分页、小地图、会话内查找                                                     | `MessagesTimeline*`、`useTimeline*`、`timeline*`、`ThreadFind*`                                             | `session-base` 的会话 model 与时间线视图             | 中   | 二-2   |
| 二-3c Composer   | Tiptap 编辑器、草稿、附件、提及与命令菜单、控件栏                                                          | `ChatComposer`、`ComposerPromptEditorTiptap`、`composer*`、`composerDraftStore`                             | `session-base` 的 Composer、`packages/ui`            | 大   | 二-2   |
| 二-4a 消息正文   | 用户与助手消息行、Markdown、代码块、图片、引用、复制                                                       | `ChatMarkdown`、`Markdown*`、`TimelineUserMessageRow`、`TimelineAssistantRows`、`markdown/`                 | `packages/ui`、`session-base` 视图                   | 中   | 二-3b  |
| 二-4b 工具活动   | 工作组、工具行、命令输出、文件改动、待办、子代理行与面板                                                   | `TimelineWork*`、`V2*`、`WorkLog`、`CommandOutputPanel`、`ThreadSubagentsPanel`                             | `packages/ui`、`session-base` 视图                   | 小   | 二-3b  |
| 二-4c 发送与队列 | 主次动作解析、停止、队列列表与编辑                                                                         | `useComposerSend`、`chatViewSend`、`ComposerPrimaryActions`、`QueuedRunsControl`、`useQueuedRunEdit`        | `session-base` 命令与视图                            | 小   | 二-3c  |
| 二-4d 模型选择   | 模型选择器、推理强度、service tier、权限模式                                                               | `ModelPicker*`、`ProviderModelPicker`、`TraitsPicker`、`ComposerModelEffort`、`runtimeModeConfig`           | `features/conversation`、`packages/ui`               | 小   | 二-3c  |
| 二-5 收尾        | 审批与问答；详情面板；会话页组装；整页验收                                                                 | `usePendingThreadRequests`、`ComposerPending*`、`TimelinePendingApprovalRow`、`ThreadDetails*`、`ChatView*` | `session-base`、`features/conversation`              | 中   | 二-4   |
| 二-6 清理        | 删除 `vendor/t3code/` 的剩余文件与忽略项；`design.md` 定稿                                                 | —                                                                                                           | —                                                    | 小   | 二-5   |

- 二-3 的三项可并行，二-4 的四项可并行。
- 从二-1 合入起，主干上的应用在二-2 完成前无法使用；二-2 之后只有会话主页面。
- 详情面板在 P0 的内容：工作目录、子任务、用量与上下文窗口。T3 的分支、仓库、脚本、服务、自动化、PR、Issue、机器负载等区块不出现。

## 8. 模块改写规程与验收

### 8.1 每个模块的固定动作

1. 对照落位表，把该模块的文件分成三类：展示组件、逻辑、丢弃。
2. 先写逻辑：service、manager、model 和它们的测试。T3 的同名测试改写成 service 与 model 的测试。
3. 展示组件落到 `packages/ui`：每个文件一个组件，`memo`，只收 props，带单测和 Storybook。
4. 业务组件落到所属包的 `views/`：`observer`，在用到数据的地方 `useService`，不向下传 service、model 和业务数据。
5. 逐项替换：

   | T3 的写法                                         | 换成                                                     |
   | ------------------------------------------------- | -------------------------------------------------------- |
   | `useAtomValue`、`use-atom-command`、zustand store | `useService` 加 MobX model；状态写在所属 service 内      |
   | `@t3tools/contracts` 的类型                       | data-service 的领域类型，用 [§6.1](#61-词汇对照) 的词汇  |
   | `gt-react`、`gt-i18n` 的文案                      | `defineMessages` 加 `useTranslator`，补齐 zh-CN 和 en-US |
   | `lucide-react`                                    | `@batonai/ui/icons`                                      |
   | `~/components/ui/*`                               | `@batonai/ui/components`                                 |
   | 调色板工具类、裸色值、任意值工具类                | 语义 token、允许的刻度、`(--var)` 写法                   |
   | `useCallback`                                     | `usePersistCallback`                                     |
   | 业务用的 React context                            | service；纯 UI 的 context 可留在 `packages/ui`           |
   | 裸 `button`、`input`、`a`、`img` 等               | 对应的共享控件                                           |
   | 文件名 camelCase、PascalCase                      | kebab-case                                               |

6. 该模块用到但后端没有的能力，按 [§6.7](#67-能力对照) 处理，并记入缺口清单。
7. 删除 `vendor/t3code/` 里该模块的文件，更新 `MANIFEST.tsv` 的状态列。
8. 运行 `pnpm format`、`pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm test:boundaries`；改了共享 UI 时加 `pnpm test:browser`。

### 8.2 验收

- **对照样本**：用本地 T3 worktree 在基线提交上启动开发版，接上游的 devReplay 场景（`showcase`、`todo-list`、`approval`、`question`、`multi-turn`、`command-output`、`bench-heavy`、`bench-stream`）。BatonAI 侧用等价的输入和事件序列。
- **并排对比**：同主题、同视口、同数据，每个模块出亮、暗两套并排图，沿用旧复刻方案用过的 `ui-screenshot-compare` 比对流程（该技能不在仓库内）和仓库里的 `verify-ui` 技能。
- **视觉基线**：新框架在 `packages/ui/browser/baselines/` 重建自己的基线。
- **操作链**：打开对话 A → 发送带附件的消息 → 切到 B 再返回 → 上滚并展开工具 → 引用一段回复 → 排队后编辑再取消 → 回答审批与问答 → 停止并恢复。每个动作只产生一次预期的命令，切换后草稿、附件、引用和待处理请求的归属正确。
- **另需验证**：中文输入法的组合输入、断线重连后的补齐、队列版本冲突。
- **整体完成**：`vendor/t3code/` 不存在；缺口清单里的每一项都注明所需的 daemon 能力。

## 9. 确认记录

写这份方案时新发现的问题及其结论。「已确认」是 2026-12-12 明确答复的；「按建议」是随方案一并提交、未提出异议的，其中涉及调整检查规则的两项（Q6、Q10）在执行时仍按 [§5](#5-规范修订清单) 列出改前改后再动。

| 编号 | 问题                                                                                                                                                 | 结论                                                                                                                                        | 状态   |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Q1   | 旧代码停放的位置和范围                                                                                                                               | 按 [§4](#4-阶段二的前提旧代码停放)：移到 workspace 之外的 `legacy/`，包括 `session-base`、`delegation-base` 和 `packages/ui` 的全部现有组件 | 已确认 |
| Q2   | 图标。T3 的视图用 `lucide-react`（P0 内约 250 处引用），BatonAI 是仓库内自绘的约 135 个图标，且 `design.md` 禁止第三方图标包                         | 在 `packages/ui` 引入 `lucide-react`，经 `@batonai/ui/icons` 再导出；视图仍然不直接依赖它                                                   | 已确认 |
| Q3   | 时间线的虚拟列表。T3 用 `@legendapp/list`，滚动跟随和锚点逻辑围绕它写；BatonAI 现在用 `@tanstack/react-virtual`                                      | 用 T3 的                                                                                                                                    | 按建议 |
| Q4   | 控件的同步方式                                                                                                                                       | 保留复合部件 API、按部件拆文件（[§6.4](#64-基础控件)）                                                                                      | 按建议 |
| Q5   | 现有 62 张视觉基线（零容差）和 11 个断言计算样式的浏览器测试                                                                                         | 随旧组件停放，新框架重建                                                                                                                    | 按建议 |
| Q6   | `scripts/arch/lint-suppressions.mjs` 跳过 `vendor/` 和 `legacy/`                                                                                     | 跳过                                                                                                                                        | 按建议 |
| Q7   | T3 的 Markdown 渲染依赖 `@pierre/words`，它以本地 tarball 的形式放在 T3 仓库里（`apps/web/deps/`），许可和可获得性尚未核实                           | 二-0 核实。不可用时改用仓库已有的 `unified` / `remark` 管线，A4a 的工作量会增加                                                             | 已确认 |
| Q8   | T3 的源文案是英文，自带一份中文译文（`zh.json`）。BatonAI 默认语言是 zh-CN，且有 UI-COPY-01 的文案规则                                               | 以 T3 的中文译文为初稿，逐模块按 `design.md` 的术语表改写                                                                                   | 按建议 |
| Q9   | 侧栏的 Settled 架没有后端状态                                                                                                                        | 用「已归档」承载，标签也写「已归档」                                                                                                        | 按建议 |
| Q10  | UI-RADIUS-01 的允许列表                                                                                                                              | 增加 `2xl`、`3xl`                                                                                                                           | 按建议 |
| Q11  | 新依赖：`@base-ui/react`、`@tiptap/*`（约 14 个包）、`@legendapp/list`、`lucide-react`、`katex`、`dompurify`、`hast-util-*`、`@tanstack/react-pacer` | 版本与 T3 基线保持一致，集中放在 `packages/ui` 和 `session-base`                                                                            | 按建议 |
| Q12  | `delegation-base` 层是否重建                                                                                                                         | P0 不重建。子任务行由 `features/conversation` 通过会话来源提供数据，二-0 再评估                                                             | 按建议 |

## 10. 风险

- **主干有一段不可用期。** 二-1 合入后到二-2 完成前应用打不开，之后到 BatonAI 页面挂回前只有会话主页面，也没有设置入口。这段不可用期已确认可以接受。
- **体量集中在少数大文件。** `ChatComposer.tsx`、`composerDraftStore.ts`、`ChatView.tsx`、`Sidebar.tsx`、`MessagesTimeline.logic.ts` 五个文件合计约 2.2 万行，都是多种职责混在一起，拆分和换状态管理的工作量不能按行数线性估计。
- **T3 的 UI 是围绕它自己的领域模型写的。** run、turn item、projection 与 BatonAI 的 turn、item、事件流在结构上不同，时间线行投影（A3）和发送逻辑（A6）需要重新推导，不是换类型名。
- **上游变化快。** T3 主干过去 30 天有 8000 多个提交。P0 期间基线固定在 `7289d32435`，不跟进上游。
- **许可。** 源码是 MIT，但 T3 的商标政策要求衍生项目不使用其名称、标识和图标。阶段一不带商标素材，新框架使用 BatonAI 自己的品牌位。
