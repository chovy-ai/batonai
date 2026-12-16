# 云端 agent：数据上云和执行器

> 日期：2026-12-14
> 状态：已确认（2026-12-14，第 2 节的 C1–C19）。同日第二次修订：本机不再执行 agent，命令改为经命令表下发、沙箱 claim 后执行（C20–C26，取代 C9 和 C18 的派发部分）。做过一次独立评审，问题已改进正文；架构文档和 server 设计已随之更新（第 9 节）。第 5–8 节的接口、帧和表是草案，实施时再定细节。尚未实现
> 范围：云端工作区里，agent 的数据存在哪、沙箱里的 daemon 怎么改成执行器、执行内容怎么从沙箱到 server 再到客户端、server 要新增哪些模块，以及分期
> 前提：[server 设计](../server-design.md) S1、S24–S26（server 是唯一可信的数据源，沙箱是普通客户端，云端的 daemon 只当执行器）；[架构文档](../architecture.md) §9.11（沙箱一端）；[resource 设计](resource-design.md)
> 回答：server 设计第 15 节的“会话模型的迁移”“对接沙箱”两项，以及 §9.11.13、§9.11.15 的“daemon 的事件由 server 存一份，还是只实时转发”
> 不在范围内：server 怎么发现执行器或整个沙箱已经死了（用户 2026-12-14 决定暂缓）。本文只用到它的结果：server 知道了“执行器换了实例”以后怎么收尾（7.6）

文中的 Go、proto、SQL 都是草案，用来说明形状，没有编译过。名字在实施时按词汇表（§9.8）核对。

---

## 1. 结论

- **业务数据全部在 server**：会话、原生会话、轮次、条目、消息、交互、排队、委派、智能体定义、技能、记忆的索引都存在 PostgreSQL；附件和记忆正文存在 `resource`（腾讯云 COS）。
- **沙箱里只跑执行器**：daemon 新增一个入口 `daemon/cmd/executor`，只组装 `agentrun`、各 provider 和 `process`。它对外的接口照 daemon 会话模块现在用的运行时端口（`agentconversation/internal/biz/conversation/ports.go` 的 `Runtime`）来定，按原生会话 ID 操作。它不存业务数据，不排队，不做业务判断。
- **只留在沙箱的**：provider 的原生对话记录、provider 的登录态、代码仓库。只是原生对话记录丢了，走 daemon 现有的 `recovery` 加交接（`agentconversation/internal/biz/turn/native.go`），交接内容由 server 生成；整块持久盘没了（代码仓库、沙箱的命令库都没了），会话结束，不能再继续（C27）。
- **执行事件走一条 WebSocket**：沙箱主动连 gateway，11 种执行事件（含逐字增量）按会话的上报序号依次上报。条目进行中的状态（逐字增量、中途变化）server 先存在 Redis，其余事件写 PostgreSQL，存好才确认，执行器收到确认才丢弃。
- **命令经命令表下发**（7.1）：server 开一轮后由 outbox 写一条命令，中断、steer 等在各自的事务里写（`conversation.command`），推送给沙箱，沙箱另外兜底轮询；沙箱存进自己的 SQLite，开一轮之前先向 server claim。命令按 server 给的 ID 幂等。
- **不做过渡期的副本**：没有“daemon 照旧存一份、server 再存一份”的阶段。云端的功能分三期补齐，但任何时候数据都只有 server 一份。
- **本机不再执行 agent**（C20）：链路是渲染进程 ↔ 本机 daemon ↔ server ↔ 沙箱，本机 daemon 只服务渲染层。本机的会话、智能体、记忆、委派模块在主链路跑通后下线。

## 2. 已定的决定

| 编号 | 决定                                                                                                                                                                                                                                              | 日期       |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| C1   | 不做过渡期的副本：不先让沙箱里完整的 daemon 存业务数据、server 只收副本，直接拆成执行器                                                                                                                                                           | 2026-12-14 |
| C2   | 云端的 daemon 只当执行器：只有 `agentrun` 的执行能力，不存业务数据。业务模块（`agentconversation`、`agent`、`memory`、`delegation`）的规则搬到 server                                                                                             | 2026-12-14 |
| C3   | 记忆 = 文件 + SQL：正文作为文件存在 `resource`，`memory` 模块在 PostgreSQL 里存条目的索引                                                                                                                                                         | 2026-12-14 |
| C4   | 消息附件全部走 `resource`：`message_attachment` 每行指向一个 `resource_id`，会话附件的 `namespace` 是 `agent`（会话表评审时定，本机 daemon 也一样）                                                                                               | 2026-12-14 |
| C5   | server 部署在腾讯云广州；沙箱在海外（E2B、Agent37）。沙箱到 server 的跨境链路接受                                                                                                                                                                 | 2026-12-14 |
| C6   | 11 种执行事件（第 5.3 节）全部走沙箱主动连上来的 WebSocket，按上报序号排好、由 server 确认                                                                                                                                                        | 2026-12-14 |
| C7   | 原生对话记录、provider 登录态、代码仓库只留在沙箱的持久目录，不上云                                                                                                                                                                               | 2026-12-14 |
| C8   | 表结构不放业务逻辑：不写取值枚举的 `CHECK`、部分索引里不写状态常量、不用触发器；取值常量放在所属模块里、在代码里校验（§9.3.10）。表按业务角色命名（`turn_item`、`message_attachment`）                                                            | 2026-12-14 |
| C9   | ~~本机桌面端的 daemon 不变（server 设计第 15 节已定）~~ 已被 C20 取代                                                                                                                                                                             | 2026-12-13 |
| C10  | 推送给客户端分两种：提示（客户端按会话 `seq` 补读）和增量（带追加的文字或条目进行中的完整内容，可丢，最终以条目为准）（7.4）                                                                                                                      | 2026-12-14 |
| C11  | 上报序号按会话编号，没有全局序号（5.3）                                                                                                                                                                                                           | 2026-12-14 |
| C12  | 期 1 尽可能上报，不保证完整上报：执行器不在本地缓存，未确认的事件只在内存里；断线和暂停不丢，执行器崩溃、沙箱冷启动时丢掉未确认的那一段（5.3）。缓冲满了按中间过程合并丢弃，不中断轮次                                                            | 2026-12-14 |
| C13  | 下发给执行器的命令要幂等：改状态的命令带 server 给的 ID，执行器按 ID 去重（5.2）。这是用户明确要求的幂等（§4.3 默认不做）                                                                                                                         | 2026-12-14 |
| C14  | 期 1 不限制每个沙箱同时跑的轮次，server 不做准入；每个会话仍然最多一轮在跑，其余排队                                                                                                                                                              | 2026-12-14 |
| C15  | 执行器是 daemon 模块里的新入口 `daemon/cmd/executor`，单独的进程，由沙箱程序拉起。不编进沙箱程序，`agentrun` 也不挪出 daemon 模块（5.1）                                                                                                          | 2026-12-14 |
| C16  | server 要存条目进行中的状态（逐字累计的文字和输出、中途变化），先放 Redis；条目完成或一轮结束时写进 PostgreSQL（7.3）                                                                                                                             | 2026-12-14 |
| C17  | 执行器按原生会话 ID 操作：`Open` 没开才开，`Close` 的时机照 daemon 现在的做法（5.2）                                                                                                                                                              | 2026-12-14 |
| C18  | 一轮结束后的事走 outbox，由 consumer 调 `flow`（7.1）。开一轮的 outbox 只负责写命令、推送，送达靠命令表（C22）                                                                                                                                    | 2026-12-14 |
| C19  | 执行器实例 = 执行器进程的一次启动，用随机的 `instance_id` 加启动时间 `started_at` 标识；server 只往启动时间更新的实例切换。和 device 怎么绑定，上云做完后再讨论（5.1、7.6）                                                                       | 2026-12-14 |
| C20  | 本机不执行 agent，全部在沙箱里执行。链路是渲染进程 ↔ 本机 daemon ↔ server ↔ 沙箱，本机 daemon 只服务渲染层（取代 C9）                                                                                                                             | 2026-12-14 |
| C21  | 下发链路里只有确定的命令：用户排队的消息（`session_submission`）只属于用户和 server，随时可改；server 开一轮时才生成命令，命令生成后不再改（7.1）                                                                                                 | 2026-12-14 |
| C22  | 命令存在 `conversation.command`：uuid 去重，会话内的序号保序。server 推送、尽力送达，推送的应答就是确认收到；沙箱兜底轮询：启动、重连时各一次，之后每 30 秒（7.1、7.2）                                                                           | 2026-12-14 |
| C23  | 开一轮的命令要先 claim 再执行。claim 是请求-应答，server 的事务先锁会话行。控制命令（中断、steer、回答交互等）不排队、不 claim，收到就执行（7.1）                                                                                                 | 2026-12-14 |
| C24  | agent 开始跑就算这一轮派发出去了，成败由执行上报带结果标识报给 server；claim 之后不自动重跑（7.6）。执行器拒绝 `Open`、`Send` 时沙箱调 `FailCommand` 结束这一轮                                                                                   | 2026-12-14 |
| C25  | 沙箱一侧的命令队列存在沙箱程序的 SQLite（持久目录）；执行器仍然不存数据（5.4）                                                                                                                                                                    | 2026-12-14 |
| C26  | `control_key` 期 1 明文存在 `sandbox` 表，不加密                                                                                                                                                                                                  | 2026-12-14 |
| C27  | 沙箱的持久盘没了（盘换了、厂商实例被换掉、沙箱被删除），之前在上面建的会话结束（`closed_at`、`close_reason`），不能再继续聊。盘的身份是沙箱首次启动时写在盘上的只读 `disk_id`，Register 时带上（7.6）                                             | 2026-12-15 |
| C28  | 沙箱全局只有一条 WebSocket（gateway 的 `/v1/link`），由沙箱程序基础层的 `serverlink` 建立和保持，帧带 `topic`，业务模块按 topic 复用；执行事件上报是 topic `conversation.report`。沙箱 token 只在基础层（[架构文档](../architecture.md) §9.11.3） | 2026-12-15 |

