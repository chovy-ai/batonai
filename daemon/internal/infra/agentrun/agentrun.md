# Agent 词汇

[agentrun.go](agentrun.go) 定义 provider 中性的会话契约。调用方通过 `Service` 管理持久化会话。运行时通过 `Sink` 把 provider 事件按顺序交给本模块。

| 词                 | 含义                                                          | 定义                                                                                        |
| ------------------ | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `provider`         | 会话运行的 Claude Code、Codex、Antigravity 或开发用脚本实现。 | `Provider`、`ProviderClaude`、`ProviderCodex`、`ProviderAntigravity`、`ProviderScripted`    |
| `permission_mode`  | 权限档位 `default`、`auto` 或 `full_access`。                 | `PermissionMode`、`PermissionModeDefault`、`PermissionModeAuto`、`PermissionModeFullAccess` |
| `reasoning_effort` | 选定模型支持的推理强度。                                      | `Spec.ReasoningEffort`、`Model.ReasoningEfforts`、`ReasoningEffort`                         |
| `native_ref`       | adapter 提供的原生会话引用，由本模块原样保存和回传。          | `Spec.NativeRef`、`Event.NativeRef`                                                         |
| `turn_ref`         | adapter 提供的原生轮次引用，可作为 fork 的边界。              | `Event.TurnRef`、`ForkSpec.SourceTurnRef`                                                   |
| `cwd`              | agent 或执行命令的工作目录。                                  | `Spec.Cwd`、`Item.Cwd`、`Approval.Cwd`                                                      |

## 启动配置

`CreateInput.Home` 指定不可变的 provider 配置目录。空值使用本机默认目录。调用方发送每一轮时提供当前 `Launch`，包括指令、环境变量、额外参数、MCP 和技能。处于活跃轮次的 session 拒绝 `Send` 并返回 `ErrBusy`（`202015`）。agentrun 发现启动配置变更时先关闭旧连接，再以同一个 `native_ref` 恢复。没有提供 `Launch` 时使用 session 保存的指令。

Claude Code 恢复时会复用首次请求记录的系统提示快照。带 `Home` 或 `Launch` 的会话在 CLI 支持时用 `--system-prompt-snapshot off` 重新生成提示。适配器缓存 `--help` 的检测结果，旧版不支持时记录原因并沿用原有行为。

Codex 的恢复和 fork 会保留旧的 developer 消息。指令变更时，适配器通过 `thread/inject_items` 追加一条 developer 消息替换旧指令，清空时追加撤销旧指令的消息。成功后用 `session.updated` 保存带指令摘要的 `native_ref`，指令相同的恢复不再追加。旧引用缺摘要时，带 `Home`、`Launch` 或非空指令的会话补写一次。按指定轮次 fork 时也会重申指令，因为源引用的摘要可能晚于该轮次。追加失败会终止本次打开。

`ValidateLaunch` 校验参数和环境变量是否使用保留项，`RuntimeSkills` 返回本机技能的名称、说明和 `SKILL.md` 路径。适配器在按 HOME 串行的启动流程中继承白名单配置并同步技能。技能链接以原子替换生效，旧版本保留到这个 HOME 下没有存活的 provider 进程。每个指定 HOME 的 Codex session 有独占的 app-server，随空闲连接一起回收。普通 Codex 对话共享 app-server。

