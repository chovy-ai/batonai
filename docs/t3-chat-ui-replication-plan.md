# T3 Code 桌面对话 UI 复刻实施方案

把左侧列表、对话流和输入框作为一张连续操作的桌面页面交付。工程顺序为采集真实 T3 画面 → 还原页面骨架 → 按模块补齐局部状态 → 在 BatonAI 桌面入口重放操作。本文件定义实施任务，功能差异与 provider 限制沿用[交互分析](t3-conversation-interaction-plan.md)。

本轮源码基线为 T3 Code `4025a2f802d35478d63c15182a70e9ad831ae0e5`，BatonAI worktree 为 `codex/t3-conversation-alignment`，基于 `e5eb95809232ff885f08ddf964b8f65d73d5973e`。实施时从这两个版本采集配对证据。首要对照面是 BatonAI 独立对话列表与详情；从智能体详情进入的聊天也走完整对话验收，其列表保留按智能体限定的范围。BatonAI 现有标签页、派发、旁支和只读入口继续各用自己的会话身份。

## 先走真实 UI，建立参考样本

由主代理用本地 T3 checkout 启动开发版。按上游开发说明准备 Vite+ 和锁定依赖，运行 `vp i`，再运行 `vp run dev:desktop --home-dir <本次专用目录> --no-seed`。记录 commit、provider、平台、主题、缩放、字体及实际视口。先以桌面浅色、100% 缩放走通完整操作，再补暗色和窄布局；同样的内容、窗口尺寸与动作顺序用于 BatonAI。对比长对话时使用可控的同一份文本、代码、工具结果和附件样本。[T3 开发说明][dev]

| 操作脚本                                                                            | 必须留下的观察证据                                                                                                                               |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 新建空会话 → 输入两行文字 → 首发 → 切到别的会话 → 返回                              | 新建与已有页的侧栏宽度、内容列宽、编辑器位置、草稿转正式行时的选中态、焦点和滚动位置。                                                           |
| 同时保留运行中、有草稿和已完成的会话 → 悬停、搜索、折叠分组、键盘选中、拖动         | 记录行高、分组顺序、状态标识、操作出现条件和放下后的顺序；注明 T3 设置中启用的侧栏模式。                                                         |
| 发出含代码和附件的消息 → 阅读流式回复 → 上滚 → 展开工具 → 复制、引用 → 回到最新     | 录下消息出现顺序和滚动过程，截取正常、悬停、展开、选区和返回底部后的画面。                                                                       |
| 中文输入、换行、打开 @ 或 /、加附件 → 运行中补充或排队 → 编辑队列后取消/保存 → 停止 | 记录每一步谁持有焦点、主次按钮的文案和位置、附件与原草稿去向；停下来后记录正文和队列的状态。                                                     |
| 触发审批、多题问答、失败和恢复                                                      | 记录从何处能看到或处理请求，以及点击后时间线与输入框如何同步。无法在当前 provider 重现的状态标“待实测”，可另用上游测试解释预期，并保留证据类型。 |

每条观察写成「模块 / 场景 / 前置条件 / 动作 / 前后画面 / 可见结果 / 源码位置」。截图、短录屏或连续截图按 commit 与场景编号存档，附在实施任务或验收记录中。采集布局时记录实际像素和计算样式，实施时给出最近的 Baton token。对齐依据为观测值和状态变化；当前文档没有预填未经测量的尺寸。

## 八个模块与源码位置

每行是一项独立实现任务。先按行固定职责，再在该任务内依次实现默认、交互中、异常与恢复状态。“Baton 写入范围”是首选所有者，含多个入口时通过契约或 slot 接入。