## 3. 架构

![云端 agent 的整体架构](cloud-agent-design/architecture.svg)

| 连线 | 方向              | 方式                                                     | 传什么                                                                                                                                                                                  |
| ---- | ----------------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ①    | 客户端 ↔ gateway  | HTTPS REST + WebSocket                                   | 客户端的调用；推送分提示和增量两种（7.4）                                                                                                                                               |
| ②    | server → 沙箱     | Connect，`sandbox` 模块经厂商 URL 调用，带 `control_key` | 推送命令（7.1）；`SandboxService`（状态、`drain`、`shutdown`）；执行器的只读查询（5.2）；provider 登录（5.5）。请求本身能叫醒沙箱                                                       |
| ③    | 沙箱 → server     | 沙箱主动连 gateway，带沙箱令牌                           | WebSocket（全局一条 `/v1/link`，topic `conversation.report`）：执行事件和确认（第 6 节）。REST：拉取命令、确认收到、claim（7.1）；注册、状态、provider 登录的进度、工具回调（5.5、7.5） |
| ④    | 沙箱程序 ↔ 执行器 | 继承的 socketpair（执行器的 3 号描述符，没有地址可连）   | 命令转发；执行器的上报流、确认、状态（5.4）                                                                                                                                             |
| ⑤    | 沙箱 ↔ COS        | `resource` 签发的预签名 URL                              | 附件的下载和上传。文件内容不经过 gateway（server 设计 5.2）                                                                                                                             |

命令由 ② 推送、③ 兜底拉取（C22）；WebSocket 上只有执行事件和确认，不传命令。

## 4. 数据去向

左列是 daemon 现在的表（`daemon/internal/infra/store/migrations/0100_baseline.sql`）；括号里是会话表评审后的新名字。

| 数据                                              | daemon 现在                                                | 上云后                                                                                                     | 期  |
| ------------------------------------------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | --- |
| 会话本体、标题、置顶、归档、已读位置              | `session`                                                  | server `conversation`                                                                                      | 1   |
| 原生会话                                          | `native_session`                                           | server `conversation`，同一张表照搬（含 pending / active / retired 和原因）。执行器按它的 ID 操作          | 1   |
| 轮次、用量                                        | `turn`                                                     | server `conversation`                                                                                      | 1   |
| 条目快照                                          | `session_item`（`turn_item`）                              | server `conversation`。进行中的状态在 Redis，完成后在 PostgreSQL（C16，7.3）                               | 1   |
| 用户消息                                          | `message`                                                  | server `conversation`                                                                                      | 1   |
| 审批和提问                                        | `interaction`                                              | server `conversation`；子会话的交给谁由 `delegation` 决定（期 3）                                          | 1   |
| 排队                                              | `session_queue`、`session_submission`                      | server `conversation`。排队和顺序是 server 的决定（server 设计第 1 节，7.1）；期 1 不做跑轮次的名额（C14） | 1   |
| 后台任务                                          | `session_background_task`                                  | server `conversation`                                                                                      | 1   |
| 变更流水                                          | `event`                                                    | server `conversation` 自己的流水，按会话 `seq` 推送和补读，按时间清理（7.3）                               | 1   |
| 每个 provider 默认的权限级别                      | `conversation_provider_permission`                         | server `conversation`，按用户                                                                              | 1   |
| 智能体定义、技能                                  | `agent`、`skill`、`skill_file`、`agent_skill`              | server `agent`                                                                                             | 2   |
| 记忆条目、回收站、每个会话的快照                  | 文件：`data/agents/<id>/memory/`、`sessions/<id>/`         | 正文在 `resource`（`namespace` 为 `agent`），索引和可搜索的正文在 server `memory`（C3，7.2）               | 2   |
| 附件                                              | `file`、`file_ref`、`message_file`（`message_attachment`） | 内容和元数据在 `resource`；`message_attachment` 在 server `conversation`（C4）                             | 2   |
| 委派树、交回、提问转交、授权                      | `delegation_*`                                             | server `delegation`                                                                                        | 3   |
| 原生对话记录（Claude 的 jsonl、Codex 的 rollout） | provider 写在 HOME 下                                      | **留在沙箱** `home/`（C7）                                                                                 | —   |
| provider 登录态                                   | provider 写在 HOME 下                                      | **留在沙箱** `home/`（§9.11.9）                                                                            | —   |
| 代码仓库                                          | 对话的 cwd                                                 | **留在沙箱** `workspaces/`                                                                                 | —   |

所有 server 表都加上归属（`workspace_id`，需要时加 `user_id`），由拥有表的模块授权（server 设计 S6、S23）。

## 5. 执行器

### 5.1 组装

`daemon/cmd/executor` 是 daemon 模块里的第二个入口（C15），和 `daemon/cmd/daemon` 共用代码，只组装执行需要的部分：

| 组装                                                   | 不组装                                                                                |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| `infra/agentrun`、`infra/providers/*`、`infra/process` | `modules/*`（会话、智能体、记忆、委派、GitHub、文件……）                               |
| 执行器服务（5.2）、上报流（5.3、5.4）、状态（5.4）     | `infra/store` 的业务表、`filestore`、`agentmemory`、`scheduler`、`worktree`、`native` |
| provider 登录（5.5）                                   | 前端用的业务 Connect 服务和业务 `/stream`                                             |

- 握手、token、`--exit-on-stdin-eof` 沿用 daemon 的做法（§4.2）；执行器以普通用户运行，不监听任何地址：沙箱程序创建 socketpair，把一端作为 3 号描述符交给它（`--listen fd:3`，2026-12-16），不用本机 TCP 和 TLS，同一用户的 agent 也连不上（架构 9.11.6、9.11.10）。执行器意外退出时总是立刻重新拉起（它没有要保护的数据）。
- **执行器实例**（C19）：执行器每次启动生成一个随机的 `instance_id`，记下启动时间 `started_at`，一起放进握手行。一个沙箱同一时刻只有一个实例，执行器每重新拉起一次就是一个新实例。`instance_id` 用来区分实例：server 靠它知道“执行器重启过”，也靠它分开前后两个实例各自从 1 编起的上报序号（5.3、7.6）。随机 ID 分不出新旧，`started_at` 用来判断哪个更新；它不是序号，不违反 C11。
- 执行器没有 SQLite。进行中的状态（打开的原生会话、每个原生会话当前的 `turn_id`、最近处理过的命令 ID、未确认的事件）都在内存里，进程退出就没了；这时 provider 进程也跟着退出，这一轮本来就结束了（7.6）。
- 依赖方向不变：`sandboxes` 不 import `daemon`，只经 proto 和执行器通信。
- 子命令照 `daemon/cmd/daemon/main.go` 保留：`process` 的看护子命令（`processimpl.SupervisorCommand`，`infra/process` 用自己的二进制拉起看护进程）、`mcp memory`、`mcp delegation`（7.5）。

**为什么是这个形状**（C15）：

| 做法                                     | 为什么不选                                                                                                                                                                   |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 编进沙箱程序                             | `agentrun`、`providers`、`process` 在 `daemon/internal/infra/` 下，按 Go 的 `internal` 规则只有 `daemon` 模块能 import；而且 provider 崩了会带上沙箱程序，上报和看护一起没了 |
| 把 `agentrun`、`providers` 挪到 `shared` | `shared` 只放无状态的公共包；`agentrun` 管进程，是本机 daemon 的核心，挪动太大                                                                                               |
| 现有 daemon 二进制加 `--executor` 开关   | 业务模块照样编进去，只靠运行时分支；执行层依赖了业务表也发现不了（第 10 节）                                                                                                 |
| **新入口 `daemon/cmd/executor`**         | 选这个：和本机 daemon 共用代码；用 `goarch` 规定它不准 import `modules/*`、`infra/store`；沙箱程序拉起它的方式几乎不变                                                       |

### 5.2 执行器服务

