# Agent 词汇

[agentrun.go](agentrun.go) 定义 provider 中性的调度契约（B19）。`Service` 只调度 provider、不存数据：打开或用 `native_ref` 恢复原生会话，发送、插话、回答、打断、关闭，并用 `Sink` 把每个会话的归一化事件按顺序交给调用方。会话、轮次、消息、交互、队列和后台任务的存储都在 `modules/agentconversation`。每个 provider 是 `infra/providers/*` 下独立的包，共用工具在 `adapterkit`，只由组合根登记。

| 词                 | 含义                                                          | 定义                                                                                        |
| ------------------ | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `provider`         | 会话运行的 Claude Code、Codex、Antigravity 或开发用脚本实现。 | `Provider`、`ProviderClaude`、`ProviderCodex`、`ProviderAntigravity`、`ProviderScripted`    |
| `permission_mode`  | 权限档位 `default`、`auto` 或 `full_access`。                 | `PermissionMode`、`PermissionModeDefault`、`PermissionModeAuto`、`PermissionModeFullAccess` |
| `reasoning_effort` | 选定模型支持的推理强度。                                      | `Spec.ReasoningEffort`、`Model.ReasoningEfforts`、`ReasoningEffort`                         |
| `native_ref`       | adapter 提供的原生会话引用，由本模块原样保存和回传。          | `Spec.NativeRef`、`Event.NativeRef`                                                         |
| `turn_ref`         | adapter 提供的原生轮次引用。                                  | `Event.TurnRef`                                                                             |
| `cwd`              | agent 或执行命令的工作目录。                                  | `Spec.Cwd`、`Item.Cwd`、`Approval.Cwd`                                                      |

## 启动配置

`Spec.Home` 指定不可变的 provider 配置目录。空值使用本机默认目录。调用方发送每一轮时提供当前 `Launch`，包括指令、环境变量、额外参数、MCP 和技能。处于活跃轮次的 session 拒绝 `Send` 并返回 `ErrBusy`（`202015`）；正在运行的轮次达到 `agents.max_running_turns` 时 `Send` 返回 `ErrTurnLimit`（`202012`）。agentrun 发现启动配置变更时先关闭旧连接，再以同一个 `native_ref` 恢复。没有提供 `Launch` 时使用上次的配置。空闲进程按 `agents.max_idle_processes` 和 `agents.idle_timeout_minutes` 回收，下次 `Send` 时用最新的 `native_ref` 重新打开。

Claude Code 恢复时会复用首次请求记录的系统提示快照。带 `Home` 或 `Launch` 的会话在 CLI 支持时用 `--system-prompt-snapshot off` 重新生成提示。适配器缓存 `--help` 的检测结果，旧版不支持时记录原因并沿用原有行为。

Codex 的恢复会保留旧的 developer 消息。指令变更时，适配器通过 `thread/inject_items` 追加一条 developer 消息替换旧指令，清空时追加撤销旧指令的消息。成功后用 `session.updated` 保存带指令摘要的 `native_ref`，指令相同的恢复不再追加。旧引用缺摘要时，带 `Home`、`Launch` 或非空指令的会话补写一次。追加失败会终止本次打开。

`ValidateLaunch` 校验参数和环境变量是否使用保留项，`RuntimeSkills` 返回本机技能的名称、说明和 `SKILL.md` 路径。适配器在按 HOME 串行的启动流程中继承白名单配置并同步技能。技能链接以原子替换生效，旧版本保留到这个 HOME 下没有存活的 provider 进程。每个指定 HOME 的 Codex session 有独占的 app-server，随空闲连接一起回收。普通 Codex 对话共享 app-server。

`ReadUsage` 读账户额度，按 provider 缓存一分钟（`force` 时 15 秒），刷新失败时返回上次的值并标记 `Stale`。`GenerateTitle` 用 provider 的单次维护请求生成标题，provider 不支持时返回空字符串。`StopBackgroundTasks` 只停当前连接上指定的 provider 后台任务。详见 [架构文档 §9.3.26](../../../../docs/architecture.md#9326-智能体第一批2026-11-22-确认)。

## Provider 能力矩阵

| 能力                                  | `claude` | `codex` | `antigravity`                               | `scripted`           | 未支持时的契约行为                                              |
| ------------------------------------- | -------- | ------- | ------------------------------------------- | -------------------- | --------------------------------------------------------------- |
| `Steer`（运行中插话）                 | 支持     | 支持    | **不支持**（ACP `session/prompt` 单轮执行） | 接受（场景内无操作） | 返回包装 `ErrInvalid` 的错误                                    |
| `StopBackgroundTasks`                 | 支持     | 不支持  | 不支持                                      | 不支持               | 连接不存在返回 `ErrUnknownSession`；不支持返回 `ErrUnavailable` |
| `GenerateTitle`                       | 支持     | 支持    | 支持                                        | 不支持               | 返回空字符串 `""`                                               |
| `ReadUsage`                           | 支持     | 支持    | 支持                                        | 不支持               | 未实现 `UsageReader` 时跳过/不可用                              |
| `RuntimeSkills` / `RuntimeMCPServers` | 支持     | 支持    | 支持                                        | 不支持               | 未实现时返回空列表                                              |
| `SetPermissionMode`                   | 支持     | 支持    | 支持                                        | 支持                 | 按 provider 协议切换权限档位                                    |

## 事件

| 事件                    | 含义                                    | 常量                                         |
| ----------------------- | --------------------------------------- | -------------------------------------------- |
| `session.updated`       | 原生会话引用已知或发生变化。            | `EventSessionUpdated`                        |
| `session.failed`        | 会话进程意外退出或打开失败。            | `EventSessionFailed`                         |
| `turn.started`          | 一轮开始运行。                          | `EventTurnStarted`                           |
| `turn.completed`        | 一轮结束，`TurnStatus` 给出结果。       | `EventTurnCompleted`                         |
| `item.started`          | 条目开始，携带此时已知的字段。          | `EventItemStarted`                           |
| `item.delta`            | 向条目的 `text` 或 `output` 追加文字。  | `EventItemDelta`、`DeltaText`、`DeltaOutput` |
| `item.updated`          | 命令或工具正在运行，携带 `elapsed_ms`。 | `EventItemUpdated`                           |
| `item.completed`        | 条目结束，携带完整的最终内容。          | `EventItemCompleted`                         |
| `interaction.requested` | 等待用户回应一项授权或提问。            | `EventInteractionRequested`                  |
| `interaction.resolved`  | 交互收到了回应或被 provider 撤回。      | `EventInteractionResolved`                   |

事件在平台 goroutine 上按会话顺序交给 `Start` 时给的 `Sink`；`Sink` 返回错误时本模块关闭这个会话。`Close` 先交付已排队的事件再返回。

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

## Managed MCP inheritance

Managed homes read the Provider's global MCP catalog before each launch fingerprint is computed. Managed definitions override inherited names without field merging; `batonai_memory`, `batonai_issue` and `batonai_delegation` remain daemon-owned. Ordinary conversations keep native discovery. Native options stay in `MCPServer.NativeConfig`; public catalog responses only contain connection summaries. Claude passes native entries in its explicit MCP configuration, Codex writes them to the managed TOML, and Antigravity writes native entries to `config/mcp_config.json` while sending managed entries over ACP. Reads happen outside write transactions. A configuration read failure fails launch rather than silently dropping inherited tools.