| 模块                        | T3 源码入口                                                                                               | Baton 写入范围                                                                                                                                                                                                                                                                                                                                       | 要交付的小框架及验收动作                                                                                                                                                                           |
| --------------------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **M1 页面骨架与路由**       | [根布局][root]、[侧栏布局][layout]、[聊天路由][route]、[草稿转正式会话][routeView]、[ChatView 组装][chat] | [对话页](../packages/features/agent-conversation/src/views/conversation-page.tsx)、[详情组合](../packages/features/agent-conversation/src/views/detail/conversation-detail.tsx)、[共享布局](../packages/ui/src/components/agent-conversation/conversation-layout.tsx)、[智能体聊天页](../packages/features/agent/src/views/chat/agent-chat-page.tsx) | 固定侧栏、头部、内容列、滚动容器、底部输入区和窄宽度行为。先用现有真实组件填充。首发、切会话、开关侧面板时，选中会话、草稿和滚动归属正确。                                                         |
| **M2 左侧列表**             | [列表分组与选择][sidebar]、[单行][sideRow]、[草稿区][sideDraft]、[列表摘要订阅][shell]                    | [列表与行](../packages/features/agent-conversation/src/views/list/)、[列表 model](../packages/features/agent-conversation/src/agent-conversation/impl/conversation-list-model.ts)、[共享行](../packages/ui/src/components/conversation-list-item/)、[智能体列表](../packages/features/agent/src/views/chat/agent-chat-list.tsx)                      | 分组、摘要、行高、选中/焦点/悬停、草稿与未读标志、搜索和行菜单。多选、折叠、拖排逐项映射到目标能力。T3 的 settled 与 Baton 归档含义不同，新增业务状态须先定契约。验证 A 流式输出时可在左栏操作 B。 |
| **M3 时间线与滚动**         | [内容条目][timeline]、[行投影][rows]、[虚拟列表][messages]、[跟随与锚点][follow]                          | [共享时间线](../packages/session-base/src/views/transcript/conversation-transcript.tsx)、[历史窗口](../packages/session-base/src/views/transcript/conversation-transcript-window.ts)、[视口](../packages/ui/src/components/conversation-transcript/use-conversation-viewport.ts)                                                                     | 管可见行、分页、回合导航、底部跟随和切回位置。以稳定 ID 接 M4/M5；用同一段长输出验证上滚、加载旧页、展开工具、图片测高后视口位置。                                                                 |
| **M4 消息正文与回复操作**   | [用户消息][userRow]、[助手回复][assistant]、[Markdown][markdown]、[回复来源][cite]                        | [用户消息](../packages/session-base/src/views/transcript/conversation-user-message.tsx)、[回复页脚](../packages/session-base/src/views/transcript/conversation-reply-footer.tsx)、[选区](../packages/ui/src/components/conversation-transcript/conversation-selection.tsx) 及对应消息、Markdown、媒体组件                                            | 对齐气泡宽度、正文排版、时间戳、代码复制、附件预览和选区引用。M4 发出“引用此段”，M6 负责插入、显示和移除。跨会话跳回来源需稳定引用字段。                                                           |
| **M5 工具、推理与轮次活动** | [工作组][work]、[工具行][tool]、[计划卡片][plan]                                                          | [回合面板](../packages/session-base/src/views/transcript/conversation-turn-panel.tsx)、[工具行](../packages/session-base/src/views/transcript/conversation-tool-rows.tsx)、[派发视图](../packages/delegation-base/src/views/) 及对应展示组件                                                                                                         | 运行、成功、失败、展开与收起；核对中间说明、命令输出、最终答复的顺序及密度。保留已有文件变更与子任务能力。手动展开的工具持续可读，错误有可达详情。                                                 |
| **M6 编辑与上下文**         | [输入框组合][composer]、[Tiptap 编辑器][editor]、[按键分派][keys]、[候选菜单][menu]、[草稿数据][draft]    | [共享编辑器](../packages/ui/src/components/conversation-composer/)、[共享输入表面](../packages/ui/src/components/message-composer/)、[独立对话输入组合](../packages/features/agent-conversation/src/views/composer/)                                                                                                                                 | 复刻输入区布局、焦点、自动增高、候选、引用、附件、历史召回及模型/权限控件。沿用 Lexical、目标草稿和文件服务。中文输入法确认、候选回车和发送分别走一次；在正文中部插入引用后光标位置正确。          |
| **M7 发送、停止与队列**     | [发送处理][send]、[主次动作][primary]、[队列行][queue]、[编辑队列][queueEdit]                             | [SessionComposer](../packages/session-base/src/views/composer/session-composer.tsx)、[会话命令](../packages/session-base/src/session-base/impl/session-command-manager.ts)、[队列视图](../packages/session-base/src/views/queue/) 及两个入口的 source                                                                                                | 根据有效输入、运行轮次、provider 能力和队列编辑状态解析动作；覆盖就地保存、取消恢复、停止在途、队列修订冲突及未知回执。T3 的 promote-to-steer 与 Baton 的 send_now 分开核对。                      |
| **M8 审批、问答与恢复**     | [时间线审批][approvalRow]、[输入区审批][approval]、[多题面板][questions]                                  | [共享交互视图](../packages/session-base/src/views/interaction/)、[会话服务契约](../packages/session-base/src/session-base/session-base.interface.ts) 及对应交互状态                                                                                                                                                                                  | 时间线入口和底部答题区指向同一 interaction。保留未发送普通草稿，多题前进、返回、切会话恢复；另一窗口已回答或请求过期时同步移除可操作状态。归档视图保持只读。                                       |