照 daemon 会话模块现在驱动 `agentrun` 的端口（`agentconversation/internal/biz/conversation/ports.go` 的 `Runtime`）来定：**按原生会话 ID 操作**，`Open` 没开才开。这样切换 provider、`recovery` 时“退役旧的、开新的”的做法（`conversation/native.go`）原样搬到 server 就行。proto 建议放在 `proto/batonai/executor/v1/executor.proto`。改状态的命令由沙箱程序从本地命令队列取出后调用（7.1）；只读的查询由 server 的 `sandbox` 模块经适配器直接调用，沙箱程序原样转发（server 设计 S25）。

```proto
// 示意。所有改状态的命令都带 server 给的 ID，执行器按 ID 幂等（见下）
service ExecutorService {
  rpc Open(OpenRequest) returns (OpenResponse);              // native_session_id、conversation_id、spec（含原生引用）
  rpc Send(SendRequest) returns (SendResponse);              // native_session_id、turn_id、input
  rpc Steer(SteerRequest) returns (SteerResponse);           // native_session_id、message_id、input
  rpc Respond(RespondRequest) returns (RespondResponse);     // native_session_id、interaction_id、response
  rpc SetPermissionMode(SetPermissionModeRequest) returns (SetPermissionModeResponse);
  rpc Interrupt(InterruptRequest) returns (InterruptResponse);   // native_session_id、turn_id
  rpc StopBackgroundTasks(StopBackgroundTasksRequest) returns (StopBackgroundTasksResponse);
  rpc Close(CloseRequest) returns (CloseResponse);

  // 只读：模型目录、运行时、用量、标题
  rpc ListModels(ListModelsRequest) returns (ListModelsResponse);
  rpc Probe(ProbeRequest) returns (ProbeResponse);
  rpc ListRuntimeSkills(ListRuntimeSkillsRequest) returns (ListRuntimeSkillsResponse);
  rpc ListRuntimeMCPServers(ListRuntimeMCPServersRequest) returns (ListRuntimeMCPServersResponse);
  rpc ReadUsage(ReadUsageRequest) returns (ReadUsageResponse);
  rpc GenerateTitle(GenerateTitleRequest) returns (GenerateTitleResponse);
}
// 每个返回都带执行器的 instance_id 和 started_at
```

**ID 和幂等**（C13。命令会被重推、重拉，沙箱程序崩溃后也会补发，执行器都按同一个 ID 去重）：

| 命令                         | 用哪个 ID 去重                   | 重复时执行器怎么做                                                           |
| ---------------------------- | -------------------------------- | ---------------------------------------------------------------------------- |
| `Open`                       | 原生会话 ID                      | 已经开着就直接返回成功，不再起第二个 provider 进程（和 `Runtime.Open` 一样） |
| `Send`                       | `turn_id`                        | 这个 `turn_id` 已经在跑或已经结束：返回成功和它的状态，不再开一轮            |
| `Steer`                      | `message_id`（server 的消息 ID） | 处理过就返回成功                                                             |
| `Respond`                    | `interaction_id`                 | 已经回答过就返回成功                                                         |
| `Interrupt`                  | `turn_id`                        | 这一轮已经结束就返回成功                                                     |
| `Close`、`SetPermissionMode` | 天然幂等                         | —                                                                            |

- 执行器在内存里记每个原生会话最近处理过的这些 ID（建议各留最近 64 个）。执行器重启后这些都没了，但重启后原生会话也没开着，server 会按 7.6 处理，不会走到“重复”这一步。
- **返回里带 `instance_id` 和 `started_at`**：比 server 记的更新，说明执行器重启过（7.6）；比记的旧，是晚到的返回，不切换实例。原生会话没开着时返回“原生会话不存在”（daemon 现有的 `ErrUnknownProviderSession`）。
- **`conversation_id`**：`Open` 带上它所属的会话，执行器按会话归集上报（5.3）。
- **`Close` 的时机**：照 daemon 现在的做法，server 在这几种时候调：原生会话退役（换 provider 或 `Home`、`recovery`）、会话删除、原生会话打开失败或 provider 会话失败之后（`conversation/native.go`、`delete.go`、`turnend.go`）。provider 进程空闲被回收不算，`agentrun` 下次 `Send` 时自己用原生引用重开（§9.3.16）。
- **`Open` 的 `spec`** 带 provider、cwd、`Home`、模型、推理强度、权限级别和原生引用。引用为空就开新的原生会话。provider 拒绝续接不在 `Open` 的返回里：`Open` 在后台打开，拒绝会以失败事件（`session.failed`，原因 `resume_rejected`）上报（7.6）。
- **启动配置每一轮都由 server 给出**（`Input.Launch`）：说明、技能、MCP、工具、环境变量、启动参数。`agentrun` 本来就要求启动配置不落盘、每次发送都给出。启动参数不合法时，`Send` 返回 `agentrun` 的无效参数错误，server 把这一轮记为失败（daemon 是在派发前调 `ValidateLaunch`，执行器不单独开放它）。
- **`Send` 带 `Queued: true`**：期 1 不限制同时跑的轮次（C14），执行器不用 `agentrun` 自己的上限拒绝（`agentrun.go` 的 `Input.Queued`，否则超过上限时返回 202012）。以后要限制，由 server 准入，执行器仍然不拒绝。
- **附件**（期 2）：`Input` 里的附件是 `resource` 签发的下载 URL 加文件名和类型。执行器下载到沙箱的临时目录，再按 `agentrun.Attachment` 的本地路径交给 provider；一轮结束后删除。agent 生成的图片由执行器用 server 签发的上传 URL 存进 `resource`，事件里只带 `resource_id`（7.3 的归属校验）。
- **期 1 不支持附件和图片**：执行器直接丢掉 `ItemImage` 条目，不上报。它的 `ImageData` 不随 JSON 序列化（`agentrun.go` 里是 `json:"-"`），上报了 server 也校验不过。
- **错误**：沿用 `agentrun` 的业务状态码（`2020xx`），执行器不另造。

### 5.3 执行事件和上报序号

执行事件就是 `agentrun` 的 `Sink.OnEvent` 送出的 11 种事件（`agentrun.go` 的 `EventType`）。每个事件带会话 ID、原生会话 ID、`turn_id`（如果属于某一轮）、类型和内容。

| 事件                      | 内容                                                   | 缓冲满时                                                                           |
| ------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| `turn.started`            | 一轮开始                                               | 不丢                                                                               |
| `item.started`            | 新条目：回复、思考、命令、改文件、工具调用……           | 不丢                                                                               |
| `item.delta`              | 给某个条目的文字（`text`）或输出（`output`）追加的一段 | 可以合并（C12）：同一条目没发出的增量和中途变化合成一条带完整内容的 `item.updated` |
| `item.updated`            | 条目中途的变化；不带文字时保留已经流出来的文字         | 同上                                                                               |
| `item.completed`          | 条目的最终快照                                         | 不丢                                                                               |
| `interaction.requested`   | 审批或提问                                             | 不丢                                                                               |
| `interaction.resolved`    | provider 撤回了请求                                    | 不丢                                                                               |
| `background_task.changed` | 后台任务开始或结束                                     | 不丢                                                                               |
| `turn.completed`          | 一轮结束：状态、用量、失败原因                         | 不丢                                                                               |
| `session.updated`         | 原生引用有了或变了                                     | 不丢                                                                               |
| `session.failed`          | provider 进程意外退出、打不开，或拒绝续接              | 不丢                                                                               |

`item.updated` 可能不带文字，流出来的文字只在增量里，要到 `item.completed` 才有最终内容（daemon 的 `keepStreamed`，`conversation/tasks.go`）。所以正常情况下增量和中途变化都要按顺序送到；只有缓冲满时才合并。

**两个序号**：

| 序号       | 谁分配 | 范围                                  | 用途                                                                            |
| ---------- | ------ | ------------------------------------- | ------------------------------------------------------------------------------- |
| 上报序号   | 执行器 | 每个会话，在一个执行器实例里从 1 递增 | 沙箱到 server 的去重、确认、断线续传                                            |
| 会话 `seq` | server | 每个会话递增                          | 客户端排序、补读。server 自己产生的事件（排队发出的消息、改标题）也占会话 `seq` |

上报序号按会话编号，没有全局序号（C11）。执行器重启后，同一个会话的上报序号会从 1 重新开始，所以去重的键是 **(会话 ID, `instance_id`, 上报序号)**：

- server 在会话上记 `report_instance_id` 和 `acked_report_seq`（这个实例下已确认到哪）。
- 收到的事件 `instance_id` 和会话上记的相同：按上报序号去重、续传。
- `instance_id` 是这个沙箱当前的实例（7.6），会话上记的是旧实例：说明执行器重启过，这个会话换到新实例上从 1 号开始记。
- `instance_id` 既不是会话上记的，也不是沙箱当前的：是已经死掉的实例晚到的事件，丢掉。

**发出时才编号**：上报序号在事件**第一次发出时**分配。还没发出的事件不占序号，可以合并、丢弃，不会在序号里留下空洞；已经发出、还没确认的事件断线后按原序号重发。

