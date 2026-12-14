# Agent 会话词汇

[agentconversation.go](agentconversation.go) 及同目录文件定义会话模块的契约（B19）。本模块存放一个 agent 会话的全部状态：会话树、原生会话、轮次、消息、条目、事件、交互、队列、后台任务、列表与标题、请求回执和启动恢复。`infra/agentrun` 只调度 provider、不存数据；原来的 `infra/sessioncontext` 已并入本契约的 `Sessions`。`ConversationService` 和 `QueueService` 面向前端，`Sessions` 面向其他模块（delegation、agent、memory）。内部按 `session`、`queue`、`turn`、`interaction`、`list` 五个子域拆包，用例编排（工作单元、派发、事件写入、中断与回答）在 `conversation` 包；provider 运行时类型通过 [provider.go](provider.go) 转出给 biz 使用。

## 会话

| 词                                                         | 含义                                                                                             | 定义                                                                                                  |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| `session`                                                  | 一个业务会话：“希望怎样运行”（provider、cwd、模型、强度、权限）。                                | `Session`、`Conversation`                                                                             |
| `main` / `delegation`                                      | 没有父会话的是主会话，否则是子会话；由 `parent_session_id` 推出，不存列。                        | `Kind`、`KindMain`、`KindDelegation`                                                                  |
| `root_session`                                             | 会话树的根主会话。子会话的归档、授权范围都读根会话。                                             | `Session.RootSessionID`                                                                               |
| `native_session`                                           | 会话“实际绑定在哪”：provider、Home、`native_ref`。每轮开始时按 B17 选择。                        | 表 `native_session`                                                                                   |
| `pending` / `active` / `retired`                           | 原生会话状态：尚未拿到 `native_ref`、已拿到、已退役。仍是当前原生会话但已退役表示丢失。          | `NativePending`、`NativeActive`、`NativeRetired`                                                      |
| `initial` / `config_change` / `recovery` / `fresh_context` | 打开原生会话的原因：首个、provider 或 Home 变化、丢失或恢复被拒、有意开新上下文（保留）。        | `NativeReasonInitial`、`NativeReasonConfigChange`、`NativeReasonRecovery`、`NativeReasonFreshContext` |
| `title_state`                                              | 标题来源：空、首条消息预览、生成、生成失败、手动。自动生成只替换 `initial`。                     | `TitleNone`、`TitleInitial`、`TitleGenerated`、`TitleFailed`、`TitleManual`                           |
| `idle` / `running`                                         | 会话状态，由是否有运行中的轮次推出。                                                             | `StatusIdle`、`StatusRunning`                                                                         |
| `pinned` / `recent` / `archived`                           | 主列表的三个分段，服务端按 `(last_turn_sent_at DESC, id DESC)` 用 keyset 游标分页（B15）。       | `SegmentPinned`、`SegmentRecent`、`SegmentArchived`                                                   |
| `completion_seq`                                           | 最近一次成功结束的那一轮的 `turn.completed` 事件序号；`read_completion_seq` 是用户已看到的位置。 | `CompletionPosition`                                                                                  |
| `client_request_id`                                        | 新建、提交的请求 ID 和内容指纹（B16）。同 ID 不同内容返回 `100002`。                             | `CreateInput.RequestID`、`SubmitInput.RequestID`                                                      |

## 队列

| 词                                        | 含义                                                                                     | 定义                                                                                       |
| ----------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `submission`                              | 排队等待发送的一条输入。                                                                 | `Submission`、表 `session_submission`                                                      |
| `queued` / `attached` / `removed`         | 提交状态：排队中、已发出成为一轮、被移除。                                               | `SubmissionQueued`、`SubmissionAttached`、`SubmissionRemoved`                              |
| `system`                                  | delegation 提交的唤醒或继续消息（`kind=delegation`）；不计入可见队列，用户操作不能改它。 | `MessageKindDelegation`、`session_submission.system`                                       |
| `revision`                                | 队列版本，每次变化加一；用户操作带上它做乐观并发（`202018`）。                           | `Queue.Revision`                                                                           |
| `pause` … `send_now`                      | 用户队列操作：暂停、继续、移除、替换、重排、立即发送。                                   | `QueuePause`、`QueueResume`、`QueueRemove`、`QueueReplace`、`QueueReorder`、`QueueSendNow` |
| `submit` / `next` / `priority` / `resume` | 派发原因：自己提交触发、上一轮完成、`send_now` 选中、继续已脱离的交互（不会被 hold）。   | `TurnTrigger`、`TriggerSubmit`、`TriggerNext`、`TriggerPriority`、`TriggerResume`          |