## 子代理分工与合并顺序

**8 个模块任务，全部使用 T3 Code 的子代理。** 实施时，主会话先用 T3 的 `orchestrator_capabilities` 核对 Codex 的模型与选项，再通过 `delegate_task` 为每个模块创建独立 worktree 的实现任务，指定 `gpt-6.2-sol` 和 `xhigh`（Extra High）。若该环境缺少指定配置，在主会话报告缺项。每个任务携带基线提交、参考图、写入范围、操作脚本和本轮回传要求。主会话负责真实 UI 取样、独立对比和推进决定。

| 波次         | 分派方式                                                                                         | 可进入下一步的条件                                                     |
| ------------ | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| 0 · 基线     | 主代理跑完上述 T3 脚本，在 Baton 两个入口记录同组现状，标明差异、已有能力及能力缺口。            | 每个模块拿到其参考场景、可点击源码、Baton 写入范围、验收动作。         |
| 1 · 大框架   | M1 单独实现。主代理和 M1 约定内容区与输入区的 slot、宽度和滚动归属、会话键、焦点回传及事件接口。 | 两入口能用现有组件联通；产品窗口和窄容器的整体布局先比对通过。         |
| 2 · 一级模块 | M2、M3、M6 从已集成的 M1 基线并行。                                                              | 稳定列表行标识、时间线行插槽、编辑器输入/意图接口与草稿作用域。        |
| 3 · 局部交互 | M4、M5、M7 并行。M4/M5 消费 M3 的行契约；M4/M7 消费 M6 的输入契约。                              | 引用一段回复、展开工具、运行中补充/排队以及保存队列消息能联动。        |
| 4 · 交互整合 | M8 对接已集成的 M3/M7；主代理复跑整页和两个真实入口。                                            | 完整脚本及回归检查通过；能力缺口单列，附所需 daemon 或 provider 条件。 |

每个子任务在基于依赖提交的独立 checkout 上工作，提交中包含实现、适用的测试及 Storybook 场景。交接说明写明实际对照的源文件与截图、目标文件、验证命令和待处理能力。共享文件按负责人合入：页面组合归 M1，时间线列表与容器归 M3，输入控件与编辑器按键归 M6，SessionComposer 动作解析归 M7。M4/M5/M8 通过各自 slot 或回调提供内容；共享导出、协议和跨模块接线由主代理集成，避免多个任务反复改同一文件。

## 每轮回传与主会话决策

“每轮”包括基线、每个模块首次交付、每次返工和合并后的整页检查。同一波并行的模块各自交图。每轮使用独立目录保存证据，保留前一轮的图和结论，方便追踪同一处差异是否已修好。

1. **建立起点。** 第 0 轮由主会话实际操作固定版本的 T3 和当前 Baton，给每个任务一个可重放的参考状态。首次回报即展示 T3 与改动前 Baton 的并排图。
2. **子代理回传。** 每次交付在回复中直接展示本轮并排 PNG（左 T3、右 Baton），附两张同尺寸原图、Baton 被测提交、场景编号和复现步骤。焦点、滚动、队列编辑等状态转换另附动作前后图。固定视口、缩放、主题和数据；尺寸不一致时重新采集。返工沿用原参考图并指明修复了上轮哪一处。
3. **主会话亲自比对。** 打开候选版本，重放本轮的关键动作并截图。以 T3 原图为 reference、主会话复现的 Baton 图为 candidate 运行 `ui-screenshot-compare` 的 `scripts/compare_ui.py`，查看并排图、差异热图、差异框和报告。先检查对用户有影响的局部差异，再结合像素、结构与边缘指标判断。对交互还要核对实际动作结果，例如保存队列项后的轮次数、原草稿和焦点。
4. **主会话回报并决定。** 每次在主会话中展示对比图，附最重要的差异、已验证的交互和一项决定：**继续**（模块通过；同波模块均通过后进入下一波）、**返工**（指定模块、位置、预期行为和复测场景）或**暂停**（说明证据或能力缺口）。下一波由主会话依据本轮结论发起。集成后用合并版本重新出整页对比图，检查跨模块布局和状态联动。