**缓冲**：

- 执行器按会话在**内存里**保存未确认的事件（C12），不写磁盘；server 确认到某个序号，执行器就丢掉这个会话里它和它之前的事件。
- 执行器不再另设合并窗口：`agentrun` 已经按 50 毫秒或 32 KiB 合并增量（`agentrunimpl/delivery.go`），执行器发批时只把同一条目还没发出的增量拼在一起。server 把进行中的状态存在 Redis（7.3），不在进程里攒。
- **缓冲满了按中间过程合并**（建议上限：所有会话合计 64 MiB）：执行器按条目记着累计的文字和输出，把同一条目还没发出的 `item.delta`、`item.updated` 换成一条带完整内容的 `item.updated`。其余 9 种事件从不丢，缓冲满了也照样放进去（软上限）。所以长时间断线时，客户端可能看不到逐字的中间过程，但每个条目的内容是完整的，每一轮的开始和结束、每个审批都在。
- **执行器崩溃、沙箱冷启动时，未确认的那一段会丢**。这一轮按 7.6 收尾。以后要做“完整上报”，在执行器里加本地发件箱，并规定“重启后先发完旧实例的事件再发 `hello`”，帧不用改（第 11 节）。

**例子**：会话 C 在实例 I1 里上报到 500 号，server 确认到 480 号。

| 时刻 | 发生了什么                                              | server 怎么处理                                                                               |
| ---- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| t1   | 断线 30 秒，重连                                        | 沙箱发 `hello{I1}`，server 回“C 在 I1 下确认到 480”，沙箱从 481 接着发                        |
| t2   | 执行器崩溃并被重新拉起，新实例 I2                       | 沙箱发 `hello{I2}`。server 把这个沙箱的当前实例记为 I2；C 正在跑、属于 I1 的那一轮按 7.6 中断 |
| t3   | 用户继续，server 调 `Open`、`Send`，C 的事件从 1 号开始 | C 换到 I2 上从 1 号记；还有 I1 的旧事件晚到，直接丢掉                                         |

**和空闲的关系**（补充 §9.11.8）：有未确认的事件就不空闲。沙箱只有在所有事件都被 server 确认之后，才能上报 `idle`。

### 5.4 沙箱程序和执行器之间（④）

| 接口                | 方向              | 内容                                                                                                                                                            |
| ------------------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ExecutorService`   | 沙箱程序 → 执行器 | 改状态的命令：沙箱程序从本地命令队列取出，开一轮的先 claim（7.1）。只读的查询：收到 server 的调用后原样转发。`Drain` 之后沙箱程序不再 claim 新的轮次（§9.11.5） |
| 上报流（只在本机）  | 执行器 → 沙箱程序 | 一个服务端流：执行器按会话推出已经编号的事件批次。沙箱程序把它们装进 WebSocket 帧发给 server                                                                    |
| 确认（只在本机）    | 沙箱程序 → 执行器 | 把 server 的 `ack`、`resume` 原样交给执行器：执行器丢掉已确认的事件；`resume` 之后从每个会话已确认的下一号重发                                                  |
| `GetStatus`（只读） | 沙箱程序 → 执行器 | `instance_id`、`started_at`；正在跑的轮次；进行中的后台任务；进行中的 provider 登录；未确认的事件数。沙箱判断空闲用它（§9.11.8），不再读 daemon 的业务接口      |

上报流和确认只在本机，不经过代理转出去。

**本地命令队列**（C25，`sandboxes/internal/agent/commandqueue`）：沙箱程序在持久目录下用 SQLite（modernc，和 daemon 一样）存收到的命令（`sandbox/commands.db`），按命令 ID 去重，表是 `command(id, conversation_id, seq, kind, turn_id, native_session_id, payload, status, error, received_at, finished_at)`，`status` 是 `queued` / `done` / `dropped` / `failed`。

- 同一个会话的命令（开一轮的和控制命令）按 `seq` 依次处理，前一条结束才处理下一条，所以 steer、中断一定排在它们作用的那一轮的 `Send` 之后；不同会话互不阻塞。
- 开一轮的命令先 claim：`execute` 就调 `Open`、`Send`；`cancelled` 就丢掉（`dropped`）。控制命令不 claim，直接调执行器。
- 执行器没起来、调用没通：命令留在队列里，每 2 秒重试。执行器拒绝（返回码非 0）：控制命令记成 `failed`；开一轮的命令调 `FailCommand`，server 把这一轮结束成 `failed`（不会再有执行事件）。
- 沙箱程序在 claim 之后、`Send` 之前崩溃：命令还在队列里，重启后再 claim。server 只在执行器还是同一个实例、这一轮还在跑时回 `execute`（执行器按 `turn_id` 去重）；换了实例就回 `cancelled`，由 server 按 7.6 结算。
- `Drain` 之后不再 claim 新的轮次，控制命令照常执行。
- 拉取：启动时、执行器起来（含重启）时各一次，之后每 30 秒；结束了的命令留 7 天。
- 沙箱被重建、库没了：server 上还没确认收到的命令，下次拉取会重新拿到；已经确认收到、还没 claim 的轮次会一直在跑，用户中断就结算（中断还没 claim 的轮次直接结束）。

### 5.5 provider 登录

§9.11.9 定的 provider 登录（Codex 设备码、Claude Code 授权码）放在执行器里，接口照 daemon 的 GitHub 登录：读账号状态、开始登录、提交授权码、取消、登出。

- 命令经 ② 转发，和执行器服务一样。
- 登录的进度（`starting`、`awaiting_user`、`completed`、`failed`、`cancelled`、`timed_out`）不是执行事件，不走 WebSocket：沙箱程序经 REST 上报给 `sandbox` 模块，`sandbox` 再推提示给客户端（建议）。
- 授权码只经内存转交，不落库、不写日志（§9.11.9）。

## 6. WebSocket 上报通道

### 6.1 连接

- 沙箱程序启动后，由基础层的 `serverlink` 主动连 gateway 的 `/v1/link`，带 `BATONAI_SANDBOX_TOKEN`。gateway 用同一套机制认证，得到 `kind=sandbox`、带 `sandbox_id` 的 Principal（server 设计 5.1、9.1）。这是沙箱全局唯一的一条 WebSocket，执行事件上报只是其中的 topic `conversation.report`（C28，[架构文档](../architecture.md) §9.11.3）。
- 连接本身是 gateway 的公共能力；`conversation` 模块在自己的 proto 方法上声明 topic `conversation.report`，gateway 不为沙箱写特例（S24）。gateway 的通用能力是：**按帧上的 topic，把依次收到的帧逐帧转成对声明这个 topic 的 Kitex 方法的调用，再把返回带着同一个 topic 写回这条连接**。core 因此不用持有长连接。上行流没法用 `google.api.http` 声明（S20），由生成器的另一种声明方式生成（第 9 节）。2026-12-15 前的写法是这条连接属于 `conversation` 模块、路径 `/v1/conversations/report`，已按 C28 调整。
- 同一个 topic 的帧，gateway 按顺序一个一个转发，前一个返回之后才转下一个；不同 topic 之间互不等待。相邻的两帧可能落到不同的 core 副本上（负载均衡在调用方，S7），所以 server 不能在进程里留任何跨帧的状态（7.3）。
- 心跳每 20 秒一次。断线后按 §9.11.5 的退避重连（0.5 秒起，翻倍，最多 30 秒，加抖动）。跨境链路会断（C5），这是常态，不是异常。

### 6.2 帧

```proto
// 示意。沙箱 → server
message ReportFrame {
  oneof body {
    Hello hello = 1;      // 连上后、以及执行器重启后的第一帧
    Events events = 2;    // 一批事件，可以包含几个会话的
  }
}
message Hello {
  string instance_id = 1;
  google.protobuf.Timestamp started_at = 3;   // 执行器的启动时间，server 只往更新的实例切换
  repeated SessionFloor sessions = 2;         // 执行器手里还有事件的会话
}
message SessionFloor {
  string conversation_id = 1;
  int64 first_held_seq = 2;             // 执行器手里最早的上报序号（还没确认的第一个）
}
message Events {
  string instance_id = 1;
  repeated SessionEvents sessions = 2;
}
message SessionEvents {
  string conversation_id = 1;
  int64 first_seq = 2;                      // 这一段第一个事件的上报序号，之后依次加 1
  repeated ExecutionEvent events = 3;       // 每个带 native_session_id、turn_id、type 和对应的内容
}