`Context` 随 `Text` 送到模型。agentrun 的消息和事件只记录 `Text`。`Steer` 拒绝附带 `Launch` 或 `Context` 的请求。详见 [架构文档 §9.3.26](../../../../docs/architecture.md#9326-智能体第一批2026-11-22-确认)。

## 事件

| 事件                    | 含义                                    | 常量                                         |
| ----------------------- | --------------------------------------- | -------------------------------------------- |
| `session.updated`       | 原生会话引用已知或发生变化。            | `EventSessionUpdated`                        |
| `session.failed`        | 会话进程意外退出或 fork 失败。          | `EventSessionFailed`                         |
| `turn.started`          | 一轮开始运行。                          | `EventTurnStarted`                           |
| `turn.completed`        | 一轮结束，`TurnStatus` 给出结果。       | `EventTurnCompleted`                         |
| `item.started`          | 条目开始，携带此时已知的字段。          | `EventItemStarted`                           |
| `item.delta`            | 向条目的 `text` 或 `output` 追加文字。  | `EventItemDelta`、`DeltaText`、`DeltaOutput` |
| `item.updated`          | 命令或工具正在运行，携带 `elapsed_ms`。 | `EventItemUpdated`                           |
| `item.completed`        | 条目结束，携带完整的最终内容。          | `EventItemCompleted`                         |
| `interaction.requested` | 等待用户回应一项授权或提问。            | `EventInteractionRequested`                  |
| `interaction.resolved`  | 交互收到了回应或被 provider 撤回。      | `EventInteractionResolved`                   |

调用方在事务中使用 `Send` 写入用户消息、轮次和事件，提交并发布后再执行 `Followup`，以便按 `session/<id>` 排队发出。发出失败仍会收尾已经受理的轮次。

调用方主动发起的写操作返回本次事件。运行时回调、异步收尾及 steer 在写入事务末尾调用 session 所属种类的 `Observer`。观察者可以在同一事务中更新自己的资源，或通过 `Submit` 提交业务叫醒输入。观察者失败时回滚本批写入；本模块再尝试把当前轮次标成失败。

`Answer`、`Interrupt`、`Delete` 返回的 `Followup` 在提交后执行，送达错误交回调用方。`Recover` 加入调用方的启动恢复事务，清理旧句柄、结束正在运行的轮次并将未回答的交互标为 detached。

`TurnStatus` 由 `TurnRunning`、`TurnCompleted`、`TurnFailed` 和 `TurnInterrupted` 定义。它们依次表示进行中、成功结束、失败和中途打断。

`InteractionKind` 用 `InteractionApproval` 表示授权，用 `InteractionQuestion` 表示提问。交互开始于 `InteractionPending`。授权回应使用 `InteractionApproved` 或 `InteractionDeclined`，提问回应使用 `InteractionAnswered` 或 `InteractionCancelled`。provider 撤回时使用 `InteractionCancelled`。授权范围由 `ScopeOnce` 和 `ScopeSession` 定义。

真实 adapter 通过注入的 ID 生成器分配条目 ID 和交互 ID。Codex 的条目引用和 Claude 的工具及控制请求引用在 adapter 内关联。脚本化实现使用场景中指定的标识。

## 条目

`Item` 以平铺 JSON 表示条目。`item_id` 是条目标识，`kind` 是类型，`status` 是进度。`parent_item_id` 预留给派生条目。`error` 是预留的业务失败信息，通过 `ItemErrorData` 表示为 `{code, msg}`。

| 类型              | 字段与含义                                                                                                                                                                                                                  | 常量                 |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| `assistant_text`  | `text` 是 agent 输出的文字，开始时可以为空。                                                                                                                                                                                | `ItemAssistantText`  |
| `reasoning`       | `text` 是推理文字，开始时可以为空。                                                                                                                                                                                         | `ItemReasoning`      |
| `command`         | `command` 是命令内容，`cwd` 是工作目录，`output` 是文本输出，`exit_code` 是退出码，`duration_ms` 是总耗时，`elapsed_ms` 是已耗时。可带原始 `input`、结构化 `result`、文件列表 `changes` 和不完整标记 `changes_incomplete`。 | `ItemCommand`        |
| `file_change`     | `changes` 列出文件改动，开始时可以是空列表。                                                                                                                                                                                | `ItemFileChange`     |
| `tool_call`       | `tool` 是工具名，`server` 是 MCP 服务名，`input` 是原始参数，`output` 是文本结果，`result` 是结构化结果，`elapsed_ms` 是已耗时。                                                                                            | `ItemToolCall`       |
| `image`           | `mime_type` 标注图片格式，`file_id` 由 agentrun 存储图片后填写。内存中的 `ImageData` 不写进 JSON。                                                                                                                          | `ItemImage`          |
| `compaction`      | 预留给压缩条目。                                                                                                                                                                                                            | `ItemCompaction`     |
| `background_task` | 预留给后台任务条目。                                                                                                                                                                                                        | `ItemBackgroundTask` |
| `delegation`      | 父 session 里委派出的子 session 的入口。`text` 是标题，`session_id` 是子 session，`owner` 是子 session 的 owner，`provider` 是它的 provider，结束时 `error` 是原因。由 agentrun 写入，不来自 provider。                     | `ItemDelegation`     |
| `error`           | 预留给 biz 创建的失败条目。                                                                                                                                                                                                 | `ItemError`          |

`ItemStatus` 由 `ItemInProgress`、`ItemCompleted`、`ItemFailed`、`ItemCancelled` 和 `ItemDeclined` 定义，分别表示进行中、成功完成、失败、取消、用户拒绝。真实 adapter 暂不产出取消状态和预留类型。

`FileEdit` 的 `path` 是改动文件，`kind` 通过 `FileAdd`、`FileDelete`、`FileUpdate`、`FileMove` 区分新增、删除、修改、移动。`move_path` 是移动目标，`diff` 是 provider 给出的补丁。

`Delta` 通过 `item_id` 定位条目，`field` 通过 `DeltaText` 和 `DeltaOutput` 定位字段，`text` 是要追加的片段。相同条目和字段的连续增量可合并。

## 子 session

session 的 `kind` 由 `SessionKind` 定义：`main` 是普通 session，`delegation` 是 BatonAI 发起的子 session，`subagent` 是保留的 Provider 原生子 session 取值，当前不写入。子 session 带 `parent_session_id` 和 `parent_item_id`：后者指向父 session 里的入口条目。父 session 删除时子 session 级联删除，只有一层。普通对话的 `Launch.DisableNativeSubagents` 由 adapter 转为 Provider 配置。设计见架构文档 9.3.27。

`CreateChild` 在调用方事务里创建子 session，要求父 session 为 main、有进行中的轮次且未请求中断。父会话写完成态、final 的 `item.completed`，仅作为不可变入口；事件经父 owner 的 `OnEvents` 交付。`AddChildEntry` 为继续发送新增同类入口。任务状态、轮次绑定和唤醒由 `modules/delegation` 维护，不再有 running_delegations 或 SettleDelegations。

`Interrupt` 只停止指定会话；`StopBackgroundTasks` 只停 provider 后台任务。`CancelChild(parentID,childID,turnID)` 验证父子关系与当前活动轮，记录 `202016 agent_cancelled_by_parent` 并返回提交后停止动作，不会取消用户的其他轮次。删除主会话之前由委派模块经所属模块删除业务记录和子 session，不能仅依赖外键级联。

`SessionInput.Kind` 原样存进 `message.kind`，写进 `message.created`。取值由使用方定义，agentrun 不解释。

## Managed MCP inheritance

Managed homes read the Provider's global MCP catalog before each launch fingerprint is computed. Managed definitions override inherited names without field merging; `batonai_memory`, `batonai_issue` and `batonai_delegation` remain daemon-owned. Ordinary conversations keep native discovery. Native options stay in `MCPServer.NativeConfig`; public catalog responses only contain connection summaries. Claude passes native entries in its explicit MCP configuration, Codex writes them to the managed TOML, and Antigravity writes native entries to `config/mcp_config.json` while sending managed entries over ACP. Reads happen outside write transactions. A configuration read failure fails launch rather than silently dropping inherited tools.

## 可选提交队列（2026-11-29）

归属方通过 `Prepare(ownerKind, TurnPreparer)` 登记只读回调后，可以使用 `Submit`、`UpdateQueue`、`TakeQueued`、`HoldQueue`。未登记的归属类型写入返回 `ErrInvalid`，读取为空；停止、失败和恢复不为它创建队列。直接 `Send` 不经过回调。

队列在 `agentrun_queue`，提交在 `agentrun_submission`。首次变更才建队列行，清空后保留版本直到 session 删除。文件统一绑定 `session`；移除、编辑不释放，会话删除统一释放。`Queue`、`Submission` 和两个 updated 事件的字段保持不变。

| 词                                        | 含义                                                                         |
| ----------------------------------------- | ---------------------------------------------------------------------------- |
| `queued` / `attached` / `removed`         | 等待、已关联用户消息、已移除的提交。                                         |
| `revision`                                | 每次队列变更加一；确认停止送达仅写 ready 标记，不增加版本。                  |
| `priority_submission_id`                  | 立即发送正在等待上一轮停止的目标。                                           |
| `submit` / `next` / `priority` / `resume` | `TurnTrigger`：新提交、队列续发、立即发送、已回答交互续接。                  |
| `Deferred`                                | 接受提交但不调度；启动恢复期间的委派叫醒使用。                               |
| `ResumeText`                              | 已回答 detached 交互的续接文本；普通会话和智能体使用，issue 保持自己的文字。 |
| `queue.updated` / `submission.updated`    | 本模块写入的队列和提交完整状态事件。                                         |

每个队列最多 100 条用户输入，`kind=delegation` 的系统输入不占上限，`hidden_count` 返回其条数。用户移除、替换、取出和立即发送不能选系统项；重排仍传全部 ID。完成后自动发下一条；失败或中断后暂停非空运行队列，原因 `202021`；重启恢复清除切换并以 `202014` 暂停所有非空队列，不调度。立即发送先记录暂停及目标，提交后送达停止请求，再用不随请求取消的第二事务确认；失败清除目标并保存暂停原因，成功等待对应轮次结束后发送目标。

`PrepareTurn` 在写事务内只读：使用传入的当前 session，不重新 Get，不写表、不调用该 session 的写方法、没有外部 IO。业务行必须先写入才能 Submit。返回 Settings、用户消息前的 Events、Launch 和上下文；Hold 留在队列，resume 触发不接受 Hold。错误回滚命令，自动完成时由现有失败补救暂停队列。

`SubmitInput.RequestID` 是可选的按 session 去重参数，比较原始输入字节 SHA-256；不带时存 NULL。普通会话有明确的重试需求，其他调用方必须先有自己的幂等需求才能传入。替换不改原始回执或指纹。

升级迁移丢弃旧排队记录及旧回执、释放旧 conversation 文件绑定，但从旧队列延续 revision。历史消息、事件、已发送文件保持。五个队列错误迁入 `202017`–`202021`，原因均以 `agent_` 开头；旧 `201004/201005/201006/201010/201040` 停用且不得复用。

## 全局名额和系统输入（2026-11-29）

全局默认 100 个活动轮次，沿用配置 `agents.max_running_turns`。队列在写事务中按 session.active_turn_id 检查，名额不足保留 queued、不暂停；轮次结束并通知 owner 后安排补位。直接 Send 仍返回上限错误，带 Resumes 的续接绕过名额检查。send_now 没抢到名额时把目标留在队首并按 priority_resume 恢复或保留暂停。

SubmitInput.Context 保存到独立 context 列，发出时拼到准备回调上下文之后，不进入外部资源和事件。NotifyOwner 在同一事务交付事件且返回 Events 为空，Followup 仍交给调用方。HoldReason 将受理与带原因的暂停合为一次操作。AmendSubmission/WithdrawSubmission 只操作尚未发出的系统输入，通知 owner；已发出返回 false，不重复执行。