回报标题统一为“第 N 轮 · 模块 · 场景 · 决定”。并排图随回报展示，原图、热图及详细报告保留可打开的路径。图像一致但操作结果不同，记为返工；符合 Baton 规范的有意差异由主会话在图旁注明具体规则。

## 集成后的第二轮全模块复审

M1–M8 首轮集成后，固定集成提交，从两个 Baton 聊天入口重新审查全部八个模块。第二轮的交付包括缺失状态在 Baton 的实现、可以触发该状态的数据和主会话的复验结果。主会话先从固定版本 T3 的路由、视图条件分支、状态联合类型、功能开关、provider 能力判断、浏览器测试与场景脚本建立完整清单。首次交付截图只作为已有证据。产生相同界面和行为的分支可归到同一场景，并记录对应的源条件。

下表是复审起点。逐模块盘点时继续加入代码里发现的分支，以及会改变可见控件、允许动作、焦点、滚动或写入结果的状态组合。

| 模块      | 复审时重点枚举的状态和转换                                                                                                                         |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1 页面   | 加载、空、草稿、活跃、只读、路由不可用与恢复；有无项目、首发转正式会话、切换后返回；窄宽、侧栏和辅助面板开关。                                     |
| M2 列表   | 空列表、搜索无结果、草稿、选中、未读、运行、待处理、结束；分组折叠、键盘焦点、多选、悬停菜单、拖动取消和撤销；流式更新时操作其他行。               |
| M3 时间线 | 首屏、空历史、流式追加、上滚脱离跟随、回到底部、加载旧页及失败恢复；切会话、媒体加载或工具展开时的阅读锚点。                                       |
| M4 正文   | 用户、助手和系统内容的各类正文、代码、链接、引用、附件、缺失资源、超长内容；流式未完成标记、复制反馈、文本选区及返回引用来源。                     |
| M5 活动   | 按事件类型、执行状态和展开状态枚举；特别核对推理、工具输出、计划更新或移除、文件变更、子任务、失败通知，以及活动与最终回复的顺序。                 |
| M6 输入   | 空、聚焦、多行、组合输入、草稿恢复、选区替换；各触发器的有结果、无结果、禁用及关闭，附件处理中和失败，引用、模型和权限控件的能力差异。             |
| M7 命令   | 空输入与有效输入、发送中、运行中补充或排队、停止、回执未知；队列数量和可用动作、编辑保存或取消、编辑过程中队列已经执行、原草稿与焦点恢复。         |
| M8 交互   | 按审批和问答请求的种类与生命周期枚举；多题、多选、自由输入、拒绝、提交中、失败重试、已在别处作答、过期、切会话返回，以及待处理请求与普通草稿并存。 |

每条验收记录填写模块、T3 提交和源码位置、出现条件、触发步骤或 fixture、动作前后结果、Baton 独立对话和智能体聊天的实际结果、修复提交、原图和并排图。只有一处适用时写明入口或能力条件及代码依据。亮暗、窄宽、鼠标、键盘和只读模式按实际影响交叉验证。隐藏、禁用、焦点、请求次数和错误恢复也作为可观察结果。

T3 侧优先用 Chrome 运行真实前端并接上游 devReplay。固定场景由 `apps/server/scripts/dev-replay-agent.ts` 定义，覆盖 `showcase`、`todo-list`、`approval`、`question`、`multi-turn`、`command-output`、`bench-heavy`、`bench-stream`。例如审批等待要采用 `approval-required`，并在请求挂起时发送一条消息才能检查队列编辑。其他分支根据源码补最小 mock。Baton 使用等价输入和事件序列，验证真实组件和服务；需要 daemon 或 provider 的状态另外核验真实契约。

每个模块复审用新的 T3 子任务，沿用 Codex `gpt-6.2-sol / xhigh` 和独立 worktree。主会话合并前亲自重放、看并排图并决定继续或返工。模块报告分别列出已验证、待补实现、待验证及具体协议缺口。协议缺口写明缺少的字段、事件或命令及受影响的交互，保持为未完成项。八个模块均复验后，在最终集成提交上复跑跨模块操作链。

## 视觉复刻和工程验收