// server → 沙箱
message ReportReply {
  oneof body {
    Resume resume = 1;    // 回 hello：这个实例下每个会话已确认到哪
    Ack ack = 2;          // 回 events：每个会话的处理结果
  }
}
message SessionCursor {
  string conversation_id = 1;
  int64 acked_seq = 2;    // 已经存好（Redis 或 PostgreSQL）的最大上报序号
  bool rejected = 3;      // 这一段被拒绝了（缺号），沙箱从 acked_seq + 1 重发
}
message Resume { repeated SessionCursor sessions = 1; }
message Ack { repeated SessionCursor sessions = 1; }
```

- **续传**：沙箱发 `hello`；server 回 `resume`，列出这个实例下每个会话已经确认到哪里，沙箱各自从下一个序号接着发。不在列表里的会话，server 还没收过，从 1 号发。
- **Redis 丢了确认位置**：Redis 重启时，只存在 Redis 里的确认位置会退回 PostgreSQL 里记的位置（7.3）。这之间的事件执行器已经丢了，但按 7.3 的写法它们只会是进行中的状态。所以 server 看到某个会话的 `first_held_seq` 大于“已确认 + 1”时，直接把确认位置挪到 `first_held_seq - 1`，不让沙箱补发它没有的事件。
- **重复和缺号**：按会话判断。整段都已确认过：跳过，`acked_seq` 照回。`first_seq` 不等于“已确认 + 1”：拒绝这一段，`rejected` 为真，沙箱从 `acked_seq + 1` 重发。同一批里别的会话不受影响。沙箱看 `rejected` 区分“被拒了要重发”和“正常确认”。
- **批量**：执行器一有事件就发，不等定时器；一批最多 256 个事件或 256 KiB（建议）。允许最多 8 批在途不等确认（建议），跨境往返时间长，一批一等会太慢。
- **帧的编码**：建议用 protobuf 二进制帧，增量多的时候比 JSON 省流量。待定（第 11 节）。

## 7. server 一侧

### 7.1 模块和派发

都在 `core` 里，按 server 设计第 6 节的结构。名字是建议，实施时按 §9.8 核对。

| 模块           | 期   | 负责                                                                                                                                                          | 依赖                                                        |
| -------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `conversation` | 1    | 会话、原生会话、轮次、条目、消息、交互、排队、后台任务、变更流水；命令表、拉取和 claim；接收上报、合并增量、发推送；交接内容；标题                            | `resource`（期 2，附件）                                    |
| `sandbox`      | 1    | 沙箱记录、状态、空闲、`control_key`、当前执行器实例；厂商适配（创建、唤醒、删除）；调沙箱的 Connect 客户端（推送命令、只读查询、provider 登录）；按用户选沙箱 | —                                                           |
| `agent`        | 2    | 智能体定义、技能                                                                                                                                              | —                                                           |
| `memory`       | 2    | 记忆条目的索引、回收站、每个会话的快照；记忆工具                                                                                                              | `resource`（正文）、`agent`（定义是否存在）                 |
| `delegation`   | 3    | 调用树、交回和唤醒、提问转交、授权；委派工具                                                                                                                  | `conversation`（建子会话、提交唤醒）、`agent`（预设的规格） |
| `resource`     | 已有 | 文件的上传、校验、访问链接（[resource 设计](resource-design.md)）                                                                                             | —                                                           |

**排队**：每个会话最多一轮在跑，其余消息排在 `session_submission` 里。排队的消息只属于用户和 server，随时可改、可删，不进下发链路（C21）。一轮结束（或中断）时，`conversation` 在同一个事务里把排队的下一条开成一轮。期 1 不限制每个沙箱同时跑的轮次（C14），daemon 现在的全局名额（`queue/queue.go`）不搬。

**命令下发**（C21–C24）：

![命令下发的流程](cloud-agent-design/command-flow.svg)

1. **生成**：`conversation` 开一轮时，在同一个事务里写轮次（`running`）、消息、`turn.started` 事件和 outbox `conversation.dispatch_turn`。consumer 调 `flow` → `conversation.CreateTurnCommand`：锁住会话行，轮次还在跑、还没有命令时写一条 `command(kind=turn, status=pending)`。`payload` 是这一刻算好的执行器请求（原生会话的选择、`OpenSpec`、`TurnInput`、启动配置、交接内容），之后不再改；每轮只写一条，重投不会重复写。轮次已经结束（比如被中断）就不写。
2. **推送**（尽力）：写完命令后 `flow` 取这个沙箱所有 `pending` 的命令 → `sandbox.EnsureAwake`（经厂商 API 叫醒）→ `sandbox.DeliverCommands` 推过去。沙箱存进 SQLite 后在应答里带上已存的 ID，`conversation` 把它们标成 `delivered`。推送失败只靠 outbox 的几次重试。
3. **兜底拉取**：沙箱启动、重连时各拉一次，之后每 30 秒一次：`PullCommands` 返回发给它的 `pending` 命令，存好后 `AckCommands`。确认的应答丢了，下次还会拉到，按 ID 去重。
4. **claim**（只有开一轮的命令）：沙箱按会话的 `seq` 依次 `ClaimCommand(id, instance_id)`。`conversation` 的事务先 `SELECT … FOR UPDATE` 锁住会话行（和其他改会话的写入一样，claim 和中断因此排成先后），命令是 `pending` 或 `delivered` 就改成 `claimed`，并把 `instance_id` 记到轮次上，回“可以执行”；已经 `cancelled` 就回“已取消”。重复 claim 返回同一个结果。
5. **执行**：沙箱拿到“可以执行”后调执行器 `Open`（需要时）和 `Send`。从这里起这一轮就算派发出去了，成败由执行上报带结果标识报回（C24），server 不重派。

**控制命令**：中断、steer、回答交互、切换权限级别、停止后台任务、关闭原生会话，都在各自的写事务里写一条命令和 outbox `conversation.command_created`（门铃，触发第 2 步），经第 2、3 步送达，沙箱收到就调执行器，不 claim，`delivered` 就是终态。中断还没 claim 的轮次（包括命令还没写的）不发命令：轮次改成 `interrupted`、它的命令改成 `cancelled`、排队的下一条接着开，沙箱 claim 时被拒，丢掉这条。删会话时有活跃的原生会话就写一条 `close`。

**`payload` 的格式**：JSON，字段名和 `batonai.executor.v1` 的请求一致（snake_case），沙箱用 protojson 解码；不重复 `native_session_id`，它在命令本身上。开一轮的 `payload` 是 `{open: OpenRequest, send: SendRequest}`。这一轮换掉的旧原生会话，在换的同一个事务里写一条 `close`，排在这一轮的命令前面。改权限级别时有活跃的原生会话就写 `set_permission_mode`。

**失败**：执行器拒绝 `Open`、`Send` 时，沙箱调 `FailCommand`，server 把这一轮结束成 `failed`、排队的下一条接着开。开一轮的命令一直没写成（outbox 重试用完）：consumer 每分钟检查一次，在跑超过 5 分钟还没有命令的轮次结束成 `failed`（`303008`）。

**不进命令表的**：只改 server 数据的操作（建会话、改标题、置顶、归档、已读、改排队的消息）；要拿返回值的只读查询（`GenerateTitle`、`ListModels`、`Probe` 等），由 `sandbox` 模块直接调用。

```proto
// 示意。server → 沙箱（②，沙箱实现）
rpc DeliverCommands(DeliverCommandsRequest) returns (DeliverCommandsResponse);  // 应答带已存进 SQLite 的命令 ID
// 沙箱 → server（③，conversation 模块，google.api.http；调用方必须是 kind=sandbox，只能操作自己的 sandbox_id）
rpc PullCommands(PullCommandsRequest) returns (PullCommandsResponse);   // 发给自己的 pending 命令
rpc AckCommands(AckCommandsRequest) returns (AckCommandsResponse);      // pending → delivered
rpc ClaimCommand(ClaimCommandRequest) returns (ClaimCommandResponse);   // id、instance_id → execute / cancelled
rpc FailCommand(FailCommandRequest) returns (FailCommandResponse);      // 执行器拒绝了 Open / Send
```

实际接口：server → 沙箱是 `proto/batonai/sandbox/agent/v1/command.proto`；沙箱 → server 是 `conversation/v1` 的 `POST /v1/commands/pull`、`/v1/commands/ack`、`/v1/commands/{command_id}/claim`、`/v1/commands/{command_id}/fail`。

跨模块的操作放在 `flow`（S18），由 consumer 触发：

| `flow`       | 做什么                                                                                                                                         | 失败了谁再触发                      |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| 推送命令     | 见上面第 2 步。期 2 起，开一轮前向 `agent`、`memory`、`delegation` 取启动配置的各部分，交给 `conversation` 合并后写进命令（`turn/prepare.go`） | outbox 重投几次；之后靠沙箱兜底拉取 |
| 处理一轮结束 | `conversation` 写下结束时，在同一个事务里写 outbox → `delegation` 判断是否交回上级、提交唤醒（期 3）；标题还没生成时调执行器 `GenerateTitle`   | outbox 重投                         |

上报接口只负责存好事件和确认，一轮结束后的事都经 outbox 异步做，不在确认之前做（server 设计第 11 节）。

**期 1 的启动配置**：期 1 还没有 `agent` 模块。主会话用内置助理的说明（daemon 迁移里写入的 `router` 定义，搬成 `conversation` 里的常量），不带技能、记忆和委派工具。`DisableNativeSubagents` 由 `conversation` 对所有会话固定设为真（`turn/prepare.go`）。

### 7.2 表（草案）

`conversation` 的表从 daemon 的 baseline 改写到 PostgreSQL，结构基本照搬，只列不同的地方：

- 每张表加 `workspace_id`；会话加 `sandbox_id`（这个会话在哪个沙箱里跑）。
- 会话加 `report_instance_id`、`acked_report_seq`（5.3）。不另建游标表。
- 轮次加 `instance_id`：这一轮派发到了哪个执行器实例（claim 时记下），7.6 用它判断这一轮是否随旧实例一起没了。
- 会话加 `last_command_seq`：分配命令的 `seq`，和事件的 `last_seq` 是两条序列。
- 会话加 `closed_at`、`close_reason`（`sandbox_replaced` / `sandbox_deleted`）：持久盘没了时结束会话（C27）。
- 取值不写 `CHECK`、部分索引不写状态常量、不用触发器（C8）。`turn_running`（一个会话最多一轮在跑）这类约束改在代码里、写入时的条件更新里保证。
- 事务只在仓储方法里，只包本模块的写入（S16）。

命令表（C22）：

```sql
CREATE TABLE conversation.command (
    id                TEXT PRIMARY KEY,     -- uuid，沙箱按它去重
    workspace_id      TEXT NOT NULL,
    session_id        TEXT NOT NULL,        -- 不加外键：删会话时写的 close 命令要留下来送达
    sandbox_id        TEXT NOT NULL,        -- 生成时从会话复制，按沙箱拉取用
    seq               BIGINT NOT NULL,      -- 会话内递增，沙箱按它的顺序开轮次
    kind              TEXT NOT NULL,        -- turn / steer / respond / interrupt / set_permission_mode / stop_background_tasks / close
    turn_id           TEXT NOT NULL,        -- turn：要开的这一轮；控制命令：作用在哪一轮；close 为空
    native_session_id TEXT NOT NULL,
    payload           TEXT NOT NULL,        -- 生成时就定下的执行器请求（JSON，见 7.1）；附件只存 resource_id，下发时再签 URL
    status            TEXT NOT NULL,        -- pending / delivered / claimed / cancelled
    created_at        TIMESTAMPTZ NOT NULL,
    delivered_at      TIMESTAMPTZ,
    claimed_at        TIMESTAMPTZ,
    UNIQUE (session_id, seq)
);
CREATE INDEX conversation_command_sandbox_idx ON conversation.command (sandbox_id, status, created_at);
```

- 消息的正式记录仍在 `session_submission`、`message`；`payload` 里是生成那一刻的副本，故意不跟着改。
- 结束了的命令（`claimed`、`cancelled`，以及控制命令的 `delivered`）留 7 天，由 consumer 的定时任务删除。

`sandbox` 的表（`0005_sandbox.sql`）：

```sql
CREATE TABLE sandbox.sandbox (
    id                  TEXT PRIMARY KEY,
    workspace_id        TEXT NOT NULL,
    user_id             TEXT NOT NULL,
    kind                TEXT NOT NULL,
    vendor              TEXT NOT NULL,          -- agent37 / e2b
    vendor_instance_id  TEXT NOT NULL,
    endpoint_url        TEXT NOT NULL,
    control_key         TEXT NOT NULL,          -- 期 1 明文（C26）
    state               TEXT NOT NULL,          -- server 决定的生命周期：provisioning / running / paused / deleted
    status              TEXT NOT NULL,          -- 以下四列只由 Register、ReportStatus 整体覆盖写
    idle                BOOLEAN NOT NULL,
    reason              TEXT NOT NULL,
    version             TEXT NOT NULL,
    reported_at         TIMESTAMPTZ,
    instance_id         TEXT NOT NULL,          -- 当前的执行器实例（C19）
    instance_started_at TIMESTAMPTZ,
    disk_id             TEXT NOT NULL,          -- 沙箱上次 Register 带的持久盘身份（C27）
    created_at          TIMESTAMPTZ NOT NULL,
    updated_at          TIMESTAMPTZ NOT NULL,
    UNIQUE (vendor, vendor_instance_id)
);
CREATE INDEX sandbox_workspace_created_idx ON sandbox.sandbox (workspace_id, created_at DESC);
CREATE INDEX sandbox_user_idx ON sandbox.sandbox (user_id);
```

- `state` 只由 server 写，`status`、`idle`、`reason` 只由沙箱上报写，两边不互相覆盖。判断能不能接活先看 `state`，是 `running` 才看 `status` 和 `idle`；`reported_at` 说明快照有多旧。
- `instance_id`、`instance_started_at` 更新时带条件“新的启动时间更晚”，晚到的旧实例不会把它改回去。
- 删除是软删除（`state` 改为 `deleted`），会话还引用着 `sandbox_id`，但已被结束（C27）。期 1 每个用户一个沙箱，建会话时由 server 选，客户端不传 `sandbox_id`。
- 同一行沙箱换厂商实例时，`vendor_instance_id`、`endpoint_url`、`control_key` 一起换，`instance_id`、`disk_id` 清空，同一事务写 outbox `sandbox.disk_lost`。
- 沙箱令牌不存：它是签名令牌，校验不查库。

`conversation` 在 Redis 里的键（草案，C16）。只由 `conversation` 的仓储读写，同一个会话的键用同一个 hash tag，Lua 脚本能一次改完：

| 键                                | 内容                                                                        | 什么时候删                                      |
| --------------------------------- | --------------------------------------------------------------------------- | ----------------------------------------------- |
| `conv:{<会话 ID>}:report`         | 当前的 `instance_id`、Redis 这边确认到的上报序号                            | 和会话一起删；24 小时没更新就过期               |
| `conv:{<会话 ID>}:item:<条目 ID>` | 累计的 `text`、`output`，它们的 UTF-16 长度，最近一次 `item.updated` 的内容 | 条目写进 PostgreSQL 之后删；24 小时没更新就过期 |

Redis 只存进行中的状态，丢了不影响已经完成的条目；Redis 重启只会让进行中的条目回退到上一次写进 PostgreSQL 的样子，等 `item.completed` 到了再补全（C12 的尽可能上报）。

`memory` 的表（期 2，草案）：

```sql
CREATE TABLE memory.entry (
  id           TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  agent_id     TEXT NOT NULL,          -- 哪条智能体定义的记忆
  path         TEXT NOT NULL,          -- 条目在这份记忆里的路径，模型按它读写
  title        TEXT NOT NULL,
  description  TEXT NOT NULL,
  source       TEXT NOT NULL,
  body         TEXT NOT NULL,          -- 可搜索的正文，memory_search 用；和 resource 里的文件内容一致
  resource_id  TEXT NOT NULL,          -- 正文文件，存在 resource（namespace 为 agent）
  size         BIGINT NOT NULL,
  version      BIGINT NOT NULL,        -- 乐观锁：写入时带上读到的版本
  created_at   TIMESTAMPTZ NOT NULL,
  updated_at   TIMESTAMPTZ NOT NULL,
  UNIQUE (agent_id, path)
);

