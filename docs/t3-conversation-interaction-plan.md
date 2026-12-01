# Agent 对话流与输入框交互对齐方案

建议先交付一条完整路径：**发出消息 → 阅读流式回复 → 运行中补充或排队 → 回答 Agent → 回到自己的草稿**。这条路径同时覆盖从智能体详情打开的聊天和独立对话页。第一批可以沿用现有 daemon 协议。历史回滚、带来源的跨会话引用、把已排队消息注入当前轮次，各自需要单独处理数据一致性。

对照基线为 BatonAI 远端 main 的 `e5eb95809232ff885f08ddf964b8f65d73d5973e` 与 T3 Code main 的 `eca5cb0c0f51c33faeb75d7fc7115729a7f20e28`。参考 T3 桌面使用的 Web 聊天实现。下文的现状来自源码和测试定义，验收项用于后续实机验证。[T3 聊天入口][T3Chat] · [BatonAI 共享交互规范](../design.md#流式输出)

## 两个实际入口

| 用户从哪里进入 | 当前组装与数据路径 | 实施落点 |
| --- | --- | --- |
| 智能体详情 → 新对话 / 已有聊天 | 新建页选择目录，以 `agent-chat-new:<agentId>` 保存输入。首发先创建 session，再把输入交给新 session。聊天页以 `agent-session:<id>` 打开共享时间线，`DelegationComposer → SessionComposer` 提供输入和「派给」候选。Agent 或聊天归档后进入只读。 | 本次主验收入口。使用 agent 自己的会话服务；目录、模型、分叉、文件浏览等能力逐项看该入口是否提供。[新建页](../packages/features/agent/src/views/chat/agent-new-chat-page.tsx) · [聊天页](../packages/features/agent/src/views/chat/agent-chat-page.tsx) · [创建及首发](../packages/features/agent/src/agent/impl/agent-chat-manager.ts) |
| 独立对话 → 对话详情 | 新建草稿直接组装 ConversationComposer；已有对话走 `AgentMessageComposer → SessionComposer`，以 `conversation:<id>` 挂载共享时间线。feature 另接引用、目录、模型、用量、历史导航、分叉、文件变更及旁支。 | 共用同一套按键、队列编辑与流式阅读行为。保留本入口专属操作。已有对话里 SessionComposer 会覆盖传入的主次按钮、内容、附件及编辑状态，单改外层按钮无法覆盖真实发送路径。[组装](../packages/features/agent-conversation/src/views/composer/agent-message-composer.tsx) · [共享输入框](../packages/session-base/src/views/composer/session-composer.tsx) |

**读写顺序。** 编辑器处理选区、候选和组合输入 → 共享输入框根据当前场景发出一次意图 → 所属 service 捕获草稿和附件 → 会话命令调用当前 source → daemon 返回消息或队列 → 快照和按序事件更新 model → 时间线按 ID 渲染。读历史经过同一 source 的分页和事件补拉。T3 的对应结构是 thread → run → timeline entries，以及绑定 thread 的 composer draft。BatonAI 对应使用 session key → turn → message/item/interaction；队列以 submission 标识。沿用这组词和服务边界。[智能体 source](../packages/features/agent/src/agent/impl/agent-session-source.ts) · [独立对话 source](../packages/features/agent-conversation/src/agent-conversation/impl/conversation-session-source.ts) · [共享命令](../packages/session-base/src/session-base/impl/session-command-manager.ts) · [T3 时间线投影][T3Timeline]

## 用户在对话流中能做什么

| 场景 | T3 的交互 | BatonAI 的现状与目标 |
| --- | --- | --- |
| 发出第一条、等待回复 | 草稿聊天可以先显示本地消息；正式投影接管后继续显示同一段对话。 | 复用 pending 消息与服务端消息核对。首次创建、正常发送、排队必须给出不同反馈。创建已成功而首发失败时，应在同一个 session 恢复原内容；两入口分别验证。 |
| 阅读生成中的回复 | 消息正文按增量更新；工具、推理和最终回答分别呈现。新一轮可建立滚动锚点，用户浏览历史时释放跟随。 | 复用按回合虚拟化、稳定行 ID 和现有分块 Markdown。用户停在底部时跟随；主动上滚、定位或展开历史时保持所读内容；点「回到最新」恢复。新消息、图片测高和展开工具都不得抢编辑器焦点。 |
| 查看 Agent 做了什么 | 展开工作组，再查看单条工具、命令输出或推理。失败项可定位。 | 保留成功回合默认收起中间活动、最终答复可见的规则。运行中显示当前步骤；工具失败行提供原因及已有详情，完成状态不能把用户手动展开的一项收走。按能力打开文件或 diff；派发的子任务继续用现有卡片和运行条。 |
| 浏览代码、附件与引用 | 复制代码、打开路径或附件预览；用户消息可展开长文，助手回复有复制、回复及分叉入口。 | 消息全文复制、选区复制和代码块复制各作用于自己的范围。长文折叠后可用键盘展开；文件、图片按当前会话的资源权限打开，加载失败留在原位置。独立对话沿用变更侧栏，智能体聊天只展示有处理器的入口。 |
| 回复某段文字 | 选中助手文字后 Cite，可给引用写评论、跳回来源；整条回复也可从页脚发起。 | 独立页已有选区引用，当前回调只传 text，发送后依靠前导引用文本展示；智能体聊天页只挂载基础时间线。先为两入口补齐「选区 → 引用预览 → 输入回复 → 移除/发送」，保留已有草稿及焦点。精确跳回、多个引用、逐条评论放第二批，需能识别来源会话、消息和选段。 |
| 处理授权与多题问答 | 授权在活动行和输入区可达；问答按题切换，最后提交；切走再回来可恢复题号和答案。T3 另有「发消息改向」时处理待授权的路径。 | 现有审批区复用 interaction；问答已有选项、自由文本、多选、上一步和提交，题号与答案存在组件本地。两处操作共用同一 interaction ID，在途禁用；普通消息与授权决定分开操作。普通题的未提交答案按 session + interaction 暂存，秘密答案仅在本次作答时保留。 |
| 查找旧消息 | 小地图定位轮次，页内查找支持命中导航和高亮。 | 复用右侧刻度、历史分页、返回最新。独立页已有回合目录查询；智能体 source 只有历史翻页。先支持已加载正文的上一处/下一处及命中计数，标出查找范围。需要搜索未加载正文时单独设计检索契约，避免把回合标题命中当成全文结果。 |
| 停止、失败与恢复 | 停止有在途态；没有可提交内容时可按条件显示恢复；旧操作落地时保护刚刚替换的按钮。 | 停止绑定当前 turn，一次点击只请求一次；等待事件确认后保留已生成内容。队列暂停时提供「恢复队列」。发送失败就近重试；结果未知进入核对。区分「再发一次」「恢复队列」和恢复 provider 上下文。 |
| 从历史继续 | 助手回复可 fork；用户消息下 Edit from here 可回退历史、回填输入，并可按 checkpoint 能力选择恢复文件。 | 独立页已支持从完成回合分叉。智能体 session 协议没有同等 fork；首期对它提供「复制到输入框」或历史召回。原地回退涉及 provider 历史、后续轮次及文件，单列后端项目。 |
| 计划与系统事件 | 提议的计划有独立卡片、展开、复制、保存等操作；压缩和新会话有分隔。 | 现有 compaction 行可直接沿用。普通 Markdown 计划先支持复制和引用。执行计划、另存工作区及建立新 provider session 仅在有对应结构化事件、命令和权限时提供。 |

参考实现：[T3 活动分组][T3Work] · [助手操作][T3Assistant] · [历史回退][T3Rewind] · [计划卡片][T3Plan] · [滚动跟随][T3Follow] · [BatonAI 时间线](../packages/session-base/src/views/transcript/conversation-transcript.tsx) · [视口与锚点](../packages/ui/src/components/conversation-transcript/use-conversation-viewport.ts) · [选区操作](../packages/ui/src/components/conversation-transcript/conversation-selection.tsx) · [问答](../packages/session-base/src/views/interaction/conversation-questions.tsx)

## 输入框如何响应

| 状态或操作 | 建议的可见反馈与行为 | 现状 / 前置条件 |
| --- | --- | --- |
| 普通编辑 | 提供 T3 的三种提交方式：Enter 发送、单行 Enter / 多行需组合键、始终 ⌘/Ctrl+Enter。提示随设置和平台更新。Enter 发送模式用 Shift+Enter 换行。 | T3 默认 Enter；BatonAI 共享表单当前为组合键。建议新会话用户默认 T3 模式，有历史使用记录的桌面配置保留旧习惯。若无法可靠识别，已有 profile 统一保留组合键。范围只覆盖聊天输入框。 |
| 输入法、候选和焦点 | 中文候选确认只上屏；长按不重复提交。候选打开时 ↑↓ 选项，Enter/Tab 确认适用候选，Esc 先收菜单。焦点在问题、代码编辑或设置面板时，由当前控件优先处理。关闭浮层回到原光标。 | 共享 Lexical 编辑器和外层 fieldset 都处理键盘，需统一消费顺序，保留事件已消费、isComposing、229、repeat 防护。改共享 MessageComposer 时通过调用方选择行为，兼容评论等调用者。 |
| 空闲 / 有效输入 | 空输入禁用发送；文本、附件、引用按当前 source 的可提交规则计算。鼠标、主快捷键调用同一意图。创建或保存中禁重复；新输入独立于已发快照。 | 沿用 canSend、stage、pending 及持久化草稿；新建智能体聊天还要求工作目录。归档页保留阅读、复制，隐藏或禁用写入入口及快捷键。 |
| 运行中 / 输入为空 | 主操作显示停止，输入仍可编辑。重复停止不得误触下一状态的恢复或发送。 | 两入口已有 stop。中断和轮次结束之间可能有延迟，以本轮状态更新为准。 |
| 运行中 / 输入有效 | 按偏好显示「补充到当前轮」或「排到下一轮」，保留单独停止按钮。悬停/聚焦显示反向动作和快捷键：Enter 发送模式用 ⌘/Ctrl+Enter 反选；组合键发送模式用加 Shift 的组合键。 | T3 默认 steer；BatonAI 默认 send 经 Submit，可在运行中入队。建议只有 provider 和当前 payload 都能 steer 时才启用该默认；引用、设置覆盖或派发指令无法完整表达时显示排队/专用提交。 |
| 编辑待发消息 | 点击队列项编辑或在编辑器起始处 Alt/Option+↑ 载入最近待发项。条目原位标记；主动作改「保存」，Esc 取消；结束后恢复原草稿。此时输入的斜杠文本按队列项正文保存。 | 复用现有 replace、revision、编辑备份及拖排/上移/下移。检查智能体入口的编辑行状态与焦点：它使用默认队列行，页面没有向时间线传入与输入框共享的 editorRef；独立页有专用 slot。 |
| 正在答题 | 展示题号、可选项或自由文本，Enter 前进或提交；未答时停留。完成、过期或取消后恢复先前普通草稿。审批的允许、拒绝等动作以 provider 返回的选项为准。 | 答案走 answer。普通草稿和问答草稿隔离；保存队列编辑、答题、普通发送应互斥。审批到达时若用户正在打字，展示入口并保留焦点。 |
| 上传、粘贴、拖入 | 三种附件入口共用上传；显示名称、预览、进度或失败原因。上传未完成阻止发送，移除后可继续。大文本折为可恢复附件；普通文本、路径和图片分别处理。 | BatonAI 共享 manager 以去空白后长度 ≥5000 或超过 1000 行折叠；T3 有 32 KiB 和消息长度条件。首期沿用 BatonAI 限制与文件服务，只对齐用户可见反馈。已发送和草稿共用可用预览能力。 |
| 行内引用与命令 | 光标处触发并替换命中的 token，选择后继续输入。路径搜索提供加载、空、失败状态；迟到结果按会话与关键词丢弃。T3 的 @ 可引用路径、线程或模型，$ 选技能，# 选 PR，/ 选命令。 | 智能体入口 @ 已用于「派给」；独立页有文件、对话、技能及条件式派发。文件候选来自已加载的目录，不能宣称全仓搜索。按类别显示来源；只有选择「派给」才改变派发目标。独立页 /clear 清编辑文本，T3 /clear 新开 provider session，须用不同说明并保留旧命令含义。 |
| 历史、富文本、草稿暂存 | 空输入且光标在视觉首行时 ↑ 召回本会话上一条用户输入，↓ 前进；编辑后结束浏览。附件草稿、多题问答和打开的候选优先。第二批增加草稿暂存/恢复、Markdown 列表和代码块编辑、缩进与撤销。 | T3 召回能恢复部分带记录的 mention；BatonAI 先恢复可表示的文字与有效引用，附件不自动重传。保留已有 Lexical 和草稿服务。T3 的 Tiptap、浏览器存储结构和附件有效期均无需移植。 |
| 模型、权限与上下文 | 模型/推理强度按 provider 能力呈现，权限变更有保存反馈，用量仅显示已报告值。窄宽度把低频设置收到菜单，发送/停止和当前动作仍可达。 | 独立会话已有模型选项、权限和用量展示。智能体页从智能体配置和 session 契约取值；派发提及某个目标与切换当前模型须有不同效果和文案。 |
| 扩展操作 | T3 另有后台发送并开新线程、Tab 接受建议、语音听写、终端/评审批注、工作树及多环境上下文。 | 作为后续能力清单：后台发送依赖路由和草稿归属；建议需要生成服务；听写需要采集和转写；终端/评审需要可读取的来源及定位。优先级低于上述桌面主路径。 |

参考实现：[T3 默认设置][T3Settings] · [按键意图][T3Keys] · [编辑器按键优先级][T3Menu] · [运行中动作][T3Dispatch] · [主操作按钮][T3Actions] · [队列交互][T3Queue] · [用户操作手册][T3Guide] · [BatonAI 提交快捷键](../packages/ui/src/components/message-composer/composer-surface-utils.ts) · [编辑器命令](../packages/ui/src/components/conversation-composer/composer-editor-commands.ts) · [派发输入框](../packages/delegation-base/src/views/delegation-composer.tsx) · [候选来源](../packages/features/agent-conversation/src/views/composer/use-conversation-reference-options.ts)

## 协议与异常路径

| 意图 | 智能体聊天 | 独立对话 | 对齐约束 |
| --- | --- | --- | --- |
| 普通提交 | AgentSessionService.Submit，agent_id + agent_session_id | AgentConversationService.Submit，conversation_id | 两者已有 item、client_request_id。沿用提交快照与原请求标识做核对。独立对话 source 接入持久化 outbox，智能体 source 没有接入同一组 outbox 回调；智能体跨重启恢复须单独补接并验证。 |
| 补充 / 停止 | SteerSession / Interrupt | Steer / InterruptTurn | 现有共享 steer 路径投影 text、files、paths。仅「已无运行轮次」按现有规则转普通提交；超时或结果未知不自动重新 steer。停止后等待事件，不提前启动下一轮。 |
| 队列管理 | GetQueue / UpdateQueue | GetQueue / UpdateQueue | 原位编辑传 replace、submission_id、revision、完整 item；重排传完整 submission_ids；send_now 带 expected_turn_id。版本冲突重新读取队列并保留正在编辑的内容。 |
| 回答交互 | AnswerSessionInteraction | AnswerInteraction | 按 interaction_id 提交对应答案。返回体使用 code、msg、trace_id、data。重复点击、另一窗口已回答和过期请求都要有确定的终态。 |
| 历史与分叉 | GetSession / ListSessionTurns / ListSessionEvents | GetConversation / ListTurns / ListEvents，另有 GetTurnNavigation / ForkConversation | UI 按实际 source 能力展示。事件缺口走现有补拉；切换会话后迟到响应只归原会话。 |

**最容易做错的动作是队列里的「立即发送」。** BatonAI 的 send_now 会校验观察到的 turn；若正在运行，会先请求 Interrupt，再优先派发该排队项。T3 还支持把已排队项直接送入当前轮。两者在时间线上会生成不同结果。第一批保留 BatonAI 行为，运行时明确标为「中断并优先发送」。如要补齐 T3 行为，应由 daemon 原子处理队列项领取、steer 结果核对和失败恢复；用前端先移除再 steer 会丢消息，用先 steer 再移除会重复执行。[优先派发实现](../daemon/internal/infra/agentrun/agentrunimpl/queue-priority.go) · [智能体协议](../proto/batonai/daemon/v1/agent_session.proto) · [独立对话协议](../proto/batonai/daemon/v1/agent_conversation.proto)

### 已核对的 provider 边界

运行中补充有三种已确认的适配行为。Codex 调用 `turn/steer` 并传 `expectedTurnId`；Claude 在运行时向同一个连接写入 user 消息；Antigravity ACP 在当前实现中返回错误。共享 session model 里的 steer 标识仅由 source 是否提供该方法推导，因此它本身不足以决定某个 provider 是否应该显示「补充到当前轮」。验收时分别选择这三个 provider，核对可见动作和消息最终归属的 turn。[Codex](../daemon/internal/infra/agentrun/agentrunimpl/codex/codex.go) · [Claude](../daemon/internal/infra/agentrun/agentrunimpl/claude/conn.go) · [Antigravity](../daemon/internal/infra/agentrun/agentrunimpl/antigravity/conn.go) · [能力计算](../packages/session-base/src/session-base/impl/session-manager.ts)

现有 daemon 的 Steer 先向运行中的 provider 送达，再在本地写入消息。两步之间若进程退出，单靠本地队列事务无法证明 provider 是否收到。设计「将队列项补充到当前轮」时，需要把源 submission 与目标 turn 一起登记，对送达结果未知的请求保留核对状态，并验证不会自动重发。T3 队列组件也区分 resume 与 promote；promote 携带 queuedRunId 和 targetRunId。[daemon 送达与落库](../daemon/internal/infra/agentrun/agentrunimpl/session-commands.go) · [T3 队列动作][T3Queue]

## 实施顺序与验收

| 批次 | 修改位置与交付 | 退出条件 |
| --- | --- | --- |
| 1A · 一致的发送行为 | 在 session-base 统一解析普通发送、运行中补充/排队、保存队列编辑、停止。feature 提供能力、偏好和派发处理；共享 UI 接收已解析的动作。同步更新 design.md 的运行中按钮与聊天快捷键说明。 | 两入口、两种平台修饰键、三种发送偏好逐一验证。中文输入法确认、多行、长按、按钮双击、含引用和仅附件草稿均只触发预期操作。验证从普通编辑切到队列编辑再取消后，原草稿及其附件完整。 |
| 1B · 阅读、引用与待办交互 | 在共享 transcript、interaction、composer 补足引用到草稿、问答恢复、队列行编辑态、面板和输入框之间的焦点。沿用现有共享控件、图标、语义 token 及插槽，把能力差异留给各 source。 | 一边流式输出一边上滚、展开命令、选区引用，位置稳定。切会话再返回仍能继续普通问答；另一窗口答完则操作入口失效。归档页无法从按钮或快捷键写入。覆盖长对话、窄输入区和键盘可达性。 |
| 2 · 提高编辑与回看效率 | 历史召回、草稿暂存、富文本键盘、已加载消息查找、来源定位。来源引用先定义向后兼容的草稿表示，旧纯文本引用仍可编辑；跨设备回跳和已发引用持久化须先明确服务端字段。 | 召回后修改不影响历史；切换会话不会把 A 的引用插进 B。来源被归档、移除或位于旧页时能定位或显示可读降级。粘贴、撤销和恢复后序列化内容一致。 |
| 3 · 协议项目 | 分别设计已排队消息的原子 steer、智能体分叉/历史回退、全文检索、provider 新会话和结构化计划执行；按需求逐项评审。 | 对每项给出 provider 能力矩阵、并发与重复提交处理、断线恢复及端到端测试后，再开放操作入口。文件回退须展示受影响范围、确认和共享工作目录限制。 |

**最小联调剧本。** 在智能体详情新建聊天并选目录，发送带附件的 A → A 生成时输入 B，切换补充和排队 → 编辑等待项并在输入框另有草稿时取消 → 上滚并展开 A 的工具输出 → 回答两道问题，中途切走一次 → 停止并恢复队列。再用独立对话跑同一流程，追加引用、分叉和变更预览。额外注入「点击与轮次结束并发」「更新前队列 revision 已变化」「首发已受理但回执丢失」三种时序；核对消息条数、草稿归属、turn ID、队列顺序及焦点。

实现后的自动化优先复用 [共享输入测试](../packages/ui/src/components/message-composer/message-composer.test.tsx)、[视口测试](../packages/ui/src/components/conversation-transcript/conversation-viewport.test.tsx)、[共享命令测试](../packages/session-base/src/session-base/impl/session-command-manager.test.ts)、[智能体首发测试](../packages/features/agent/src/agent/impl/agent-chat-manager.test.ts) 和 [队列编辑测试](../packages/features/agent-conversation/src/composer/impl/composer-queue-edit.test.ts)。共享 UI 用 Storybook Chromium 验证，再用真实 Electron 中文输入法走主路径。TS 改动按项目运行 `pnpm format`、`pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm test:boundaries`；进入协议批次后补 `pnpm gen:proto`、`pnpm breaking:proto`、`make check`。本次交付为源码对照与实施方案。

[T3Chat]: https://github.com/pingdotgg/t3code/blob/eca5cb0c0f51c33faeb75d7fc7115729a7f20e28/apps/web/src/components/ChatView.tsx
[T3Timeline]: https://github.com/pingdotgg/t3code/blob/eca5cb0c0f51c33faeb75d7fc7115729a7f20e28/apps/web/src/components/chat/ThreadTimeline.tsx
[T3Work]: https://github.com/pingdotgg/t3code/blob/eca5cb0c0f51c33faeb75d7fc7115729a7f20e28/apps/web/src/components/chat/TimelineWorkGroupRows.tsx
[T3Assistant]: https://github.com/pingdotgg/t3code/blob/eca5cb0c0f51c33faeb75d7fc7115729a7f20e28/apps/web/src/components/chat/TimelineAssistantRows.tsx
[T3Rewind]: https://github.com/pingdotgg/t3code/blob/eca5cb0c0f51c33faeb75d7fc7115729a7f20e28/apps/web/src/components/chat/useTimelineRewind.ts
[T3Plan]: https://github.com/pingdotgg/t3code/blob/eca5cb0c0f51c33faeb75d7fc7115729a7f20e28/apps/web/src/components/chat/ProposedPlanCard.tsx
[T3Follow]: https://github.com/pingdotgg/t3code/blob/eca5cb0c0f51c33faeb75d7fc7115729a7f20e28/apps/web/src/components/chat/useTimelineFollow.ts
[T3Settings]: https://github.com/pingdotgg/t3code/blob/eca5cb0c0f51c33faeb75d7fc7115729a7f20e28/packages/contracts/src/settings.ts
[T3Keys]: https://github.com/pingdotgg/t3code/blob/eca5cb0c0f51c33faeb75d7fc7115729a7f20e28/apps/web/src/composer-logic.ts
[T3Menu]: https://github.com/pingdotgg/t3code/blob/eca5cb0c0f51c33faeb75d7fc7115729a7f20e28/apps/web/src/components/chat/composerCommandKey.ts
[T3Dispatch]: https://github.com/pingdotgg/t3code/blob/eca5cb0c0f51c33faeb75d7fc7115729a7f20e28/packages/client-runtime/src/state/composerDispatch.ts
[T3Actions]: https://github.com/pingdotgg/t3code/blob/eca5cb0c0f51c33faeb75d7fc7115729a7f20e28/apps/web/src/components/chat/ComposerPrimaryActions.tsx
[T3Queue]: https://github.com/pingdotgg/t3code/blob/eca5cb0c0f51c33faeb75d7fc7115729a7f20e28/apps/web/src/components/chat/QueuedRunsControl.tsx
[T3Guide]: https://github.com/pingdotgg/t3code/blob/eca5cb0c0f51c33faeb75d7fc7115729a7f20e28/docs/user/composer.md