## 轮次准备

其他模块通过 `RegisterTurnSource` 按槽位登记 `TurnSource`；每轮派发时在写事务里按槽位顺序（与登记顺序无关）调用，合并成这一轮的启动配置。

| 词             | 含义                                                                                                                                                               | 定义                                                                             |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| `TurnSlot`     | 合并顺序：agent 定义、memory、delegation。                                                                                                                         | `SlotDefinition`、`SlotMemory`、`SlotDelegation`                                 |
| `TurnInput`    | 交给每个来源的权威状态：会话、是否首轮、提交及其解码内容（含 `mentions`）、触发原因、是否压缩。                                                                    | `TurnInput`                                                                      |
| `TurnPart`     | 一个来源的贡献：`Hold`、仅给 provider 的 `Context`、`LaunchPart`、提交后回调。                                                                                     | `TurnPart`                                                                       |
| `LaunchPart`   | 指令用空行连接，列表追加，`Env` 同名时后面的槽位生效。                                                                                                             | `LaunchPart`                                                                     |
| `LaunchTool`   | 由 daemon 自己运行的工具服务器；本模块补上 `BATONAI_ENDPOINT`、`BATONAI_CERT_SHA256`、`BATONAI_SESSION`、`BATONAI_TOKEN`（每个会话一个令牌），并自动批准它的工具。 | `LaunchTool`、`ToolEnvEndpoint`、`ToolEnvCert`、`ToolEnvSession`、`ToolEnvToken` |
| `CreationHook` | 在创建事务里决定 `agent_id`，并在打开原生会话时给出 Home。                                                                                                         | `CreationHook`                                                                   |

`Context` 的顺序是 memory、delegation，然后是提交自带的上下文。归档的根会话和任何来源的 `Hold` 都让提交继续排队，`TriggerResume` 例外。原生子智能体总是关闭。

## 事件

| 事件                                               | 含义                                                      | 常量                                                         |
| -------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------ |
| `message.created`                                  | 用户发出的一条消息（含系统唤醒、继续消息）。              | `EventMessageCreated`                                        |
| `turn.started`                                     | 一轮开始。                                                | `EventTurnStarted`                                           |
| `turn.completed`                                   | 一轮结束，状态为 `completed`、`failed` 或 `interrupted`。 | `EventTurnCompleted`                                         |
| `item.started` / `item.updated` / `item.completed` | 条目快照。                                                | `EventItemStarted`、`EventItemUpdated`、`EventItemCompleted` |
| `item.delta`                                       | 条目的增量文字，只实时推送，不存。                        | `EventItemDelta`                                             |
| `interaction.requested` / `interaction.resolved`   | 授权或提问的开始与结束。                                  | `EventInteractionRequested`、`EventInteractionResolved`      |
| `queue.updated`                                    | 队列变化。                                                | `EventQueueUpdated`                                          |
| `submission.updated`                               | 一条提交变化。                                            | `EventSubmissionUpdated`                                     |
| `conversation.updated`                             | 标题、置顶、归档或设置变化。                              | `EventConversationUpdated`                                   |
| `session.updated`                                  | 会话摘要变化但没有其他事件，例如标记已读。                | `EventSessionUpdated`                                        |

推送主题：`conversations` 带 `conversation.summaries`（完整摘要，以 `last_seq` 为版本）和 `conversation.deleted`；`conversation/<id>` 带 `conversation.events`。`event` 表只是短期变更日志，读取以 `turn_item`、`message`、`turn` 为准（B21、B22）。事件保留 24 小时；最近一次成功结束的位置记在 `session.completed_turn_id`、`completion_seq` 上，不靠保留事件；请求的序号早于保留范围时 `EventPage.Expired` 为真，客户端重读会话。

## 条目与交互

`delegation` 是本模块自有的条目类型：子会话在父会话里留下的入口条目，不可变，每次重新派发新增一条（`ItemDelegation`）。其余条目类型、轮次状态、交互类型与状态、授权范围沿用 [agentrun](../../../infra/agentrun/agentrun.md) 的词。`detached` 交互是原生进程已不在（重启）但用户仍可回答的交互；回答后作为新一轮继续。脱离状态的秘密回答会被拒绝（`201009`），历史里从不保存秘密回答。

## 状态码

`201xxx` 是会话错误，`202017`–`202021` 是队列错误，`215001`、`215002` 是模型侧读取错误，都在 [errors.go](errors.go) 定义。本模块用到的 agentrun 状态码（`202001`、`202009`–`202016`）在同一文件里转出，供内部 biz 包使用。