-- 回收站单独一张表：删除时从 entry 挪过来，同一路径可以有多份旧版本，原路径可以马上写新条目
CREATE TABLE memory.trashed_entry (
  id           TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  agent_id     TEXT NOT NULL,
  path         TEXT NOT NULL,
  title        TEXT NOT NULL,
  description  TEXT NOT NULL,
  source       TEXT NOT NULL,
  body         TEXT NOT NULL,
  resource_id  TEXT NOT NULL,
  size         BIGINT NOT NULL,
  trashed_at   TIMESTAMPTZ NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL,
  updated_at   TIMESTAMPTZ NOT NULL
);
```

- 记忆正文改一次就存一份新的 `resource`，`entry.resource_id` 换成新的。旧的正文由 `memory` 主动调 `resource` 删除（`resource` 不会自己删）。
- 正文同时存在 `body` 和 `resource` 里：搜索用 `body`，文件形态（导出、挂载）用 `resource`（C3）。全文检索的方式期 2 再定。
- `MEMORY.md` 这类索引文件不单独存，按 `entry` 现算。每个会话的快照和“已告知的位置”存在 `memory.session_snapshot`（字段在期 2 设计）。

### 7.3 接收上报

`conversation` 的上报接口收到一批事件后，按会话、按上报序号依次处理，**存好才确认**。事件分两类，存的地方不同（C16）：

| 类别         | 事件                                                                                                   | 存在哪                         | 变更流水、会话 `seq` |
| ------------ | ------------------------------------------------------------------------------------------------------ | ------------------------------ | -------------------- |
| 进行中的状态 | `item.delta`、`item.updated`                                                                           | Redis（7.2 的键）              | 不写、不占           |
| 定下来的事   | 其余 9 种：`turn.*`、`item.started/completed`、`interaction.*`、`background_task.changed`、`session.*` | PostgreSQL，一个仓储方法的事务 | 写、占               |

每个会话的这一段事件，切成“连续的进行中状态”和“连续的定下来的事”几小段，依次处理：

1. **检查序号**：确认位置取 Redis 和 PostgreSQL 两处里较大的那个（同一个 `instance_id` 下）。已确认的跳过；`first_seq` 不等于“已确认 + 1”就拒绝这个会话的这一段（6.2）。
2. **进行中的状态写 Redis**：一个 Lua 脚本里检查序号、合并、推进 Redis 的确认位置。合并规则照 daemon（`conversation/ingest.go` 的 `recordItem`、`tasks.go` 的 `keepStreamed`）：增量追加到对应字段；`item.updated` 不带文字时保留已有的文字。脚本返回追加前的长度，作为推送的 `offset`（7.4）。
3. **定下来的事写 PostgreSQL**：`SELECT … FOR UPDATE` 锁住会话行，再检查一次序号，写对应的表、分配会话 `seq`、写变更流水，更新会话的 `report_instance_id`、`acked_report_seq`，提交。
   - `item.completed`：直接覆盖条目快照（照 daemon），提交后删掉这个条目的 Redis 键。
   - `turn.completed`（以及 7.6 的中断）：这一轮里还没完成的条目，先从 Redis 读出累计的内容，在同一个事务里写进条目快照（“保持最后收到的样子”），提交后删掉它们的 Redis 键。
4. 每一小段存好后发推送（7.4）。整段处理完回 `ack`，`acked_seq` 是存好的最后一个。中途某一小段失败，只确认到它之前，沙箱从下一个重发。

**为什么不在进程里攒**：相邻的两批可能落到不同的 core 副本上（6.1），进程里的缓冲别的副本看不到。Redis 是各副本共用的，Lua 脚本和行锁保证同一段不会被重复应用。

**读条目**：客户端读一轮里的条目时，`conversation` 读 PostgreSQL 的快照，没完成的条目再叠上 Redis 里的累计内容。

**无效事件**：一个事件校验不过（比如字段缺失、条目种类不认识），写日志，照样确认，把这一轮记为失败，并写一条中断命令让执行器停下这一轮（7.1）。不能拒绝整批，否则沙箱会一直重发同一批，后面的 `turn.completed` 永远到不了。这对应 daemon 现在“记下失败、结束这一轮、关掉句柄”的做法（`conversation/ingest.go`）。

**归属校验**（期 2）：事件里出现的 `resource_id`（agent 生成的图片）必须是 `conversation` 为这个会话签发上传时记下的。`resource` 本身不存归属（resource 设计 R1），不能只凭 ID 信任沙箱（§9.11.10：agent 读得到所有凭据）。

**变更流水的清理**：照 daemon 留一天（`conversation/recovery.go` 的 `EventRetention`），由 consumer 的定时任务按时间删除。

### 7.4 推送给客户端

server 设计 5.1 写的是“推送只是提示”。逐字增量必须带着内容推，否则客户端每收到一个字都要重新读。所以推送分两种（C10，要修订 server 设计 5.1）：

| 种类 | 带什么                                                                                                                                                               | 客户端怎么处理                                                                                                           |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| 提示 | 会话 ID、最新的会话 `seq`                                                                                                                                            | 按 `seq` 补读，和现在一样                                                                                                |
| 增量 | 会话 ID、条目 ID，再加上二者之一：追加（字段 `text` 或 `output`、追加的内容、`offset`，即这段接在第几个位置之后）；替换（`item.updated` 之后这一条进行中的完整内容） | 追加：本地这条这个字段的长度等于 `offset` 就直接接上，对不上就丢掉、读这一条。替换：直接换掉。增量可以丢，最终以条目为准 |

- **`offset` 的单位是 UTF-16 码元**（JavaScript 字符串的 `length`），server 按同样的单位算。中文、表情在 Go 和 JS 里按字节或按 rune 数会对不上。
- 增量在 Redis 写好之后推，提示在 PostgreSQL 提交之后推。
- 进行中的状态不进变更流水，不占会话 `seq`（7.3），所以客户端漏了增量时读的是这一条（PostgreSQL 的快照叠上 Redis），不是变更流水。

### 7.5 工具回调

记忆和委派的工具现在由 daemon 的 stdio MCP 子命令提供（`modules/memory/mcp.go`、`modules/delegation/mcp.go`），它回调 daemon 的本机接口，带会话级的工具令牌（business-layer-design 第 6 节）。云端改为：

- 启动配置里的 MCP 服务换成执行器二进制的同名子命令，回调地址是 gateway，令牌由 `conversation` 按会话签发，gateway 用同一套机制校验（server 设计 5.1 的“多种令牌”）。
- 工具接口归各自的模块：`memory_*` 归 `memory`（期 2），`delegation_*` 归 `delegation`（期 3）。每个模块在自己的接口里检查令牌对应的会话。
- 令牌只能操作这一个会话能操作的东西（§9.11.10：agent 读得到环境变量）。

期 1 的启动配置里不带这两组工具。

### 7.6 恢复

**执行器换了实例**。server 从这几处知道：`hello` 或某个命令的返回带了不同的 `instance_id`，并且 `started_at` 比记下的更晚（更早的是晚到的旧消息，忽略）；命令返回“原生会话不存在”时，沙箱程序会随后发 `hello`。`sandbox` 记下新实例，`conversation` 对这个沙箱里、轮次的 `instance_id` 不是新实例的会话收尾，照 daemon 现在重启后的做法（`conversation/recovery.go`）：

| 收尾的对象                             | 处理                                                                                                                       |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 正在跑的那一轮                         | 标为中断，原因 `agent_daemon_restarted`（`turn/completion.go`）                                                            |
| 已记下的条目                           | 保持最后收到的样子：没完成的条目把 Redis 里的累计内容写进快照（同 7.3 的 `turn.completed`）（daemon 也不单独改条目的状态） |
| 进行中的后台任务                       | 标为取消                                                                                                                   |
| 已记下、没回答的审批和提问             | 标为“已脱离”，仍然可以回答                                                                                                 |
| 排队                                   | 暂停，原因 202014，等用户继续；子会话由 `delegation` 恢复（期 3）                                                          |
| 还在 pending、没拿到原生引用的原生会话 | 退役（`turn/native.go` 的 `StaleAfterRestart`）。下一轮以 `recovery` 原因开新的原生会话，并带交接内容                      |
| 其他原生会话                           | 保留。下一次命令前重新 `Open`，带上原生引用                                                                                |

收尾之后推一个提示。

**持久盘没了**（C27）。沙箱程序首次启动时生成 `disk_id`，写进 `<home>/sandbox/disk_id`（root 只读，agent 读不到也改不了，架构 9.11.10），之后只读不写；新盘或被清空的盘没有这个文件，会得到新的 `disk_id`。server 从三处知道盘没了，都在同一事务写 outbox `sandbox.disk_lost`（`{sandbox_id, reason, at}`）：

- Register 带的 `disk_id` 和记下的不同（记下的为空时只记下）。`flow` 在 Register 返回前就结束旧会话；沙箱的命令队列等 Register 成功才开始拉取、执行，旧会话的命令不会在新盘上跑。
- 叫醒时厂商说实例不存在：`sandbox` 新建一个厂商实例，同一行换掉 `vendor_instance_id`，清空 `disk_id`。
- 删除沙箱。

`flow` 收到后让 `conversation` 结束这个沙箱里 `at` 之前建的会话：没 claim 的命令取消，正在跑的那一轮中断（`303009`），排队清掉，后台任务取消，没回答的交互取消，写 `closed_at`、`close_reason`，推一个提示。之后发消息、steer、回答交互、改运行参数都返回 `303009`；改标题、置顶、归档、删除照常。

**其他情况**：

| 情况                               | server 怎么发现                                                  | 怎么处理                                                       |
| ---------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------- |
| provider 拒绝续接（原生记录丢了）  | 失败事件，原因 `resume_rejected`（`turn/native.go` 的 `LostOn`） | 原生会话标为丢失，下一轮以 `recovery` 原因开新的，并带交接内容 |
| 断线                               | WebSocket 断开                                                   | 不处理。沙箱重连后续传，执行器的缓冲还在                       |
| 沙箱暂停又恢复                     | 沙箱的状态上报                                                   | 不处理。执行器的内存还在，接着发                               |
| 推送失败、确认收到的应答丢了       | 命令一直是 `pending`                                             | 沙箱兜底拉取时重新拿到，按 ID 去重（7.1）                      |
| claim 的应答丢了                   | 沙箱没收到结果                                                   | 沙箱用同一个 ID 再 claim，返回同一个结果（7.1）                |
| claim 之后、执行中沙箱或执行器崩溃 | 新实例的 `hello`                                                 | 按上面“执行器换了实例”结算，不重跑（C24）                      |

**例子**：会话 C 在实例 I1 里跑第 T1 轮。server 确认到 9 号：思考已完成，`go test` 已完成（退出码 1），回复停在半句“测试失败是因为”。10–16 号（改 `foo.go`、回复的剩余部分、一个审批）还在执行器内存里，执行器崩溃了：

- 执行器被拉起，新实例 I2，沙箱发 `hello{I2}`。T1 的 `instance_id` 是 I1，按上表收尾：T1 中断，回复停在半句，排队暂停，推一个提示。
- 用户看到“这一轮中断了”和半句回复，看不到改 `foo.go` 那一步，但文件确实改了。
- 用户点继续：server 开新的一轮、写命令，`payload` 里的 `Open` 带上原生引用。原生对话记录还在沙箱磁盘上时（只是执行器崩溃，最常见），provider 能续接，agent 自己记得改过 `foo.go`；原生记录也没了时，provider 拒绝续接，走 `recovery` 加交接，交接只覆盖 server 记到的部分。
- 如果 T1 是这个会话的第一轮，崩溃时连原生引用（`session.updated`）都还没确认，原生会话还在 pending：按上表退役，下一轮直接走 `recovery` 加交接。

**交接内容由 server 生成**：把 daemon 的 `turn/history.go`（最近 20 条消息，每条最多 8000 字）搬到 `conversation`，按 server 存的消息和回复生成，随 `Send` 的 `Input` 带下去。

## 8. 网络和区域

- server 在腾讯云广州（C5），对外的域名需要备案。
- 沙箱在海外，②、③、⑤ 都跨境：
  - WebSocket 会被断开，靠第 6 节的续传保证不丢事件；客户端看到的逐字输出可能卡顿。
  - 推送会失败，靠沙箱兜底拉取和命令 ID 去重（7.1）。
  - 附件的下载、上传走 COS 广州的预签名 URL，大文件会慢。需要时再评估 COS 全球加速域名（第 11 节）。
- 实测项（期 1 验收时一起做）：沙箱到 gateway 的往返时间、断线频率、命令超时的比例、一轮逐字输出的端到端延迟。

## 9. 随之改的文档

2026-12-14 已改下面几处（不另开文档）。架构文档 §9.11 里已实施的部分，标为“调整（待实施）”，代码按本文实施时再改：

| 位置                        | 改了什么                                                                                                                                                                                                                 |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 架构文档 §9.11.6            | `daemonprocess` 拉起的是执行器，握手行多了 `instance_id` 和 `started_at`，意外退出总是重启；`daemonproxy` 不再转发 daemon 的业务 Connect 和 `/stream`，改为转发执行器服务和 provider 登录；上报改为 WebSocket（第 6 节） |
| 架构文档 §9.11.8            | 空闲的数据来源改为执行器的 `GetStatus`（5.4）；补上“事件确认完才报 `idle`”                                                                                                                                               |
| 架构文档 §9.11.13、§9.11.15 | 待定项指向本文                                                                                                                                                                                                           |
| 架构文档 §9.8               | 登记新词：执行器、上报序号、`instance_id`（执行器实例）                                                                                                                                                                  |
| server 设计 1.1             | “推送只是提示”改为两种推送（C10）                                                                                                                                                                                        |
| server 设计 5.1、5.5、S20   | gateway 的上行流（6.1）；上行流不能用 `google.api.http` 声明，生成器要加一种声明方式                                                                                                                                     |
| server 设计第 6 节 infra    | 加 Redis：`conversation` 存条目进行中的状态（C16、7.2）                                                                                                                                                                  |
| server 设计 S25             | 沙箱调 server 除了 REST，还有上报用的 WebSocket（C6）                                                                                                                                                                    |
| server 设计第 15 节         | “会话模型的迁移”“对接沙箱”两行指向本文                                                                                                                                                                                   |
| server 设计第 1 节、1.1     | 第二次修订：规则 2 的“沙箱不排队”、1.1 的“沙箱不轮询、不领活”改为命令表下发（C21–C25）                                                                                                                                   |
| 架构文档 §9.11.2            | 第二次修订：指令改为推送加兜底拉取，开一轮前 claim（C22、C23）                                                                                                                                                           |
| 架构文档 §9.11.9            | 第二次修订：`sandbox/` 目录下多一个命令队列的 SQLite（C25）                                                                                                                                                              |

## 10. 代价

- **本机必须联网、登录才能用 agent**（C20）：本机不再执行 agent，会话数据也只在 server。换来的是会话的业务规则只有 server 一份实现。
- **沙箱多了状态**（C25）：沙箱程序有了自己的 SQLite 命令队列，不再是纯转发；但它丢了也不影响正确性，server 上的命令表才是准的。
- **daemon 的执行层要保持“无业务”**：`agentrun` 以后加能力时，不能依赖业务表，否则执行器用不了。

## 11. 待定

**还没定的**：

| 事项                           | 现状和倾向                                                                                                                                          |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| 执行器实例和 device 绑定       | 用户 2026-12-14 决定：上云做完后再讨论（C19）。server 现在没有 device 的概念                                                                        |
| 每个沙箱的轮次上限             | 期 1 不做（C14）。一个沙箱里同时跑的会话多了，provider 进程会占满沙箱的内存和 CPU；要限制时由 server 准入                                           |
| 期 1 对话的工作目录            | 默认目录由谁在沙箱里建、代码仓库从哪来，还没定（server 设计第 15 节：代码仓库是否只支持 git 待定）                                                  |
| 沙箱令牌过期                   | 令牌过期后 WebSocket 认证不过，未确认的事件会一直堆着，沙箱也一直不空闲。依赖令牌续期（server 设计第 15 节）和暂缓的“死亡检测”，期 1 先记为已知风险 |
| 执行器缓冲的上限               | 建议 64 MiB，满了按中间过程合并（C12）；期 1 实测后再调                                                                                             |
| 完整上报                       | 期 1 不做（C12）。要做时在执行器里加本地发件箱（存在沙箱持久目录），确认后删除                                                                      |
| Redis 的部署                   | 腾讯云 Redis 广州，和 gateway 登记连接（server 设计 5.1）共用一个实例还是分开，待定。进行中的状态不要求持久化                                       |
| 上报帧的编码                   | 建议 protobuf 二进制；也可以 JSON，和其他接口一致                                                                                                   |
| 批量和在途窗口                 | 建议一批 256 个事件或 256 KiB，最多 8 批在途，期 1 实测后再调                                                                                       |
| 执行器记住的命令 ID 数         | 建议每个原生会话各类留最近 64 个                                                                                                                    |
| outbox 的实现                  | server 设计第 15 节：第一期可以先用数据库实现                                                                                                       |
| 工具令牌的有效期和吊销         | 跟着沙箱令牌一起定（server 设计第 15 节）                                                                                                           |
| 执行器 proto 放哪              | 建议 `proto/batonai/executor/v1`                                                                                                                    |
| server 模块的名字              | `conversation`、`agent`、`memory`、`delegation`，实施时按 §9.8 核对                                                                                 |
| 记忆的全文检索、每个会话的快照 | 期 2 设计                                                                                                                                           |
| COS 全球加速                   | 附件跨境慢的时候再评估                                                                                                                              |

## 12. 分期和验收

| 期  | 内容                                                                                                                                                                                                                                                                                                                                                                                   | 验收                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | 执行器：`daemon/cmd/executor`、执行器服务、上报流和缓冲、`GetStatus`、provider 登录。沙箱程序：拉起执行器、转发命令、WebSocket 上报、按 `GetStatus` 判断空闲。gateway：上行流、增量推送。沙箱程序的 SQLite 命令队列和 claim。server：`sandbox`（Agent37 创建）、`conversation`（不含附件，进行中的状态存 Redis；命令表）、outbox。启动配置只有内置助理的说明，不带技能、记忆和委派工具 | 在沙箱里登录 provider、建一个会话、发消息，客户端实时看到逐字输出；断网 30 秒后恢复，事件一条不丢、不重复；推送丢了，30 秒内靠兜底拉取送达；claim 的应答丢了，重试后不会开第二轮；一轮还没 claim 时中断，这一轮不会执行；执行器在一轮中被杀掉，这一轮标为中断，下一轮能继续；第一轮刚开始就杀掉执行器，下一轮走 `recovery`；删掉原生对话记录后，下一轮走 `recovery` 并带上交接内容；沙箱暂停再恢复后能继续；一轮进行中重启 Redis，这一轮能正常结束，完成的条目内容完整 |
| 2   | server：`agent`、`memory`（含记忆工具）；附件和 agent 生成的图片走 `resource`（含归属校验）                                                                                                                                                                                                                                                                                            | 预设智能体的说明和技能生效；记忆的读写、搜索经工具回调落到 server，换一个沙箱后仍然在；发带附件的消息，provider 能读到附件；伪造别的会话的 `resource_id` 会被拒绝                                                                                                                                                                                                                                                                                                      |
| 3   | server：`delegation`（含委派工具、交回和唤醒、提问转交、授权）                                                                                                                                                                                                                                                                                                                         | 主会话派出子任务，子任务的提问转给上级或用户，完成后唤醒上级；执行器重启后，子任务由 `delegation` 恢复                                                                                                                                                                                                                                                                                                                                                                 |

每一期内部的任务拆分和顺序，在开始那一期时再写。