- **视觉取样。** 对齐布局层级、信息密度、行间距、主次动作位置、工具收起方式、输入框增高和滚动反馈。沿 [T3 样式入口][style] 追到组件使用的 class/token，结合实机检查最终效果。每个模块提交同主题、同视口、同数据的 T3 与 Baton 对照图，保留原截图和差异说明。
- **Baton 规范。** 按 [AGENTS.md](../AGENTS.md)、[共享组合](../design.md#共享组合) 与架构约束实现。feature 和 app 统一从 `@batonai/ui/components`、`@batonai/ui/icons` 取控件；间距、字号、色彩和阴影选语义 token。若按迁移约定需引入 `@nextop-os/ui-system`，依赖及公开组件适配集中在 `packages/ui`，由统一样式入口加载。新增公共尺寸或控件先补 Storybook，明确亮暗和键盘焦点。服务管理业务状态，纯展示组件接 props；跨 feature 的会话行为归 session-base。
- **视觉通过条件。** 大框架先看侧栏、内容列与输入框边缘和对齐轴，再逐模块看正常、悬停、选中、焦点、禁用、等待、失败状态。同一动作前后对比范围、焦点和可见内容。观察到的视觉差异要么修正，要么标注适用的 Baton 规范与原因。不同字体渲染和动态文本用相同样本复核。
- **行为通过条件。** 左栏打开 A → 发带附件的消息 → 切 B 再返回 → 上滚阅读并展开工具 → 引用正文 → 排队后编辑再取消 → 作答 → 停止并恢复。单次操作只产生一次预期命令；切换后正文、附件、引用与待答请求归属正确。两个聊天入口分别重放；额外验证中文组合输入、归档、断线、轮次结束竞争和队列版本冲突。
- **检查。** 按 [verify-ui](../.agents/skills/verify-ui/SKILL.md) 启动真实 Chromium Storybook，用现有 conversation、队列、工作时间线和 composer stories 做局部对照；在实际桌面路由验收整页。TS 完成后运行 `pnpm format`、`pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm test:boundaries`；共享 UI 改动加 `pnpm test:browser`。若有已设计的后端协议改动，再执行对应 proto 与 Go 检查。
- **能力缺口。** 记录真实 UI 是否可达、触发条件、现有服务端行为及验收所需能力。例如把已排队消息注入运行轮次需要 daemon 与 provider 一致性支持。可先交付能够真实工作的独立动作，缺口继续列在对应模块的清单，直到端到端证据齐全。

[root]: https://github.com/pingdotgg/t3code/blob/4025a2f802d35478d63c15182a70e9ad831ae0e5/apps/web/src/routes/__root.tsx
[route]: https://github.com/pingdotgg/t3code/blob/4025a2f802d35478d63c15182a70e9ad831ae0e5/apps/web/src/routes/_chat.tsx
[style]: https://github.com/pingdotgg/t3code/blob/4025a2f802d35478d63c15182a70e9ad831ae0e5/apps/web/src/index.css
[draft]: https://github.com/pingdotgg/t3code/blob/4025a2f802d35478d63c15182a70e9ad831ae0e5/apps/web/src/composerDraftStore.ts
[layout]: https://github.com/pingdotgg/t3code/blob/4025a2f802d35478d63c15182a70e9ad831ae0e5/apps/web/src/components/AppSidebarLayout.tsx
[routeView]: https://github.com/pingdotgg/t3code/blob/4025a2f802d35478d63c15182a70e9ad831ae0e5/apps/web/src/components/ThreadRouteView.tsx
[chat]: https://github.com/pingdotgg/t3code/blob/4025a2f802d35478d63c15182a70e9ad831ae0e5/apps/web/src/components/ChatView.tsx
[sidebar]: https://github.com/pingdotgg/t3code/blob/4025a2f802d35478d63c15182a70e9ad831ae0e5/apps/web/src/components/Sidebar.tsx
[sideRow]: https://github.com/pingdotgg/t3code/blob/4025a2f802d35478d63c15182a70e9ad831ae0e5/apps/web/src/components/sidebar/SidebarThreadRow.tsx
[sideDraft]: https://github.com/pingdotgg/t3code/blob/4025a2f802d35478d63c15182a70e9ad831ae0e5/apps/web/src/components/sidebar/SidebarDraftBlock.tsx
[shell]: https://github.com/pingdotgg/t3code/blob/4025a2f802d35478d63c15182a70e9ad831ae0e5/apps/web/src/state/entities.ts
[editor]: https://github.com/pingdotgg/t3code/blob/4025a2f802d35478d63c15182a70e9ad831ae0e5/apps/web/src/components/ComposerPromptEditorTiptap.tsx
[markdown]: https://github.com/pingdotgg/t3code/blob/4025a2f802d35478d63c15182a70e9ad831ae0e5/apps/web/src/components/ChatMarkdown.tsx
[dev]: https://github.com/pingdotgg/t3code/blob/4025a2f802d35478d63c15182a70e9ad831ae0e5/docs/operations/00_development.md
[timeline]: https://github.com/pingdotgg/t3code/blob/4025a2f802d35478d63c15182a70e9ad831ae0e5/apps/web/src/components/chat/ThreadTimeline.tsx
[rows]: https://github.com/pingdotgg/t3code/blob/4025a2f802d35478d63c15182a70e9ad831ae0e5/apps/web/src/components/chat/useTimelineRows.ts
[messages]: https://github.com/pingdotgg/t3code/blob/4025a2f802d35478d63c15182a70e9ad831ae0e5/apps/web/src/components/chat/MessagesTimeline.tsx
[follow]: https://github.com/pingdotgg/t3code/blob/4025a2f802d35478d63c15182a70e9ad831ae0e5/apps/web/src/components/chat/useTimelineFollow.ts
[userRow]: https://github.com/pingdotgg/t3code/blob/4025a2f802d35478d63c15182a70e9ad831ae0e5/apps/web/src/components/chat/TimelineUserMessageRow.tsx
[assistant]: https://github.com/pingdotgg/t3code/blob/4025a2f802d35478d63c15182a70e9ad831ae0e5/apps/web/src/components/chat/TimelineAssistantRows.tsx
[cite]: https://github.com/pingdotgg/t3code/blob/4025a2f802d35478d63c15182a70e9ad831ae0e5/apps/web/src/components/chat/AssistantCitationSource.tsx
[work]: https://github.com/pingdotgg/t3code/blob/4025a2f802d35478d63c15182a70e9ad831ae0e5/apps/web/src/components/chat/TimelineWorkGroupRows.tsx
[tool]: https://github.com/pingdotgg/t3code/blob/4025a2f802d35478d63c15182a70e9ad831ae0e5/apps/web/src/components/chat/TimelineWorkEntryRow.tsx
[plan]: https://github.com/pingdotgg/t3code/blob/4025a2f802d35478d63c15182a70e9ad831ae0e5/apps/web/src/components/chat/ProposedPlanCard.tsx
[composer]: https://github.com/pingdotgg/t3code/blob/4025a2f802d35478d63c15182a70e9ad831ae0e5/apps/web/src/components/chat/ChatComposer.tsx
[keys]: https://github.com/pingdotgg/t3code/blob/4025a2f802d35478d63c15182a70e9ad831ae0e5/apps/web/src/components/chat/composerCommandKey.ts
[menu]: https://github.com/pingdotgg/t3code/blob/4025a2f802d35478d63c15182a70e9ad831ae0e5/apps/web/src/components/chat/ComposerCommandMenu.tsx
[send]: https://github.com/pingdotgg/t3code/blob/4025a2f802d35478d63c15182a70e9ad831ae0e5/apps/web/src/components/chat/useComposerSend.ts
[primary]: https://github.com/pingdotgg/t3code/blob/4025a2f802d35478d63c15182a70e9ad831ae0e5/apps/web/src/components/chat/ComposerPrimaryActions.tsx
[queue]: https://github.com/pingdotgg/t3code/blob/4025a2f802d35478d63c15182a70e9ad831ae0e5/apps/web/src/components/chat/QueuedRunsControl.tsx
[queueEdit]: https://github.com/pingdotgg/t3code/blob/4025a2f802d35478d63c15182a70e9ad831ae0e5/apps/web/src/components/chat/useQueuedRunEdit.ts
[approvalRow]: https://github.com/pingdotgg/t3code/blob/4025a2f802d35478d63c15182a70e9ad831ae0e5/apps/web/src/components/chat/TimelinePendingApprovalRow.tsx
[approval]: https://github.com/pingdotgg/t3code/blob/4025a2f802d35478d63c15182a70e9ad831ae0e5/apps/web/src/components/chat/ComposerPendingApprovalActions.tsx
[questions]: https://github.com/pingdotgg/t3code/blob/4025a2f802d35478d63c15182a70e9ad831ae0e5/apps/web/src/components/chat/ComposerPendingUserInputPanel.tsx
