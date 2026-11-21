# Agent 词汇

[agentrun.go](agentrun.go) 定义 provider 中性的会话契约。调用方通过 `Service` 管理会话，并通过 `Sink` 按顺序接收事件。

| 词                 | 含义                                                 | 定义                                                                                        |
| ------------------ | ---------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `provider`         | 会话运行的 Claude Code、Codex 或开发用脚本实现。     | `Provider`、`ProviderClaude`、`ProviderCodex`、`ProviderScripted`                           |
| `permission_mode`  | 权限档位 `default`、`auto` 或 `full_access`。        | `PermissionMode`、`PermissionModeDefault`、`PermissionModeAuto`、`PermissionModeFullAccess` |
| `reasoning_effort` | 选定模型支持的推理强度。                             | `Spec.ReasoningEffort`、`Model.ReasoningEfforts`、`ReasoningEffort`                         |
| `native_ref`       | adapter 提供的原生会话引用，供调用方原样保存和回传。 | `Spec.NativeRef`、`Event.NativeRef`                                                         |
| `turn_ref`         | adapter 提供的原生轮次引用，可作为 fork 的边界。     | `Event.TurnRef`、`ForkSpec.SourceTurnRef`                                                   |
| `cwd`              | agent 或执行命令的工作目录。                         | `Spec.Cwd`、`Item.Cwd`、`Approval.Cwd`                                                      |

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

`Send` 返回 `nil` 表示一轮已经开始，结果只通过事件给出：一个 `turn.started`，之后一定有一个 `turn.completed`，输入没能送达或进程先退出时也一样。`Send` 返回错误表示这一轮没有开始，不会有轮次事件。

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
| `image`           | `mime_type` 标注图片格式，`file_id` 由调用方存储图片后填写。内存中的 `ImageData` 不写进 JSON。                                                                                                                              | `ItemImage`          |
| `compaction`      | 预留给压缩条目。                                                                                                                                                                                                            | `ItemCompaction`     |
| `background_task` | 预留给后台任务条目。                                                                                                                                                                                                        | `ItemBackgroundTask` |
| `error`           | 预留给 biz 创建的失败条目。                                                                                                                                                                                                 | `ItemError`          |

`ItemStatus` 由 `ItemInProgress`、`ItemCompleted`、`ItemFailed`、`ItemCancelled` 和 `ItemDeclined` 定义，分别表示进行中、成功完成、失败、取消、用户拒绝。真实 adapter 暂不产出取消状态和预留类型。

`FileEdit` 的 `path` 是改动文件，`kind` 通过 `FileAdd`、`FileDelete`、`FileUpdate`、`FileMove` 区分新增、删除、修改、移动。`move_path` 是移动目标，`diff` 是 provider 给出的补丁。

`Delta` 通过 `item_id` 定位条目，`field` 通过 `DeltaText` 和 `DeltaOutput` 定位字段，`text` 是要追加的片段。相同条目和字段的连续增量可合并。
