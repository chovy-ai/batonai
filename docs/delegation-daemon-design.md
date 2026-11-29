# 主会话和子任务 · daemon 子方案

> 日期：2026-11-29
> 状态：方案已逐项讨论确认，尚未实现
> 总览：[主会话和子任务（方案二）总览](delegation-plan.md)。决定的编号（E1–E29、F1–F5）见总览 §4
> 前提：方案一已实现（PR #95）。本文的“现状”指方案一合并之后的代码
> 说明：文中的 Go 和 SQL 是示意，没有编译和执行过；名字以实现时对过词汇表（`docs/architecture.md` §9.8）为准

---

## 1. 结论

1. 新增业务模块 `modules/delegation`。它接管现在写在普通会话模块里的委派和唤醒，并增加：派给智能体、给已有子任务再发消息、提问和授权的去向。
2. 新增底层模块 `infra/sessioncontext`，只有两种能力：读会话、给会话发一条消息。
3. `infra/agentrun` 改四处：全局运行上限改为排队等待；排队记录增加“只给模型的内容”；`delegation` 类消息不占排队上限；非归属方提交时通知归属方。同时删掉“子会话第一轮结束时结算卡片”和“运行中子任务数”。
4. 智能体模块接入排队，删掉旧的直接发送接口。IM 设为不可用。
5. 普通会话模块删掉自己的委派代码，新增“创建子对话”“停掉子对话的一轮”和“提交后通知”三个接口。

## 2. 架构图

一次完整的派发和唤醒。虚线是提交后的通知。

```mermaid
sequenceDiagram
  participant M as 主会话的模型
  participant T as 委派的 MCP 工具
  participant D as modules/delegation
  participant O as 子会话所属的模块
  participant S as infra/sessioncontext
  participant R as infra/agentrun

  M->>T: 创建（派给谁、标题、任务）
  T->>D: CreateTask
  Note over D: 事务外先检查目标（查 provider 的模型是 IO）
  Note over D,R: 以下在同一个事务里
  D->>O: 创建子会话
  O->>R: CreateChild（子会话和主会话里的委派条目）
  D->>D: 写 delegation_task、delegation_round
  D->>S: Send（任务，带主会话当前的权限）
  S->>R: Submit
  Note over D,R: 事务提交后才启动子任务、推送界面
  D-->>T: 子任务 ID
  T-->>M: 子任务 ID

  R-->>O: 子会话这一轮结束（OnEvents）
  O-->>D: 提交后通知
  D->>S: 读结论
  D->>S: Send 给主会话（唤醒，不展示）
  S->>R: Submit
  R-->>M: 主会话开新的一轮
```

## 3. 模块的调用方和职责

### 3.1 `infra/agentrun`

调用方：普通会话模块、智能体模块、任务面板模块、`infra/sessioncontext`、委派模块（只读，加两个子会话原语）。

| 负责                                                     | 不负责                                  |
| -------------------------------------------------------- | --------------------------------------- |
| 会话、轮次、消息、事件、提问授权的存储和运行             | 子任务什么时候算结束、要不要唤醒        |
| 排队：接受输入、按顺序发出、暂停和恢复、立即发送         | 卡片的状态                              |
| 全局同时运行的上限，以及到上限时的等待和补位             | 谁可以给谁发消息                        |
| 父子会话的关系、主会话里的委派条目、停掉子会话指定的一轮 | 停主会话时要不要停子任务（不连带，5.4） |

### 3.2 `infra/sessioncontext`（新增）

调用方：委派模块（读结论、读步骤、发消息、替换或撤回还在排队的系统消息）。以后需要“让模型读另一个会话”或“系统给会话发消息”的功能也用它。

`agentrun.ReferenceMessages`（会话引用、旁支用的消息摘录）不挪进来，见 5.5。

| 负责                                                           | 不负责                                                                   |
| -------------------------------------------------------------- | ------------------------------------------------------------------------ |
| 把一轮的原始事件整理成给模型读的内容：结论、步骤列表、单个步骤 | 权限判断（谁可以读谁）。由调用方做                                       |
| 给任意会话提交一条消息，并保证归属方收到通知                   | 消息的含义（任务、打回、唤醒、提问）。它只负责送达                       |
|                                                                | 存储。它没有自己的表，只调用 `agentrun` 的接口，不直接查 `agentrun` 的表 |

### 3.3 `modules/delegation`（新增）

调用方：委派的 MCP 工具（主会话里的模型）；桌面端（卡片上的读取和操作）；两个会话模块的提交后通知。

| 负责                                                               | 不负责                                 |
| ------------------------------------------------------------------ | -------------------------------------- |
| 子任务的记录：谁派给谁、主会话给它发过哪些消息、每条的结果         | 子会话怎么运行、怎么排队               |
| 工具接口：目标列表、创建、发送、读取、取消、回答                   | 创建子会话这一行（调用所属模块）       |
| 一轮结束时唤醒主会话，合并多个结果                                 | 任务该怎么写、结果算不算合格（提示词） |
| worker 的提问给谁；“本会话所有子任务都允许”的授权                  |                                        |
| 每次发送前取主会话的权限级别                                       |                                        |
| 给界面的子任务状态和推送                                           |                                        |
| 主会话删除时连带删除它的子任务会话，并清理自己的记录（9.7）        |                                        |
| 工具的启动配置和固定说明的内容（定义在契约里，组装时交给会话模块） |                                        |

### 3.4 `modules/agentconversation`（普通会话）

| 这次新增                                                                  | 这次移走                                                                                                 |
| ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| 创建子对话、停掉子对话指定的一轮、删除子对话的接口；删除前的登记点（7.2） | 委派的工具接口、MCP 进程、读结果、放唤醒消息、连带删除子对话（`DeleteChildren`）、停止一轮时连带停子任务 |
| 提交后通知（`ObserveEvents`）                                             | 回调里“`kind` 是 `delegation` 时读子任务结果”这一支                                                      |
| 启动配置里委派工具的内容改为用组装时传进来的参数                          | 对话摘要里的 `running_delegations`                                                                       |
| 子对话改按“会话有父会话”识别，不再只看 `parent_conversation_id`（7.2）    |                                                                                                          |

### 3.5 `modules/agent`（智能体）

| 这次新增                                                                   | 这次移走                                 |
| -------------------------------------------------------------------------- | ---------------------------------------- |
| 实现“准备一轮”的回调：读智能体定义、组装启动配置、准备记忆                 | 旧的直接发送接口 `Send` 和“会话忙”的错误 |
| 提交到队列、队列操作的接口                                                 |                                          |
| 创建作为子任务的智能体会话、停掉它指定的一轮、删除它的接口；删除前的登记点 |                                          |
| 按 `agentrun` 会话 ID 查智能体会话（委派模块只知道这个 ID）                |                                          |
| `agent_session` 上记录会话的来源                                           |                                          |

### 3.6 `modules/issue`（任务面板）、`modules/im`

任务面板不变，仍然直接调用 `agentrun.Send`。IM 设为不可用，见 §10。

## 4. 目录结构

```
daemon/internal/
├── infra/
│   ├── agentrun/                     改：agentrun.go（契约）、agentrunimpl/queue*.go、children.go、session.go
│   └── sessioncontext/               新增
│       ├── sessioncontext.go         契约
│       ├── sessioncontext.md         用词说明
│       └── sessioncontextimpl/       实现
├── modules/
│   ├── delegation/                   新增
│   │   ├── contract/                 对外契约：服务接口、状态和事件的常量、错误码、工具的启动配置和固定说明
│   │   ├── module.go                 组装；向两个会话模块登记通知
│   │   ├── mcp.go                    `batonai mcp delegation` 子命令的入口（由 agentconversation/mcp.go 挪来）
│   │   └── internal/
│   │       ├── service/              Connect 接口（工具用的、界面用的）、MCP 进程
│   │       ├── biz/                  task（创建、发送、取消）、wake（唤醒和合并）、question、grant、recover
│   │       └── data/
│   │           ├── persistence/      五张表的查询
│   │           └── downstream/       调用 agent、agentconversation 契约的适配
│   ├── agentconversation/            改：删 internal/biz/delegation、internal/service/delegationmcp、internal/service/delegation_tool_service.go、mcp.go；contract/delegation.go 只留 ErrDelegationDeleteNotAllowed
│   ├── agent/                        改：internal/biz/session、internal/data/runtime（新增回调）、contract/session.go
│   └── im/                           改：接口返回不可用
└── shared/config/                    改：DefaultMaxRunningTurns
```

骨架用 `make new-module LAYER=module NAME=delegation` 和 `make new-module LAYER=infra NAME=sessioncontext` 生成。状态码前缀登记 `214`（委派模块）、`215`（`infra/sessioncontext`）。`infra` 引用另一个 `infra` 的契约不受检查限制（GO-LAYER-02 只禁止 `infra` 引用 `modules`、`gateway`），所以 `sessioncontext → agentrun` 合规。

## 5. `infra/agentrun` 的改动

### 5.1 全局运行上限改为排队等待（E22）

**现状。** `Manager.beginTurn`（`agentrunimpl/session.go`，由 `manager.go` 的 `Manager.Send` 调用）在事务提交之后、发送任务（`enqueueSend` 排进 `asyncjobqueue` 的那一步）真正把输入交给 provider 时检查内存里的计数 `m.running >= MaxRunningTurns`（默认 30，`shared/config.DefaultMaxRunningTurns`），超过时返回 `ErrTurnLimit`。这时这一轮已经写进数据库，发送任务失败后 `finish` 把这一轮记为 `failed`（原因 `agent_turn_limit`），队列里还有记录时按“上一轮没完成”暂停。

**改成：**

1. 默认值改为 100（`shared/config.DefaultMaxRunningTurns`）。配置项 `agents.max_running_turns` 保留。
2. 排队在决定“把一条记录开成一轮”时（`dispatchQueued` 之前，包括 `Submit` 里立即发出、`dispatchNext`、立即发送的补发）多一个条件：运行中的轮数没到上限。运行中的轮数是 `session.active_turn_id` 非空的会话数（包括任务面板直接 `Send` 的会话），在写事务里数。SQLite 同一时间只有一个写事务，所以不会超发。
3. 到上限时：记录留在队列里，状态仍是 `queued`；`Submit` 正常返回，`Turn` 为空；队列不暂停。
4. 任何一轮结束、事务提交之后，`agentrun` 做一次**补位**：找出“有排队记录、队列没暂停、没有进行中的一轮、没有在等立即发送”的会话，逐个尝试开它的下一条，直到名额再次用完。每个会话一个事务，经 `asyncjobqueue` 执行；这是 `agentrun` 自己开的事务，产生的事件照现有约定通过 `Observer.OnEvents` 交给归属方。归属方的回调返回“先不发”（例如归档的对话）时跳过这个会话。
5. 补位**不保证先后**。哪个会话先被处理、先拿到名额，就是哪个。主会话和子会话没有区别。说明：一轮结束的那个事务里，`advanceQueue` 照现有逻辑先尝试开**同一个会话**的下一条（或立即发送的那一条），这时它刚空出的名额还没被别人拿走，所以它通常能接着跑；补位只处理别的会话。这是现有逻辑加上名额条件的自然结果，不是给谁优先。
6. 启动时不需要专门补位：启动恢复会暂停所有还有排队记录的队列（`recoverQueue`，原因 `agent_daemon_restarted`），之后的发出都走用户恢复、新的提交或一轮结束这几条已有的路径。

**不受这条规则影响的：**

| 情况                                              | 行为                                                                                                                                                                       |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 直接调用 `Send` 的调用方（任务面板）              | 不排队。到上限时仍然得到 `ErrTurnLimit`，和现在一样                                                                                                                        |
| 带 `Resumes` 的提交（回答了中断的提问后重开一轮） | 不看上限，立即开。它是接着一轮已经开始的工作                                                                                                                               |
| 立即发送（`send_now`）                            | 被打断的那一轮结束时，`advanceQueue` 在同一个事务里开选中的那一条，和第 5 条一样通常用的是刚空出的名额。这时名额仍然不够（被直接 `Send` 的会话占了）的处理实现时定，见 §15 |

实现时注意：由排队开出的一轮已经在事务里判断过名额，`beginTurn` 不能对它再判断一次，否则两边的计数（数据库里的 `active_turn_id` 和内存里的 `m.running`）稍有出入就会把一轮记成失败。`beginTurn` 的检查只保留给直接调用 `Send` 的路径，所以 `Sessions` 交给 `Manager.Send` 的输入要能区分这两种来源。

### 5.2 排队记录：只给模型的内容，以及 `delegation` 类消息（E3、E13）

**现状。** 排队记录的 `item` 是归属方的 JSON，`agentrun` 只读其中的 `text`、`files`、`paths`、`kind`。`kind` 为 `delegation` 表示这是 daemon 写的唤醒消息，不是用户输入。只给模型看的内容不存，在发出时由回调返回（`TurnPreparation.Context`）。

**改成：**

1. `SubmitInput` 增加 `Context string`：只给模型的内容。存进 `agentrun_submission.context`（新列）。它不在 `item` 里，不随 `submission.updated` 推给界面，读队列的接口也不返回它。
2. 发出时，`agentrun` 把回调返回的 `Context` 和记录自带的 `context` 拼在一起交给 provider，回调返回的在前。
3. `kind` 为 `delegation` 的记录是**系统消息**，规则如下：

| 规则                       | 现状                                                                                      | 改成                                                                                                                                                   |
| -------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 占不占 100 条的排队上限    | 占（`checkAdmission` 比较 `queued_count`）                                                | 不占。提交系统消息时跳过上限检查；提交普通输入时比较的是 `queued_count - hidden_count`                                                                 |
| 用户的队列操作能不能选中它 | 替换已经被拒绝（`replaceQueued` 要求 `kind` 为空）；移除、立即发送界面不提供，daemon 不拦 | 移除、替换、立即发送都拒绝，返回参数不合法                                                                                                             |
| 重排                       | `reorder` 要求传入全部排队记录的 ID（条数等于 `queued_count`）                            | 不变：仍然传全部 ID，包括系统消息。前端只移动看得见的那些，系统消息在列表里的相对位置原样带回。daemon 不因为系统消息拒绝重排                           |
| 队列对外的条数             | 一个数                                                                                    | 两个数：全部的条数、其中系统消息的条数（`agentrun_queue.hidden_count`，新列）。`Queue` 和 `QueueState` 都带出。`Queue.submission_ids` 仍然列出全部记录 |
| 暂停和恢复                 | 一样参与                                                                                  | 不变。队列暂停时系统消息也不发                                                                                                                         |

4. 新增 `AmendSubmission`：一条系统消息还在排队时，整体替换它的文字和只给模型的内容。已经发出则返回“没有替换”。用于把后结束的子任务追加进待发的唤醒（§9.3）。
5. 新增 `WithdrawSubmission`：一条系统消息还在排队时把它标为 `removed`。已经发出则返回“没有撤回”。用于提问在发给主会话之前就被回答或关闭的情况（§9.4）。
6. `SubmitInput` 增加 `HoldReason *errs.Error`：非空时这条记录只进队列、不立刻发出（和 `Deferred` 一样），并在同一次提交里用这个原因暂停队列。用于主会话最近一轮被重启打断时的唤醒（9.3、9.8）。现在的做法是 `Deferred` 提交之后再调一次 `HoldQueue`，而 `HoldQueue` 的事件只还给调用方；合成一次提交后，暂停产生的事件和提交的事件一起走 5.3 的通知。

```go
// 示意
type SubmitInput struct {
	Item        json.RawMessage
	RequestID   string
	Resumes     []string
	Deferred    bool
	Context     string // 新增：只给模型的内容
	NotifyOwner bool   // 新增：见 5.3
	HoldReason  *errs.Error // 新增：非空时只进队列，并用这个原因暂停队列
}

// AmendSubmission 替换一条仍在排队的系统消息。amended 为 false 表示它已经发出。
AmendSubmission(ctx context.Context, sessionID, submissionID string, item json.RawMessage, context string) (amended bool, err error)
// WithdrawSubmission 撤回一条仍在排队的系统消息。withdrawn 为 false 表示它已经发出。
WithdrawSubmission(ctx context.Context, sessionID, submissionID string) (withdrawn bool, err error)
```

归属方缓存的排队条数（普通会话的 `conversation.queue_count`）改为“全部减去系统消息”，这样列表上的数字和用户看得到的一致。

### 5.3 非归属方提交时通知归属方（E19）

**现状的约定。** 归属方发起的命令，事件放在返回值里，由归属方自己保存和推送。`agentrun` 自己开事务的变化（provider 的回调、自动发出下一条），通过 `Observer.OnEvents` 通知归属方，它是会话事务的最后一步。

**新增。** `SubmitInput.NotifyOwner` 为真时，这次提交产生的事件在同一个事务里通过 `Observer.OnEvents` 交给归属方，返回值里的 `Events` 为空。归属方按已有的处理更新自己这一行（预览、排队条数）并在事务提交后推送。`Followup`（事务提交后启动 provider 的那一步）仍然返回给调用方。

`AmendSubmission`、`WithdrawSubmission`、`AddChildEntry`（5.4）只有非归属方调用，同样通过 `OnEvents` 通知。

`CreateChild` 写在主会话上的委派条目也改成这样：现在它把这些事件放在 `CreateResult.ParentEvents` 里交给调用方，前提是调用方就是主会话的归属方（现在两者都是普通会话模块）。方案二里子会话可能属于另一个模块（主会话是普通会话、子会话是智能体会话，或者反过来），调用方没法更新另一个模块的那一行。所以 `CreateChild` 一律通过 `OnEvents` 把主会话上的事件交给主会话的归属方，`ParentEvents` 删除。

调用方要注意的约束：归属方的 `OnEvents` 会在同一个事务里重新读写自己那一行（普通会话是 `conv.Change`）。所以委派模块不能在某个会话归属方的修改单元（`ChangeUnit`）里面调用会通知这个会话的接口，否则外层单元提交时会用旧的一行覆盖。委派模块自己开事务、按顺序调用各个接口，不嵌在会话模块的修改单元里。

**回调不变。** 不管谁提交，记录开成一轮之前都调用归属方的 `PrepareTurn` 要启动配置。所以归属方的回调要能处理不带私有字段的 `item`：`sessioncontext` 提交的 `item` 只有 `text`、`files`、`paths`、`kind`、`permission_mode`。已核对普通会话现在的处理（`biz/queue/prepare.go`、`validation.go`）：`decodeItem` 和 `itemPatch` 对缺少 `references`、`model` 等字段不报错；唯一的问题是 `kind` 为 `delegation` 时会按 `child_conversation_id` 调 `WakeContext` 读子对话，这一支随旧代码删除后，系统消息的只给模型的内容全部来自记录自带的 `context`。

`permission_mode` 是普通会话的 `item` 里已有的字段（每条消息的权限）。这次约定它是两种会话共用的：智能体模块的回调同样读它，有值时覆盖智能体定义里的权限设置。注意现有做法：回调把它作为 `Settings` 补丁返回，`dispatchQueued` 把补丁写进会话的设置并保留下来，所以它对这一轮以及之后没有再带权限的轮次（包括用户自己在子任务会话里发的消息）都生效，直到下一条带权限的消息。

### 5.4 子会话原语的变化（E16）

**现状。** `CreateChild`（`agentrunimpl/children.go`）写子会话和主会话里的委派条目（`kind` 为 `delegation`，状态 `in_progress`，带子会话 ID、归属方和 provider），并把主会话的 `running_delegations` 加一。子会话**第一轮**结束时（重启恢复除外），`afterTaskTurn` 在提交后排一个 `settleEntry`，把条目改成结束状态、计数减一，并通知主会话的归属方。归属方（普通会话的 `applySessionEvent`）看到条目的 `item.completed` 就调用 `WakeFromPayload` 放一条唤醒消息。重启后普通会话模块的 `RecoverAll` 调用 `SettleDelegations` 补做漏掉的结算。停止子会话的三个入口（`CancelChild`、`Interrupt(stopChildren)`、`StopBackgroundTasks`）都经 `markChildStop`，只停“当前进行中的一轮是第一轮”的子会话，并在那一轮上记下原因 `agent_cancelled_by_parent`（202016）。

方案二里子任务可以有很多轮，用户自己和 worker 的对话也是后面的轮次。`agentrun` 分不清哪一轮是任务，所以不再由它结算。

| 内容                                                                                       | 改成                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 委派条目                                                                                   | 写入时状态就是 `completed`，表示“已派出”，之后不再变。它只用来定位，带子会话 ID                                                                                                                                                                                                                                                                     |
| `afterTaskTurn`、`settleEntry`、`SettleDelegations`                                        | 删除                                                                                                                                                                                                                                                                                                                                                |
| `session.running_delegations`、`Session.RunningDelegations`                                | 删除                                                                                                                                                                                                                                                                                                                                                |
| `CreateChild` 的前提                                                                       | 不变：主会话必须是 `main` 类型、有进行中的一轮、这一轮没有被请求停止                                                                                                                                                                                                                                                                                |
| `CreateChild` 的返回                                                                       | 主会话上的事件改为通过 `OnEvents` 交给主会话的归属方，`CreateResult.ParentEvents` 删除（5.3）                                                                                                                                                                                                                                                       |
| 新增 `AddChildEntry(ctx, parentID, childID)`                                               | 在主会话当前这一轮再写一条指向同一个子会话的委派条目。用于主会话给已有子任务再发消息时（§9.2）。前提同 `CreateChild`                                                                                                                                                                                                                                |
| `CancelChild(ctx, parentID, childID, turnID)`                                              | 现在只停子会话的第一轮。改为停指定的那一轮：它必须是子会话当前进行中的一轮，否则返回 `ErrNoRunningTurn`。委派模块传入这条发送记录的 `turn_id`，这样不会误停用户自己和 worker 的那一轮                                                                                                                                                               |
| `Interrupt` 的 `stopChildren` 参数、`StopBackgroundTasks` 里停子会话的部分、`markChildren` | 删除（总览 R10）。停止主会话的一轮不影响子会话：`Interrupt(ctx, id, turnID)` 只停这个会话自己的一轮，`StopBackgroundTasks` 只停 provider 的后台任务。子会话只在一种情况下被别人停：委派模块调用 `CancelChild` 停指定的一轮（9.7）。`markChildren` 本来就只处理 `kind` 为 `delegation` 的子会话，provider 自己开的 `subagent` 子会话不受这次改动影响 |

### 5.5 `ReferenceMessages` 不挪

`ReferenceMessages`（取到某一轮为止的消息摘录，最多 20 条）留在 `agentrun`，不挪进 `infra/sessioncontext`。原因：`agentrun` 自己的旁支回退（`session-fork.go` 的 `openFallbackFork`）就在用它；它用的是 `agentrun` 持久化里的查询 `ConversationReferenceMessages`，按表的归属规则只能留在 `agentrun`。普通会话模块的会话引用（`biz/conversation/references.go`）和旁支（`biz/branch/branch.go`）照旧调用它。委派模块的读取工具不需要消息摘录，所以 `sessioncontext` 不提供这一项。

### 5.6 契约变化汇总

| 类别     | 内容                                                                                                                                                                                  |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 新增方法 | `AmendSubmission`、`WithdrawSubmission`、`AddChildEntry`                                                                                                                              |
| 新增字段 | `SubmitInput.Context`、`SubmitInput.NotifyOwner`、`SubmitInput.HoldReason`；`Queue`、`QueueState` 的系统消息条数                                                                      |
| 删除     | `SettleDelegations`、`Session.RunningDelegations`、`CreateResult.ParentEvents`                                                                                                        |
| 改签名   | `CancelChild` 增加 `turnID`；`Interrupt` 去掉 `stopChildren`                                                                                                                          |
| 行为变化 | 到全局上限时排队等待（5.1）；系统消息的规则（5.2）；`CreateChild` 的主会话事件走 `OnEvents`（5.3）；`CancelChild` 停指定的一轮，停止主会话、`StopBackgroundTasks` 不再停子会话（5.4） |
| 不变     | `PrepareTurn` 回调、`Observer`、`ReferenceMessages`、排队的其他规则                                                                                                                   |

## 6. `infra/sessioncontext`（新增，E18）

### 6.1 契约

```go
// 示意
// Service 读会话、给会话发消息。它不判断调用方有没有权限，也不保存任何状态。
type Service interface {
	// ReadResult 返回一轮的结论：状态、错误、最后一条 assistant 消息的文字。
	ReadResult(ctx context.Context, sessionID, turnID string) (Result, error)
	// ListSteps 分页返回一轮里的步骤：命令和退出码、改动的文件、工具调用。不含输出。
	ListSteps(ctx context.Context, sessionID, turnID string, after string, limit int32) (StepPage, error)
	// ReadStep 返回一个步骤的详细内容：命令的输出或一次改动的内容，限长。
	ReadStep(ctx context.Context, sessionID, itemID string) (StepDetail, error)
	// Send 给会话提交一条消息。加入调用方的事务；提交后启动 provider 的那一步登记到事务提交后。
	Send(ctx context.Context, sessionID string, input *SendInput) (SendResult, error)
	// Amend 替换一条仍在排队的系统消息。
	Amend(ctx context.Context, sessionID, submissionID string, input *SendInput) (amended bool, err error)
	// Withdraw 撤回一条仍在排队的系统消息。
	Withdraw(ctx context.Context, sessionID, submissionID string) (withdrawn bool, err error)
}

type SendInput struct {
	Text           string
	Files          []agentrun.FileRef
	Paths          []agentrun.PathRef
	Kind           string // 空：普通输入；delegation：系统消息，界面不展示
	Context        string // 只给模型的内容
	PermissionMode string // 空：不改
	HoldReason     *errs.Error // 非空：只进队列，并用这个原因暂停这个会话的队列（agentrun 的 SubmitInput.HoldReason）
}

type SendResult struct {
	SubmissionID string
	TurnID       string // 空表示留在队列里，没有立刻开一轮
}
```

### 6.2 读

读的三种能力都建立在 `agentrun` 的 `ReadTurn`、`ReadChange` 上，是纯整理，不写数据库。

| 能力       | 规则                                                                                                                                                                   |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 读结论     | 这一轮最后一条文字非空的 `assistant` 消息，加这一轮的状态和错误。现在这段逻辑在普通会话模块的 `taskOutcome` 里（只读第一轮，结果截到 64 KB），挪过来并改为读指定的一轮 |
| 读步骤列表 | 一轮里顶层的条目，每个步骤一行：类型（`command`、`file_change`、`tool_call`）、条目 ID、状态，以及命令行、退出码、改动的路径、工具名。按条目的先后分页，一页最多 50 个 |
| 读单个步骤 | 命令：输出，超过 16 KB 时保留头尾并注明省略了多少。文件改动：每个文件的改动内容，同样限长。工具调用：参数和结果，限长                                                  |

限长的具体数值实现时定，写成 `sessioncontext` 契约里的常量。

### 6.3 发

`Send` 做三件事：

1. 把 `SendInput` 组成 `item`（`text`、`files`、`paths`、`kind`、`permission_mode`），调用 `agentrun.Submit`，带上 `Context`、`HoldReason` 和 `NotifyOwner: true`。
2. 把返回的 `Followup` 用 `store.AfterCommit` 登记到最外层事务提交之后执行。
3. 返回排队记录的 ID，以及是否立刻开了一轮。

`Send` 不判断会话归谁、是不是归档。归档的对话由归属方的回调回答“先不发”，记录留在队列里，这是方案一已有的行为。

`Send` 不能用于带 `Resumes` 的提交。回答中断的提问后重开一轮仍然由归属方发起。

`Amend`、`Withdraw` 只接受 `kind` 为 `delegation` 的记录，分别转调 `AmendSubmission`、`WithdrawSubmission`，事件同样通过 `OnEvents` 交给归属方。

调用方不能在某个会话归属方的修改单元里面调用 `Send`、`Amend`、`Withdraw`（5.3 的约束）。

## 7. 业务模块的接口

### 7.1 委派模块

#### 7.1.1 给模型的工具

MCP 服务名仍是 `batonai_delegation`。stdio 进程把调用转给 daemon 的 `DelegationToolService`，这个 Connect 服务从普通会话模块挪到委派模块。

工具名沿用现有的 `delegation_` 前缀（现在是 `delegation_targets`、`delegation_create`、`delegation_read`、`delegation_cancel`），下表和后文用去掉前缀的简称。

| 工具                 | 参数                                                                                                        | 返回                                                                    | 说明                                                              |
| -------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `delegation_targets` | 无                                                                                                          | 可以派的对象：原生 provider（名字、可用模型）、智能体（ID、名字、说明） | 现在只有 provider                                                 |
| `delegation_create`  | `target`（类型和 ID）、`title`、`task`、`paths`、可选的 `model` 和 `reasoning_effort`（只对 provider 有效） | `task_id`、状态                                                         | 建子会话并发出第一条任务                                          |
| `delegation_send`    | `task_id`、`text`、`paths`                                                                                  | 状态                                                                    | 给已有的子任务再发一条消息。子任务会话的队列暂停时顺带恢复（9.2） |
| `delegation_read`    | `task_id`、`view`、可选的 `round`、`step_id`、`after`                                                       | 见下                                                                    | 读子任务                                                          |
| `delegation_cancel`  | `task_id`                                                                                                   | 状态                                                                    | 停掉子任务最近一条消息开出的那一轮，或撤回还在排队的那一条（9.7） |
| `delegation_answer`  | `task_id`、`interaction_id`，以及 `answers` 或 `handover`（可带一句 `note`）                                | 是否生效                                                                | 回答 worker 的提问，或转给用户（阶段 3）                          |

`task_id` 是子会话在 `agentrun` 里的会话 ID（E5）。现有工具的参数 `conversation_id` 改名。

`paths` 是“转交的文件”：本机文件或目录的绝对路径，作为 `PathRef` 随消息交给子会话（子任务和主会话在同一个目录里干活，模型拿到的附件本来也是本机路径）。工具不接受文件库的文件 ID。

`read` 的 `view`：

| `view`            | 返回                                                           |
| ----------------- | -------------------------------------------------------------- |
| `summary`（默认） | 标题、派给谁、状态、主会话一共给它发过几条消息、最近一轮的结论 |
| `steps`           | 某一轮的步骤列表，分页                                         |
| `step`            | 一个步骤的详细内容                                             |

调用方身份：进程的环境变量里带主会话的 `agentrun` 会话 ID 和一个签名令牌（`credential.Sign(前缀 + 会话 ID)`）。委派模块验证令牌后，只允许操作这个主会话名下的子任务。现在带的是对话 ID（环境变量 `BATONAI_CONVERSATION`，令牌是 `delegation:` 加对话 ID，请求里是 `DelegationCaller.conversation_id`），改成会话 ID 后环境变量、`mcp.go` 的配置和 proto 的 `DelegationCaller` 一起改名（§13）。只有启动配置里带了委派工具的会话才拿得到令牌，所以“谁能派子任务”的判断仍在会话模块组装启动配置的地方（7.2、7.3）。

#### 7.1.2 给界面的接口

Connect 服务 `DelegationService`：

| 方法                                                     | 用途                                                                                                                                                                        |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GetTasks(task_ids)`                                     | 批量读子任务的状态，卡片进入视野时用                                                                                                                                        |
| `ListSummaries()`                                        | 每个有未结束子任务的主会话一行：主会话的归属方（类型和 ID）、运行中几个（状态是 `running`、`waiting_*` 的）、等用户的几个（状态是 `waiting_approval`、`waiting_answer` 的） |
| `ListTargets()`                                          | 可以派的对象，给输入框的 @ 菜单用。内容和工具 `targets` 相同                                                                                                                |
| `AnswerQuestion(task_id, interaction_id, answers)`       | 卡片上回答提问                                                                                                                                                              |
| `AnswerApproval(task_id, interaction_id, status, scope)` | 卡片上批准或拒绝。`scope` 取 `once`、`session`、`parent_session`                                                                                                            |
| `ListGrantUses(task_id)`                                 | 这个子任务里按授权自动放行的请求：交互 ID、哪一类、时间。子任务会话的视图用它标出“按授权放行”（9.5）                                                                        |

子任务的状态（`TaskState`）：

| 字段                   | 内容                                                                                                                                                                                                            |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `task_id`              | 子会话的会话 ID                                                                                                                                                                                                 |
| `parent`               | 主会话的归属方：`{kind, id, agent_id}`。`kind`、`id` 就是 `agentrun` 会话的 `owner`（普通会话是 `agentconversation` 和对话 ID，智能体会话是 `agent` 和智能体会话 ID）；`agent_id` 只在 `kind` 为 `agent` 时有值 |
| `owner`                | 子会话的归属方，形状同上。界面用它决定用哪种数据来源打开子任务会话                                                                                                                                              |
| `target`               | `{kind: provider \| agent, id, name}`                                                                                                                                                                           |
| `title`                | 标题                                                                                                                                                                                                            |
| `status`               | 见下表                                                                                                                                                                                                          |
| `rounds`               | 主会话给它发过几条消息                                                                                                                                                                                          |
| `interaction`          | 最近一条发送记录开出的那一轮里，最早一条还在等待的提问或授权；没有则为空。一轮里同时有几条时，前一条处理掉才显示下一条                                                                                          |
| `question`             | `interaction` 是提问时它的去向：现在等谁、主会话转交时附的说明、谁回答的                                                                                                                                        |
| `last_message_preview` | 最近一条发送记录跟踪的那一轮里，最后一条有文字的消息的前 160 个字符（截法和对话摘要用的 `conversation.Preview` 相同）。那一轮还没开始时为空。卡片下面那一行用它（总览 R8）                                      |
| `grant_uses`           | 这个子任务里按授权自动放行过几次（9.5）                                                                                                                                                                         |
| `updated_at`           | 最近变化的时间                                                                                                                                                                                                  |

为什么 `parent`、`owner` 要带 `agent_id`：智能体模块的接口都按 `{agent_id, agent_session_id}` 定位一个会话（`contract.SessionKey`），桌面端的聊天页面路由也带智能体 ID，只有 `agentrun` 的 `owner` 不够。子会话的 `agent_id` 就是 `delegation_task.target_id`；主会话是智能体会话时，委派模块用智能体模块新增的“按 `agentrun` 会话 ID 查智能体会话”（7.3）取得。

`status` 的取值：

| 值                                                | 含义                             | 怎么算                                           |
| ------------------------------------------------- | -------------------------------- | ------------------------------------------------ |
| `queued`                                          | 消息已交给子会话，那一轮还没开始 | 最近一条发送记录的状态是 `queued`                |
| `running`                                         | 正在跑                           | 最近一条发送记录是 `running`，`interaction` 为空 |
| `waiting_approval`                                | 等用户授权                       | `running`，`interaction` 是授权                  |
| `waiting_answer`                                  | 等用户回答                       | `running`，`interaction` 是提问，去向是用户      |
| `waiting_parent`                                  | 等主会话回答                     | `running`，`interaction` 是提问，去向是主会话    |
| `completed`、`failed`、`interrupted`、`cancelled` | 最近一轮的结果                   | 最近一条发送记录的状态                           |

待处理的提问授权的内容不另外存，读的时候从 `agentrun` 取（`ReadTurn` 读这条发送记录的 `turn_id`，取其中 `pending` 的 `Interactions`）。用户自己和 worker 那一轮里的提问授权不算进卡片。

#### 7.1.3 推送

主题 `delegation`，事件 `delegation_task.updated`，内容是一个完整的 `TaskState`。事务提交后发出。以下变化触发：发送记录的状态变了；子会话出现或消失了待处理的提问授权；提问的去向变了；跟踪的那一轮里新出现一条有文字的消息（预览变了，时机和普通会话更新对话摘要的预览相同，按消息事件，不按字）；按授权自动放行了一条请求。

### 7.2 普通会话模块

**新增：**

```go
// 示意
// CreateChild 创建一个子对话和它的会话，并在父会话当前这一轮写委派条目。加入调用方的事务。
// 父会话用 ParentSessionID 指定，可以属于本模块，也可以是智能体会话。父会话上的事件由
// agentrun 通过 OnEvents 交给父会话的归属方（5.3），本方法不处理。
CreateChild(ctx context.Context, input *ChildInput) (Child, error)

// CancelChild 停掉子对话指定的那一轮（agentrun.CancelChild），不暂停它的队列。加入调用方的事务，
// 停止 provider 的那一步登记到事务提交后。
CancelChild(ctx context.Context, childSessionID, turnID string) error

// DeleteChild 删掉一个子对话和它的会话。加入调用方的事务，关闭 provider 的那一步登记到事务提交后。
// 只给委派模块用；用户的删除接口对子对话仍然返回 ErrDelegationDeleteNotAllowed。
DeleteChild(ctx context.Context, childSessionID string) error

type ChildInput struct {
	ParentSessionID string // 主会话在 agentrun 里的会话 ID
	Provider        string
	Title           string
	Cwd             string
	Model           string
	ReasoningEffort string
	PermissionMode  string
}

type Child struct {
	ConversationID string
	SessionID      string
}

// ObserveEvents 登记一个观察方。本模块每次提交自己的修改单元（Commit）后，把这个单元里的全部事件
// （自己命令返回的和 OnEvents 收到的）在事务提交后交给它。观察方必须很快返回，不做同步的网络 IO。
ObserveEvents(func(ctx context.Context, conversationID, sessionID string, events []SessionEvent))

// BeforeDelete 登记一个删除前的处理。本模块删除一个对话时，在删除事务里、删掉会话行之前，
// 用这个对话的 agentrun 会话 ID 调用它；它返回错误时整个删除回滚。组装时登记，本模块不知道登记的是谁。
BeforeDelete(func(ctx context.Context, sessionID string) error)
```

**子对话怎么识别。** 现在判断“是不是子对话”全部看 `conversation.parent_conversation_id` 非空：

| 位置                                                                        | 用途                                                                                                                       |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `biz/conversation/unit.go` 的 `LaunchFor`                                   | 子对话不带委派工具（只有一层）                                                                                             |
| `biz/conversation/manager.go` 的 `UpdateConversation`、`DeleteConversation` | 子对话不能单独归档、删除（`ErrDelegationDeleteNotAllowed`）                                                                |
| 前端 `conversation-list-model.ts`                                           | 会话列表不显示子对话（daemon 的 `ListConversations` 查询本身不排除子对话，是前端按摘要里的 `parentConversationId` 过滤的） |

父会话是智能体会话时 `parent_conversation_id` 为空，上面三处都会把它当成普通的主对话：带上委派工具、可以单独删除、出现在会话列表里。所以改成：子对话一律按它的 `agentrun` 会话有父会话（`session.parent_session_id` 非空，即 `kind = delegation`）识别。本模块的运行时适配层把 `parent_session_id` 读进 `RuntimeSession`，上面三处都改看它；对话摘要增加 `parent_session_id`（§9.8 已有的词），前端按它过滤。连带删除改由委派模块按 `delegation_task` 做（9.7），`DeleteChildren`、`ChildConversations` 删除；`parent_conversation_id` 不再有读取方，实现时确认后删掉这一列（§15）。

**回答、停止。** 委派模块回答子对话的提问授权用现有的 `AnswerInteraction`，停止用上面新增的 `CancelChild`，不用 `InterruptTurn`：`InterruptTurn` 会暂停子对话的队列，并把这一轮记为用户停止（`agent_turn_interrupted`），委派模块就分不清是不是主会话取消的。另外，`AnswerInteraction` 和 `InterruptTurn` 现在都在自己的事务结束后直接执行后续（`followup(ctx)`、`deliver(ctx)`），放进委派模块的事务里调用时，这一步会在外层事务里执行，`agentrun` 的 `answerFollowup` 会返回 `ErrInWriteTx`。`AnswerInteraction` 要改成把后续登记到事务提交后（`Commit` 的 `Dispatch` 或 `AfterCommit`），见 9.9。

`InterruptTurn` 本身也要改：现在它调用 `Interrupt(…, true)`，用户停止主对话的一轮时连带停掉子任务。改为只停这个对话自己的一轮（5.4）。它同时暂停队列的行为不变（`HoldQueue` 不带原因，空队列也暂停）。

**移走：** `contract.DelegationService`、`internal/biz/delegation`、`internal/service/delegationmcp`、`internal/service/delegation_tool_service.go`、`mcp.go`，以及回调里按 `child_conversation_id` 读子任务结果的那一支、`RecoverAll` 里的 `SettleDelegations`、`IsStarting` 和 `WakeEnqueuer`。`SubmitItem.ChildConversationID` 删除。`contract/delegation.go` 里 `ErrDelegationNotFound`、`ErrDelegationNotAllowed`、`ErrInvalidDelegationToken` 不再使用；`ErrDelegationDeleteNotAllowed` 继续用于子对话不能单独删除、归档。`DeleteConversation` 里连带删除子对话的 `DeleteChildren` 也移走（9.7）。

**启动配置。** 现在 `data/runtime/runtime.go` 里写死了委派工具的 MCP 配置、固定说明和允许的工具名。改成从组装时传进来的参数取（7.4）。哪些对话带这些内容的规则不变：不是子对话，也不是旁支。

### 7.3 智能体模块

**排队（E7）。**

| 内容                     | 做法                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 回调                     | 向 `agentrun` 登记 `PrepareTurn`（归属方类型 `agent`）。返回：启动配置（技能、说明、环境变量、MCP 服务，和现在 `buildLaunch` 的内容相同）、记忆的提醒（`Context`）、`item` 里的 `permission_mode`（有值时，作为 `Settings` 补丁）、`ObserveWorkspace`（现在智能体会话的发送不打开它）                                                                                               |
| 准备记忆                 | 现在写在 `send()` 里（`memory.PrepareContext`），挪到回调里，在消息真正发出时执行。回调在写事务里，只读数据库和本模块的本地文件（记忆的条目和冻结的快照），不写文件，不做 provider IO、网络、启动进程（E7，也是 `TurnPreparer` 契约的要求）                                                                                                                                         |
| 写记忆快照               | 现在 `PrepareContext` 在会话的第一轮**当场写**冻结的索引（`freezeMemory`），并返回一个在事务提交后保存“已告知的记忆”的函数。改成：回调决定发出时，用本模块的 `AfterCommit` 登记这两件写入（第一轮的冻结索引、已告知的状态），回调本身不写文件。回调返回 `Hold` 时不登记，事务回滚时登记的写入也不会执行                                                                             |
| 判断“第一轮”             | 现在用 `rt.LastSeq == 0`。接入排队后，`Submit` 在开出一轮之前就写了 `submission.updated`、`queue.updated` 两个事件，`last_seq` 已经不是 0，这个判断会失效。改为看这个会话有没有冻结的记忆快照（或者有没有过任何一轮）                                                                                                                                                               |
| 归档的会话、归档的智能体 | 回调返回 `Hold`，和普通会话一致。智能体被归档时同样返回 `Hold`（现在 `Send` 在智能体归档时报 `ErrAgentArchived`）                                                                                                                                                                                                                                                                   |
| 发送接口                 | `Send` 删除，换成 `Submit`（提交到队列）。会话正在跑时不再返回“会话忙”，消息进队列。用户提交的 `item` 不能带 `kind`（和普通会话的 `DecodeUserItem` 一样），系统消息只能由 daemon 内部经 `sessioncontext` 提交                                                                                                                                                                       |
| 队列操作                 | 新增 `GetQueue`、`UpdateQueue`，转调 `agentrun`，和普通会话的一样                                                                                                                                                                                                                                                                                                                   |
| 队列上限                 | 用 `agentrun` 的 100 条                                                                                                                                                                                                                                                                                                                                                             |
| 推送                     | 现在每个会话的事件推到主题 `agent-session:<智能体会话 ID>`，载荷是 `{type: "agent_session.events", agent_session_id, events}`，没有普通会话推送里的 `from_seq`、`to_seq`，过大时也不退化成只带序号的唤醒。`session-base` 的同步按 `fromSeq`、`toSeq` 判断有没有漏事件，所以这里补上这两个字段和过大时的退化，写法照普通会话的 `PublishEvents`（方案一 D1 对任务面板做过同样的对齐） |
| 停止                     | `Interrupt` 和普通会话的 `InterruptTurn` 一样：停掉这一轮，同时暂停队列（`HoldQueue`，不带原因）。现在它不暂停，因为还没有队列。不连带停子任务（5.4）                                                                                                                                                                                                                               |

**会话的来源。** `agent_session` 增加 `source` 列：

| 值           | 谁建的             | 能不能派子任务 | 出现在智能体的对话列表里 |
| ------------ | ------------------ | -------------- | ------------------------ |
| `chat`       | 桌面端的智能体聊天 | 能             | 是                       |
| `delegation` | 委派模块           | 不能           | 否                       |
| `im`         | IM                 | 不能           | 否                       |

回调按它决定启动配置里带不带委派工具。`ListSessions`（智能体页面的对话列表）只返回 `source` 为 `chat` 的会话；会话摘要带出 `source`，前端处理 `agent_sessions.updated` 推送时按它过滤。

**创建作为子任务的会话：**

```go
// 示意
// CreateChildSession 为一个智能体创建会话（source 为 delegation），并在父会话当前这一轮写委派条目。
// 智能体不存在或已归档时返回对应的错误。加入调用方的事务。
CreateChildSession(ctx context.Context, input *ChildSessionInput) (Session, error)

type ChildSessionInput struct {
	AgentID         string
	ParentSessionID string // 主会话在 agentrun 里的会话 ID
	Title           string
	Cwd             string // 主会话的工作目录
	PermissionMode  string
}

// CancelChildSession 停掉子任务会话指定的那一轮（agentrun.CancelChild）。加入调用方的事务。
CancelChildSession(ctx context.Context, key SessionKey, turnID string) error

// SessionByRuntimeID 按 agentrun 会话 ID 读智能体会话（含 agent_id、source、archived）。
SessionByRuntimeID(ctx context.Context, runtimeSessionID string) (Session, error)

// DeleteChildSession 删掉一个子任务会话。加入调用方的事务，关闭 provider 的那一步登记到事务提交后。
// 只给委派模块用；用户的 DeleteSession 和归档对 source 为 delegation 的会话拒绝。
DeleteChildSession(ctx context.Context, key SessionKey) error

// BeforeDelete 登记一个删除前的处理，规则和普通会话模块的相同（7.2），传的是 agentrun 会话 ID。
BeforeDelete(func(ctx context.Context, runtimeSessionID string) error)
```

`ObserveEvents` 已有（`func(ctx, agentID, sessionID string, events)`，`sessionID` 是智能体会话 ID），通知里补上 `agentrun` 的会话 ID。它现在在 `recordEvents` 里登记到事务提交后，覆盖了本模块自己命令返回的事件和 `OnEvents` 收到的事件。

**智能体被归档时（总览 R4）。** 现在本模块所有改动会话的命令（`changeSession`：回答、停止、删除、改设置等）都先检查智能体没有归档，否则返回 `ErrAgentArchived`。这样智能体归档后，它名下子任务会话里还在跑的那一轮没法停、没法回答，主会话删除时也删不掉它。改成：对 `source` 为 `delegation` 的会话，停止（`Interrupt`、`CancelChildSession`）、回答（`answer`）、删除（`DeleteChildSession`）不检查智能体是否归档。其他命令照旧检查；发消息仍然不行（回调返回 `Hold`，委派模块的 `send` 也先拒绝）。

### 7.4 组装

依赖方向是 `delegation → agent`、`delegation → agentconversation`。两个会话模块需要的委派内容不能通过引用委派模块的契约得到（会成环），所以：

1. 委派模块的契约里定义常量：MCP 服务名、子命令参数、允许的工具名、令牌前缀、固定说明的文字。
2. 两个会话模块的 `Deps` 各增加一个字段，类型是 `agentrun` 和基础类型（服务名、参数、工具名列表、令牌前缀、说明文字），不是委派模块的类型。
3. `cmd/daemon/composition.go` 把委派契约里的常量填进这两个字段。整理 @ 对象的函数（7.5）也定义在委派契约里，以函数值的形式放进同一个字段。
4. 会话模块自己算每个会话的环境变量（daemon 的地址、证书指纹、`agentrun` 会话 ID、签名令牌）。做法和现在普通会话的 `buildLaunch` 一样，只是 ID 从对话 ID 换成 `agentrun` 会话 ID（7.1.1）。

组装顺序：先建两个会话模块，再建委派模块（它需要它们的契约），委派模块的 `module.go` 向两个会话模块登记 `ObserveEvents`。

启动单元的顺序：委派模块的启动核对（9.8）要排在 `httpserver` 之后，和任务面板的 `issueMod.DispatchUnit` 一样。原因：核对会立刻发出唤醒和接续，发出时回调组装启动配置要用监听地址和证书指纹（`listener.Addr()`、`Certificate()`），它们在 `httpserver` 的 `Starting` 里才有值；会话模块自己的恢复单元排在 `httpserver` 之前（`provideUnits`），现在启动期间放的唤醒也是 `Deferred` 加暂停，不在启动期间发出。

### 7.5 消息里 @ 的对象（E28，阶段 4）

用户在输入框里用 @ 选了派给谁时，消息的 `item` 里带一个 `mentions` 字段：`[{kind, id, name}]`，`kind` 是 `provider` 或 `agent`。它是 `item` 里两种会话共用的字段，和 `permission_mode` 一样。普通会话的 `contract.SubmitItem` 要加上这个字段：现在 `Submit` 会把用户的输入解码成 `SubmitItem` 再编码，结构里没有的字段会被丢掉。

消息发出时，归属方的回调把它整理成一段文字放进返回的 `Context`：每个对象一行，写明名字、类型和 ID。整理的函数定义在委派模块的契约里，组装时作为参数交给两个会话模块（7.4），两边写法一致。不放在 `agentrun`：派给谁（provider 或智能体）是委派的业务概念，`infra` 只用中性契约（§9.3.2）。模型据此按 ID 调用 `create`，不按名字匹配。

`agentrun` 和会话模块都不校验这些 ID 是否存在。对象已经不存在时，`create` 会返回 `delegation_target_unavailable`。

## 8. 数据库

### 8.1 新增的表（归属 `modules/delegation`）

```sql
-- 一个子任务一行
CREATE TABLE delegation_task (
  child_session_id  TEXT PRIMARY KEY,   -- 子会话的会话 ID，也是子任务 ID
  parent_session_id TEXT NOT NULL,      -- 主会话的会话 ID
  target_kind       TEXT NOT NULL CHECK (target_kind IN ('provider', 'agent')),
  target_id         TEXT NOT NULL,      -- provider 名或智能体 ID
  title             TEXT NOT NULL,
  created_at        INTEGER NOT NULL
);
CREATE INDEX delegation_task_parent ON delegation_task (parent_session_id, created_at);

-- 主会话给子任务发的每一条消息一行
CREATE TABLE delegation_round (
  child_session_id   TEXT NOT NULL REFERENCES delegation_task(child_session_id) ON DELETE CASCADE,
  round              INTEGER NOT NULL,  -- 从 1 开始
  submission_id      TEXT NOT NULL,     -- 主会话这条消息在子会话里的排队记录，写入后不变
  turn_id            TEXT,              -- 当前跟踪的那一轮：这条消息开出的一轮，接续后是接续消息开出的一轮；还没开始时为空
  status             TEXT NOT NULL CHECK (status IN
                       ('queued', 'running', 'completed', 'failed', 'interrupted', 'cancelled')),
  continued          INTEGER NOT NULL DEFAULT 0,  -- 重启后已经自动接续过一次
  continue_submission_id TEXT,          -- 自动接续时发的那条系统消息；没接续过为空
  wake_submission_id TEXT,              -- 带着这一轮结果的那条唤醒
  reported_at        INTEGER,           -- 唤醒真正发给主会话的时间；为空表示还没报告
  created_at         INTEGER NOT NULL,
  updated_at         INTEGER NOT NULL,
  PRIMARY KEY (child_session_id, round)
);
CREATE INDEX delegation_round_open ON delegation_round (status) WHERE status IN ('queued', 'running');
CREATE INDEX delegation_round_submission ON delegation_round (submission_id);
CREATE INDEX delegation_round_continue ON delegation_round (continue_submission_id) WHERE continue_submission_id IS NOT NULL;
CREATE INDEX delegation_round_wake ON delegation_round (wake_submission_id) WHERE wake_submission_id IS NOT NULL;

-- worker 的提问给了谁（阶段 3）
CREATE TABLE delegation_question (
  child_session_id TEXT NOT NULL REFERENCES delegation_task(child_session_id) ON DELETE CASCADE,
  interaction_id   TEXT NOT NULL,
  route            TEXT NOT NULL CHECK (route IN ('parent', 'user')),
  reason           TEXT NOT NULL DEFAULT '',  -- 给用户的原因：parent_busy / queue_paused / archived / secret / handed_over / no_answer
  submission_id    TEXT,                      -- 发给主会话的那条提问消息
  parent_turn_id   TEXT,                      -- 那条提问消息在主会话里开出的一轮；还没开出时为空
  note             TEXT NOT NULL DEFAULT '',  -- 主会话转交时附的说明
  answered_by      TEXT CHECK (answered_by IN ('parent', 'user')),
  created_at       INTEGER NOT NULL,
  updated_at       INTEGER NOT NULL,
  PRIMARY KEY (child_session_id, interaction_id)
);

-- “本会话所有子任务同类都允许”的授权（阶段 3）
CREATE TABLE delegation_grant (
  parent_session_id TEXT NOT NULL,
  action            TEXT NOT NULL CHECK (action IN ('command', 'file_change', 'tool')),
  pattern           TEXT NOT NULL DEFAULT '',  -- command：程序名加子命令；tool：工具名；file_change：空
  created_at        INTEGER NOT NULL,
  PRIMARY KEY (parent_session_id, action, pattern)
);

-- 按上面的授权自动放行的请求，一条一行（阶段 3）
CREATE TABLE delegation_grant_use (
  child_session_id TEXT NOT NULL REFERENCES delegation_task(child_session_id) ON DELETE CASCADE,
  interaction_id   TEXT NOT NULL,
  action           TEXT NOT NULL CHECK (action IN ('command', 'file_change', 'tool')),
  pattern          TEXT NOT NULL DEFAULT '',
  created_at       INTEGER NOT NULL,
  PRIMARY KEY (child_session_id, interaction_id)
);
```

几点说明：

- 表里不存消息的内容。主会话交代的文字在子会话的排队记录里（`agentrun_submission.item`，按 `submission_id` 读；发出后也在子会话的消息里）。以后把打回的教训写进智能体记忆时从那里读（`agentrun` 现在没有“按 ID 读一条任意状态的排队记录”的接口，到那一步再加一个只读方法；还没发出就被撤回的那条只存在排队记录里）。`submission_id` 写入后不变，接续用的是另一列，所以重启接续之后仍然能找到原来的文字。讨论里接受过的表结构有 `task_json` 一列，已确认去掉、不重复存（总览 R6）。
- `status` 的 `queued` 表示消息已经交给子会话、那一轮还没开始（子会话正在跑别的一轮、在等全局名额，或子会话的队列暂停了）。委派模块自己不排队。
- 表之间不建跨模块的外键。`child_session_id`、`parent_session_id` 指向 `session.id`。会话删除时怎么清理这几张表，见 9.7。

### 8.2 改动的表

| 表                    | 归属             | 改动                                                                                  |
| --------------------- | ---------------- | ------------------------------------------------------------------------------------- |
| `agentrun_submission` | `infra/agentrun` | 加 `context TEXT`                                                                     |
| `agentrun_queue`      | `infra/agentrun` | 加 `hidden_count INTEGER NOT NULL DEFAULT 0`                                          |
| `session`             | `infra/agentrun` | 删 `running_delegations`                                                              |
| `agent_session`       | `modules/agent`  | 加 `source TEXT NOT NULL DEFAULT 'im' CHECK (source IN ('chat', 'delegation', 'im'))` |

`agent_session.source` 的默认值取 `im`：现有的行都是 IM 建的（桌面端还没有智能体聊天）。

### 8.3 迁移

1. 建五张新表。
2. 回填 `delegation_task`：每个 `session.kind = 'delegation'` 的会话一行。`parent_session_id` 取 `session.parent_session_id`；`target_kind` 为 `provider`，`target_id` 取 `session.provider`；标题取对应子对话的标题。
3. 回填 `delegation_round`：每个子会话一行，`round` 为 1，`turn_id` 取它的第一轮，`status` 按那一轮的状态映射（进行中 → `running`）。`submission_id` 取第一轮那条消息对应的排队记录；没有记录的（升级前就已结束的）写空串。`reported_at`：主会话里对应的委派条目已经结束的，写迁移时间；否则为空，启动核对会补发唤醒。
4. 改动 8.2 的四张表。
5. 队列里还没发出的旧唤醒消息（`kind` 为 `delegation` 的排队记录）标为 `removed`，并重算这些会话的 `agentrun_queue.queued_count`（它是缓存的条数，不会自己变）、把 `revision` 加一，`hidden_count` 为 0；对应对话的 `conversation.queue_count` 同样重算。旧唤醒依赖的 `child_conversation_id` 取结果的做法已经没有了，启动核对会按新的方式补发。
6. 主会话里已有的委派条目不改。还停在 `in_progress` 的旧条目不会再被结算，界面也不再用条目的状态（E16）。

新表登记到 `devtools/internal/archcheck/rules_sql.go` 的归属表里。

## 9. 流程和规则

### 9.1 创建子任务

委派模块收到 `create` 后：

0. 事务外：验证令牌，得到主会话的会话 ID。目标是 provider 时检查已安装、模型合法（`agentrun.Models` 会调用 provider，`Models` 在写事务里直接返回 `ErrInWriteTx`，所以只能放在事务外）。

然后在一个事务里依次做：

1. 从 `agentrun` 读主会话：必须是 `main` 类型、有进行中的一轮（工具调用发生在这一轮里）。经主会话所属的模块确认它没有归档（现在 `CreateDelegation` 对归档的对话返回 `ErrDelegationNotAllowed`，保持这个行为）。
2. 目标是智能体时检查存在、没有归档（读数据库，可以在事务里）。
3. 从主会话读当前的权限级别和工作目录（`agentrun.Session` 的 `Settings.PermissionMode`、`Cwd`）。
4. 调用目标所属的模块创建子会话（`CreateChild` 或 `CreateChildSession`），它在主会话当前这一轮写下委派条目，主会话上的事件由 `agentrun` 通过 `OnEvents` 交给主会话的归属方（5.3）。
5. 写 `delegation_task`。
6. 组装第一条消息：主会话给的任务文字，后面附上固定的报告要求（§11），`paths` 原样带上。调用 `sessioncontext.Send` 发给子会话，带权限级别。
7. 写 `delegation_round`：`round` 为 1，`submission_id` 来自上一步，`status` 为 `queued`；如果上一步立刻开了一轮，写上 `turn_id`，状态为 `running`。
8. 登记事务提交后发出 `delegation_task.updated`。

返回 `task_id` 和状态。全局名额不够时状态是 `queued`，工具不等待。

事务里任何一步失败，整个事务回滚，不会留下没有任务的子会话。第 0 步和事务之间目标被卸载或归档的情况不另外处理：provider 不可用时子会话的第一轮照常失败并唤醒主会话；智能体被归档时第一条消息留在子会话的队列里（回调返回“先不发”），卡片显示 `queued`。

### 9.2 给已有的子任务发消息

`send` 在一个事务里：

1. 验证子任务属于这个主会话。
2. 目标是智能体时，检查它没有被归档或删除。否则拒绝，错误信息里说明可以改派。
3. 读主会话当前的权限级别。
4. 调用 `agentrun.AddChildEntry`，在主会话当前这一轮写一条指向这个子任务的委派条目。
5. `sessioncontext.Send` 发给子会话。
6. 子会话的队列是暂停的，就通过子会话所属的模块恢复它（`UpdateQueue` 的 `resume`，修订号在同一个事务里从 `agentrun` 读）。
7. 写一行新的 `delegation_round`，`round` 加一。

子会话正在跑（它上一轮任务还没结束，或用户正在和 worker 对话）时，消息在子会话的队列里等，这是排队本来的行为。

**子会话的队列暂停时（总览 R3）。** 队列暂停的原因有：用户在子任务会话里停过一轮，上一轮失败时队列里还有消息。主会话发消息就顺带让它继续，如第 6 步。恢复之后队列按原来的顺序往下发：排在前面的记录（例如用户之前发给 worker、还没发出的消息）先发出，主会话这一条跟在后面。只有发送这一刻会恢复：消息已经在队列里等、之后用户才把 worker 停下的，委派模块不替他恢复，卡片保持 `queued`，子任务会话里照常显示暂停条和“继续”；主会话下一次发消息时会再恢复。目标智能体已归档时走不到这一步（第 2 步已经拒绝）。

代码不限制发送的次数（E20）。“打回超过 3 次就问用户”写在固定说明里。唤醒里带着“这是第几条消息之后的结果”，模型据此计数。

### 9.3 一轮结束和唤醒（E13–E15）

委派模块从会话模块的通知里处理两种事件：

| 事件                                                                                                            | 处理                                                                                                                                                                                                                                |
| --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 子会话的 `message.created`，消息的 `submission_id` 是某条发送记录的 `submission_id` 或 `continue_submission_id` | 写上 `turn_id`（`message.turn_id`），状态改为 `running`。排队记录开成一轮时，`agentrun` 把记录 ID 写进这条用户消息的 `submission_id`（`dispatchQueued`），同一批事件里还有 `submission.updated`（状态 `attached`，带 `message_id`） |
| 子会话的 `turn.completed`                                                                                       | 按 `turn_id` 找 `delegation_round`。找不到说明这一轮是用户自己和 worker 的对话，不处理。找到则按这一轮的状态和原因更新（见下），然后决定要不要唤醒                                                                                  |
| 子会话的 `submission.updated`，状态是 `removed`，记录 ID 是某条 `queued` 的发送记录的 `submission_id`           | 用户在子任务会话里把主会话那条还没发出的消息移除了。发送记录记为 `interrupted`，照常唤醒（9.7）                                                                                                                                     |

`turn.completed` 到发送记录状态的对应：`completed` → `completed`；`failed` → `failed`；`interrupted` 且原因是 `agent_cancelled_by_parent`（202016）→ `cancelled`；原因是 `agent_daemon_restarted`（202014）→ 通知处理不动它，发送记录保持 `running`，交给启动核对（9.8）：这类通知是会话模块启动恢复时发出的，那时 `httpserver` 还没启动，不能在这里接续或唤醒（7.4）；其他 `interrupted` → `interrupted`。

通知在事务提交之后才到。会话模块要求观察方很快返回，所以委派模块的回调只把事件交给 `asyncjobqueue`，键是主会话的会话 ID（同一个主会话的处理按顺序执行，合并唤醒时不会两个处理同时改同一条唤醒），在 job 里另开一个事务处理。处理要能重复执行：同一轮的结束事件处理两次，结果相同。处理失败时写日志带上原因，不重试，留给下次启动的核对（9.8）补上。

**不唤醒的情况：**

- 这一轮是主会话自己取消的（状态记为 `cancelled`）。
- 主会话已归档。结果照常记录，卡片照常更新。
- 结束的那一轮不是委派的任务轮。

**唤醒：**

1. 用 `sessioncontext.ReadResult` 读这一轮的结论。
2. 看这个主会话有没有一条还没发出的唤醒（`delegation_round.wake_submission_id` 指向的排队记录仍是 `queued`）。
   - 没有：`sessioncontext.Send` 给主会话，`kind` 为 `delegation`。主会话空闲时立刻开一轮。
   - 有：重新生成内容，`sessioncontext.Amend` 替换它。如果返回“已发出”，按“没有”处理。
3. 把这一轮的 `wake_submission_id` 指向那条记录。
4. 主会话那边开出一轮时（委派模块在主会话的通知里看到 `message.created` 的 `submission_id` 等于某些发送记录的 `wake_submission_id`），把这些记录的 `reported_at` 写上。

所以主会话空闲时每个子任务各唤醒一次；主会话正在跑时，结束的子任务合并进同一条。

**主会话的队列是暂停的。** 例如用户停过主会话的一轮（9.7）。唤醒照常提交，留在队列里，等用户点“继续”。

**主会话最近一轮是被重启打断的（总览 R1）。** 主会话最近一轮的状态是 `interrupted`、原因是 `agent_daemon_restarted`，说明重启之后用户还没有回来继续。这时唤醒带 `HoldReason`（`agent_daemon_restarted`）提交：消息只进队列，主会话的队列随之暂停，等用户点“继续”。这条唤醒是启动核对时发的，还是之后才结束的子任务发的，都一样。用户继续或发了新消息之后，最近一轮不再是被重启打断的那一轮，之后的唤醒照常。追加（`Amend`）不用特殊处理：待发的那条已经在暂停的队列里。

**唤醒的内容：**

| 部分                  | 内容                                                                                                                                                                                                                                                                                            |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `text`                | 一句简短的说明，例如“子任务「X」已完成”。界面不展示，它只是消息记录里的文字                                                                                                                                                                                                                     |
| `Context`（只给模型） | 每个被报告的子任务：`task_id`、标题、派给谁、状态、这是主会话第几条消息之后的结果、失败原因、用户在这一轮里补充的话（见下）、结论全文（超过 8 KB 时截断，并注明用 `read` 读全文）。然后是这个主会话其他未结束子任务的 `task_id`、标题和状态，每个一行。全部子任务都结束时加一句，提示做整体检查 |

内容在提交和每次替换时写好，不在发出时再生成。“其他子任务的状态”是写入那一刻的。

**用户的补充（产品规则：任务进行中用户说的话算补充，交回的结果要注明）。** 用户在子任务会话里说话有两种结果：这一轮还在跑时插话（steer），消息记在这一轮里，`steered` 为真；排队发送，消息在这一轮结束之后才开出新的一轮。只有前一种在任务轮里，唤醒的内容列出这一轮里 `steered` 消息的原文。后一种开出的那一轮是用户自己的后续对话，不唤醒（总览 R7 已确认）。

### 9.4 worker 的提问（E12、E23，阶段 3）

提问一直是子会话里一条待处理的记录，被回答之前不变。委派模块只决定“先给谁”，并记在 `delegation_question`。

**收到子会话的 `interaction.requested`，类型是提问时：**

| 条件                                | 去向                                                                                                    |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------- |
| 这一轮不是委派的任务轮              | 不处理，就是普通的提问                                                                                  |
| 任何一个问题标记了 `secret`         | 用户，原因 `secret`                                                                                     |
| 主会话已归档                        | 用户，原因 `archived`                                                                                   |
| 主会话有进行中的一轮                | 用户，原因 `parent_busy`                                                                                |
| 主会话的队列暂停了                  | 用户，原因 `queue_paused`                                                                               |
| 主会话最近一轮是被重启打断的（9.3） | 用户，原因 `queue_paused`。这时队列可能还没暂停（空队列重启后不暂停），但主会话同样在等用户，按暂停处理 |
| 其他                                | 主会话                                                                                                  |

**给主会话：** `sessioncontext.Send` 提交一条 `kind` 为 `delegation` 的消息。`Context` 里是：`task_id`、`interaction_id`、每个问题的文字和选项，以及一句说明——能答就用 `answer` 工具回答，拿不准就用 `answer` 转给用户。

主会话因为全局上限没能立刻开一轮时，这条消息在队列里等，去向仍然是主会话（E23）。

主会话在通知里出现这条提问消息开出的 `message.created` 时，委派模块把那一轮的 ID 写进 `delegation_question.parent_turn_id`。

**主会话调用 `answer`：**

- 带 `answers`：委派模块通过子会话所属的模块回答这条提问，`answered_by` 记为 `parent`。提问已经被回答（用户抢先了）时，工具返回“已被回答”，不报错。
- 带 `handover`：`route` 改为 `user`，原因 `handed_over`，`note` 存下来，推送给界面。

**主会话的 `parent_turn_id` 那一轮结束时提问仍未处理：** `route` 改为 `user`，原因 `no_answer`。

**提问在发给主会话之前就关闭了：** 用户在卡片上抢先回答，或者子会话这一轮结束、被停掉，提问随之变成 `cancelled`。委派模块在 `interaction.resolved` 里看到它时，如果那条提问消息还在主会话的队列里，用 `sessioncontext.Withdraw` 撤回，免得主会话为一个已经关闭的提问开一轮。已经发出的不撤回，主会话调用 `answer` 时得到“已被回答”。

**用户回答：** 在卡片上回答走 `DelegationService.AnswerQuestion`；进入子任务会话后回答走子会话自己的接口。两种情况委派模块都通过子会话的 `interaction.resolved` 得知（用户回答、provider 撤回、一轮结束时取消，`agentrun` 发的都是这个事件，载荷里的 `status` 区分 `answered`、`cancelled`），状态是 `answered` 且 `answered_by` 还是空的，就记为 `user`（主会话经 `answer` 回答时委派模块已经先记了 `parent`）；状态是 `cancelled` 时 `answered_by` 留空。

先到的回答生效。这由 `agentrun` 保证：一条提问只能被回答一次，后到的得到“提问已关闭”（`ErrInteractionClosed`）。

### 9.5 授权（E10、E11，阶段 3）

授权请求留在子会话里，只由用户回答。委派的 MCP 工具里没有“批准”，主会话的模型无法代答。

**用户选“本会话所有子任务同类都允许”**（`scope` 为 `parent_session`）时，委派模块在一个事务里：

1. 算出这条请求的“同类”，写一行 `delegation_grant`。
2. 通过子会话所属的模块回答这一条，范围用 `session`。
3. 找出这个主会话其他子任务里已经在等的同类请求，一并批准，各写一行 `delegation_grant_use`。

**之后任何子任务的 `interaction.requested`，类型是授权时：** 算出它的“同类”，查 `delegation_grant`。命中就自动批准（范围 `once`），并写一行 `delegation_grant_use`（总览 R9）。`agentrun` 的交互记录不变：它的回答（`Response`：`scope`、`answers`、`msg`）里没有“谁批准的”，这件事只记在委派模块自己的表里。卡片用 `TaskState.grant_uses` 显示放行过几次，子任务会话的视图用 `ListGrantUses` 在对应的授权记录上标出“按授权放行”（web 子方案 7.2）。

**“同类”怎么算：**

| 授权请求 | `action`      | `pattern`                                                                  |
| -------- | ------------- | -------------------------------------------------------------------------- |
| 执行命令 | `command`     | 命令的前两个词：程序名加子命令（`go test`、`npm run`）。只有一个词时就是它 |
| 改文件   | `file_change` | 空                                                                         |
| 其他工具 | `tool`        | 工具名                                                                     |

三个 provider 表示“执行命令”“改文件”的方式不同（`Approval.Tool` 在 Claude 是 `Bash`，在 Codex 是 `command`、`file_change`）。归一的规则写在委派模块里，实现时对着三个 provider 各验证一遍。命令里带管道、`&&`、`;` 或子 shell 时不算任何一类，不自动批准。

主会话删除时，它名下的授权一起删除。

### 9.6 权限级别（E9）

委派模块每次发送（第一条任务、之后的每条消息、重启后的接续）之前，从 `agentrun` 读主会话当前的 `permission_mode`，作为这条消息的 `permission_mode` 发给子会话。归属方的回调把它作为设置补丁返回，`agentrun` 在开出这一轮时写进子会话的设置（5.3）。

一轮开始之后主会话再改权限，不影响已经在跑的这一轮。这条消息在子会话的队列里等的时候主会话改了权限，用的仍然是提交那一刻读到的值（总览 R11 已确认：按发送时读，那一轮真正开始时不再读一次）。用户自己在子任务会话里发的消息不带权限，沿用子会话当前的设置，也就是最近一条委派消息带来的值。

### 9.7 取消、删除、连带

| 操作                                                   | 结果                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 主会话的模型调用 `cancel`                              | 只作用于最近一条发送记录。它是 `running`：委派模块通过子会话所属的模块的 `CancelChild`/`CancelChildSession` 停掉它的 `turn_id` 那一轮（不暂停子会话的队列），结束时原因是 `agent_cancelled_by_parent`，记为 `cancelled`，不唤醒。它是 `queued`：通过所属模块现有的队列接口（`UpdateQueue` 的 `remove`，修订号在同一个事务里从 `agentrun` 读）把那条排队记录移除，记为 `cancelled`，不动子会话正在跑的别的一轮。已经结束的返回当前状态，不报错 |
| 用户停止主会话当前这一轮                               | 不影响子任务（总览 R10）。子任务继续跑，卡片照常更新。它们结束时照常提交唤醒；主会话的队列因为这次停止已经暂停（普通会话的 `InterruptTurn`、智能体会话的 `Interrupt` 都同时暂停队列），所以唤醒留在队列里，等用户点“继续”。这期间 worker 的提问直接给用户（原因 `queue_paused`，9.4）                                                                                                                                                         |
| 用户想停一个子任务                                     | 界面上没有从主会话这边停子任务的入口：输入框上方不放“停止子任务”，卡片上也不放停止（总览 F6）。用户进入子任务会话，在里面停，见下面两行                                                                                                                                                                                                                                                                                                       |
| 用户在子任务会话里自己停了任务轮                       | 记为 `interrupted`，照常唤醒，主会话会知道它被中断了。注意停止同时会暂停子会话的队列，主会话再给它发消息时顺带恢复（9.2）                                                                                                                                                                                                                                                                                                                     |
| 用户在子任务会话的队列里移除了主会话那条还没发出的消息 | 那条消息是普通输入，在子任务会话的排队列表里看得见、可以移除。委派模块在通知里看到这条发送记录的排队记录变成 `removed`（`submission.updated`），而发送记录还是 `queued`，就把它记为 `interrupted`，照常唤醒。委派模块自己取消时已经先把发送记录写成 `cancelled`，不会走到这里。用户编辑那条消息（`replace`）不影响发送记录：`replaceQueued` 按原来的记录 ID 改内容，ID 不变，开出一轮时照样对得上                                             |
| 主会话被删除                                           | 见下面“删除”                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 智能体被归档                                           | 子任务会话保留。`send` 被拒绝。还在跑的那一轮仍然可以停止、回答，主会话删除时也能删掉它（7.3 末尾）。智能体现在只能归档、恢复，没有删除；恢复后可以再发                                                                                                                                                                                                                                                                                       |

**删除。** 现在只有一种连带删除：普通会话的 `DeleteConversation` 在同一个事务里调用 `DeleteChildren`，按 `parent_conversation_id` 找出子对话，逐个删掉对话行和会话（`agentrun.Delete`），提交后关闭 provider。方案二里这不够：

1. 子会话可能属于另一个模块。`session.parent_session_id` 有 `ON DELETE CASCADE`（迁移 0023），而且 SQLite 打开了外键检查，所以删掉主会话的 `session` 行时，数据库会直接删掉另一个模块的子会话的 `session` 行，留下没有会话的 `agent_session` 或 `conversation` 行。之后智能体的会话列表、对话列表读到这一行时会报内部错误（`sessionSummaries`、`listSummaries` 找不到会话就返回 `ErrInternal`），子会话的文件引用不会释放，provider 进程也不会关。
2. 现在没有“会话已删除”的通知：`agentrun.Delete` 不产生事件，两个会话模块的 `ObserveEvents` 也没有删除这一项，委派模块无从清理自己的四张表。

**改成（总览 R2）。** 两个会话模块各加一个“删除前”的登记点 `BeforeDelete`（7.2、7.3），委派模块在组装时登记。会话模块删除一个会话时，在删除事务里、删掉会话行之前，用它的 `agentrun` 会话 ID 调用登记的处理。委派模块在里面做三件事：

1. 找出 `parent_session_id` 是这个会话的 `delegation_task`，逐个经子会话所属的模块删掉子会话（`DeleteChild` 或 `DeleteChildSession`）。它们加入同一个事务，关闭 provider 的那一步登记到事务提交后。
2. 删掉这个会话作为主会话的记录：`delegation_task`（`ON DELETE CASCADE` 连带 `delegation_round`、`delegation_question`、`delegation_grant_use`）和 `delegation_grant`。
3. 这个会话自己是子会话时，删掉它那一行 `delegation_task`。删子会话时登记点会再被调用一次（传的是子会话的 ID），走的就是这一步，不会再往下找。

任何一步失败，整个删除回滚。会话行被删掉之前，另一个模块的子会话已经由它自己的模块删干净，数据库的连带删除不会再留下没有会话的行。依赖方向不变：会话模块只调用登记进来的函数，不认识委派模块。普通会话原来的 `DeleteChildren` 删除。子会话仍然不能单独删除、归档：子对话返回 `ErrDelegationDeleteNotAllowed`，智能体的子任务会话同样拒绝（错误码见 §15）。

### 9.8 重启

两个会话模块的启动恢复先做：对每个会话调用 `agentrun.Recover`，把被重启打断的轮次记为 `interrupted`（原因 `agent_daemon_restarted`），把待处理的提问授权标为脱离（`detached`，仍是 `pending`），并且**只在队列里还有记录时**暂停队列（`recoverQueue`；空队列不暂停）。恢复时结束的轮次不走 `afterQueueTurn`，队列不会自己往下发。

然后委派模块核对（启动单元排在 `httpserver` 之后，7.4）所有 `queued`、`running` 的发送记录，以及 `reported_at` 为空的已结束记录：

| 情况                                                                                     | 处理                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 发送记录是 `queued`，排队记录还在子会话的队列里                                          | 产品规则是“排队中的子任务在恢复后自动开始”，但子会话的队列因为还有记录被暂停了，补位不会处理暂停的队列。所以委派模块通过子会话所属的模块恢复它的队列（`UpdateQueue` 的 `resume`）。队列里排在前面的记录（例如用户发给 worker 的消息）会先发出，这是排队本来的顺序。注意 `recoverQueue` 会把暂停原因统一改成 `agent_daemon_restarted`，重启前用户自己暂停的队列分不出来，所以这里一律恢复。这和 R3 的方向一致：有主会话的消息在等，就让子会话继续                        |
| 发送记录是 `queued`，但排队记录已经是 `attached`（重启前没来得及处理 `message.created`） | 按消息补上 `turn_id`，再按那一轮的状态走下面几行                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 发送记录是 `running`，那一轮实际已经正常结束（重启前没来得及处理通知）                   | 按 9.3 处理：更新状态、唤醒                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 那一轮被重启打断，`continued` 为 0                                                       | 自动接续一次：子会话的队列被暂停时先恢复（同上），`sessioncontext.Send` 发一条 `kind` 为 `delegation` 的消息“上一轮被重启打断，请继续”，权限照 9.6 重新读；把新记录的 ID 写进 `continue_submission_id`，`turn_id` 清空，状态改回 `queued`，`continued` 置 1。`submission_id` 不变。不新增行，不算主会话多发了一条。注意：新的一轮开出时，`agentrun` 会把这个会话脱离的提问授权标为 `cancelled`（`sendInChange` 的 `cancelPending`），被打断那一轮里没答的提问不会带过来 |
| 那一轮被重启打断，`continued` 已经是 1                                                   | 记为 `interrupted`，照常唤醒                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 已结束、`reported_at` 为空、`wake_submission_id` 指向的记录已经是 `attached`             | 重启前唤醒已经发出，只是没来得及记，补上 `reported_at`，不再发                                                                                                                                                                                                                                                                                                                                                                                                          |
| 已结束、`reported_at` 为空、没有待发的唤醒                                               | 补发唤醒                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

启动时发出的唤醒怎么处理：

- 现有行为：普通会话模块在启动恢复期间放的唤醒一律带 `Deferred` 提交，再用 `agent_daemon_restarted` 暂停主会话的队列（`WakeFromPayload` 里 `IsStarting` 的分支），所以重启后主会话不会被唤醒自动开一轮，要等用户点“继续”。这段逻辑随旧代码删除。
- 讨论里定的规则是：主会话空闲、没有用户的排队消息时直接发唤醒；否则按主会话已有的规则；主会话自己被重启打断的那一轮仍然等用户。
- 按现在的代码，“主会话自己那一轮被重启打断”并不会让它的队列暂停（空队列不暂停），直接发唤醒会让它立刻开一轮，和上一条的最后一句冲突。所以按 9.3 的规则处理（总览 R1）：主会话最近一轮是被重启打断的，唤醒带 `HoldReason` 提交，主会话的队列暂停，等用户点“继续”。主会话重启时本来就空闲的（最近一轮不是被重启打断的），唤醒照常发，开出一轮。

### 9.9 事务（E6）

委派模块的每个命令开一个事务，它调用的 `CreateChild`、`sessioncontext.Send`、`agentrun.AddChildEntry` 都加入这个事务。启动 provider、推送界面、通知观察方都登记到最外层事务提交之后。

`agentrun` 不需要为此改动：它的写入方法本来就加入调用方的事务，并把提交后的工作通过 `AfterCommit` 或返回的 `Followup` 交出来。它的 `Followup` 在写事务里执行会返回 `ErrInWriteTx`（`answerFollowup`、`CancelChild`、`Interrupt`、`Delete` 返回的函数都先检查 `store.InWriteTx`），所以调用方必须把它们登记到提交后。

要求：委派模块在事务里调用的会话模块接口，提交后的工作必须登记到“事务提交后”，不能在自己那一步结束时直接执行。已核对的现状：

| 接口                                                                                                                 | 现在的做法                                      | 能不能在委派模块的事务里调用                                                         |
| -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------ |
| 普通会话 `Commit`（`Change` 都经过它）                                                                               | 推送、取标题、`Dispatch` 都登记在 `AfterCommit` | 能                                                                                   |
| 普通会话 `UpdateQueue`（除 `send_now`）                                                                              | 后续放进 `Dispatch`                             | 能。委派模块不用 `send_now`                                                          |
| 普通会话 `AnswerInteraction`                                                                                         | `Change` 返回后直接执行 `followup(ctx)`         | 不能，要改成登记到提交后                                                             |
| 普通会话 `InterruptTurn`                                                                                             | `Change` 返回后直接执行 `deliver(ctx)`          | 不能。委派模块改用新增的 `CancelChild`（7.2）                                        |
| 普通会话 `DeleteConversation`                                                                                        | 事务结束后执行 `RunFollowups`                   | 不能，也不需要：委派模块不调用它，是它在自己的事务里调用登记的 `BeforeDelete`（9.7） |
| 智能体会话 `send`、`answer`、`Interrupt`、`DeleteSession`                                                            | 后续都登记在 `AfterCommit`                      | 能。对子任务会话的停止、回答、删除不检查智能体归档（7.3）                            |
| 新增的 `CreateChild`、`CancelChild`、`DeleteChild`、`CreateChildSession`、`CancelChildSession`、`DeleteChildSession` | 按本节的要求写                                  | 能                                                                                   |

## 10. IM 设为不可用（E8、F5）

智能体模块删掉旧的直接发送接口后，IM 是它在模块外唯一的调用方（`im/internal/data/downstream/agent_acl.go`）。这一版不让 IM 接入排队，直接关掉：

| 内容                                | 做法                                       |
| ----------------------------------- | ------------------------------------------ |
| IM 的 13 个接口                     | 统一返回新的状态码 `213011 im_unavailable` |
| 启动                                | 不启动 IM 的桥接，不连接 IM 平台           |
| IM 里调用 `Send` 的地方             | 改为返回不可用                             |
| IM 的代码、表、`im_pending_message` | 保留                                       |
| 智能体模块的 `ObserveEvents`        | 保留，IM 不再登记                          |

桌面端没有 IM 的界面（只有生成的协议代码），所以用户侧没有可见变化。以后恢复 IM 时让它用 `Submit`，并去掉 `im_pending_message`，那是另一件事。

## 11. 固定说明（提示词，E20）

说明的文字定义在委派模块的契约里，分两段。

**给主会话的**（随启动配置进入主会话，替换现在 `runtime.go` 里的 `delegationInstructions`）。它要说清：

- 什么时候派、什么时候自己做（小任务不派）。
- 派发前把能预见的关键决定一次问完；没有就直接开始。
- 任务交代里要有：目标、验收标准、已经定下的决定、什么情况要来问。
- 派出之后结束这一轮，不轮询。子任务结束时会被唤醒。
- 每个子任务结束时检查它的结论，需要时用 `read` 看过程，也可以直接看工作目录。
- 不合格就用 `send` 让同一个子任务继续改。同一个子任务来回超过 3 次仍不合格，停下来问用户。
- 全部子任务结束后做一次整体检查，然后给用户总结：做了什么、替你做的决定、需要你决定的。
- 收到 worker 的提问时：能答就答，属于关键决定或拿不准就转给用户。
- 哪五类算关键决定（总览 §3.4）。
- 子任务不能再派子任务。

**给 worker 的**（由委派模块附在第一条任务后面）。它要说清结束时的报告按这几个标题写：结果、改了什么、怎么验证的、自己做的决定、没做完或需要决定的。

报告是给主会话的模型读的文字，代码不解析、不校验。

文字本身在阶段 5 用真实任务反复调，不在本文里定稿。

## 12. 错误码

委派模块登记前缀 `214`，`infra/sessioncontext` 登记 `215`。

| 码     | 名字                            | 含义                                       |
| ------ | ------------------------------- | ------------------------------------------ |
| 214001 | `delegation_task_not_found`     | 子任务不存在，或不属于这个主会话           |
| 214002 | `delegation_caller_invalid`     | 令牌无效，或调用方不是可以派子任务的主会话 |
| 214003 | `delegation_no_running_turn`    | 主会话没有进行中的一轮                     |
| 214004 | `delegation_target_unavailable` | 目标不存在、未安装、已归档或已删除         |
| 214005 | `delegation_interaction_closed` | 提问或授权已经被回答                       |
| 215001 | `session_turn_not_found`        | 要读的那一轮不存在                         |
| 215002 | `session_step_not_found`        | 要读的步骤不存在                           |
| 213011 | `im_unavailable`                | IM 暂不可用                                |

现在普通会话模块里和委派有关的错误码中，201013 `delegation_not_found`、201014 `delegation_not_allowed`、201015 `invalid_delegation_token` 在旧代码移走后不再使用，按“登记后不改、不复用”的规则保留登记；201016 `delegation_delete_not_allowed` 继续使用（子对话不能单独删除、归档）。

新增后运行 `make gen-codes`。

## 13. 要改的规则和文档

| 位置                                                                     | 改什么                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/architecture.md` §9.3.27                                           | 委派从普通会话模块挪到 `modules/delegation`；子任务可以有多轮；委派条目写入后不变；停止主会话不再连带停子任务（原来的“用户停止连带停掉运行中的委派”作废）；连带删除改由委派模块经 `BeforeDelete` 做                                                                                                                                                                                                  |
| `docs/architecture.md` §9.3.24                                           | 全局上限改为排队等待；系统消息的规则；非归属方提交；`infra/sessioncontext`                                                                                                                                                                                                                                                                                                                           |
| `docs/architecture.md` §9.3.26                                           | 智能体会话接入排队；`agent_session.source`                                                                                                                                                                                                                                                                                                                                                           |
| `docs/architecture.md` §9.3.28                                           | IM 设为不可用                                                                                                                                                                                                                                                                                                                                                                                        |
| `docs/architecture.md` §9.8                                              | 新词：子任务的状态、提问的去向（`parent`、`user`）、授权的范围 `parent_session`、事件 `delegation_task.updated`、`grant_use`。“普通对话里发起的子任务”这一行改为（总览 R5）：会话的 `kind`、条目类型、MCP 服务名仍是 `delegation`；一个子任务的记录叫 `delegation_task`，它的 ID 在委派的接口里叫 `task_id`（和 `issue_task` 的写法一样）；不再用的说法只留 `delegated_task` 和单独作对象名的 `task` |
| `AGENTS.md`                                                              | 模块索引（`make gen-index`）                                                                                                                                                                                                                                                                                                                                                                         |
| `shared/errs/prefixes.json`                                              | 登记 `214`、`215`                                                                                                                                                                                                                                                                                                                                                                                    |
| `devtools/internal/archcheck/rules_sql.go`                               | 五张新表的归属                                                                                                                                                                                                                                                                                                                                                                                       |
| `proto/batonai/daemon/v1/delegation.proto`                               | 工具服务（现在是 `ListTargets`、`CreateDelegation`、`ReadDelegation`、`CancelDelegation`）增加发送、回答，读取增加 `view`；`DelegationCaller.conversation_id` 改成会话 ID；新增给界面的 `DelegationService`                                                                                                                                                                                          |
| `proto/batonai/daemon/v1/agent_session.proto`                            | `Send` 换成 `Submit`，新增队列接口，会话带 `source`                                                                                                                                                                                                                                                                                                                                                  |
| `proto/batonai/daemon/v1/agent_conversation.proto`                       | 对话摘要删 `running_delegations`、加 `parent_session_id`；`Queue` 增加系统消息条数。`child_conversation_id` 不在 proto 里，它是排队记录 `item` 的 JSON 字段，在 Go 的 `contract.SubmitItem` 和前端的 `SubmitItem` 里删                                                                                                                                                                               |
| 智能体会话的推送载荷（Go 的 `data/runtime/publisher.go`，不在 proto 里） | `agent_session.events` 加 `from_seq`、`to_seq`（7.3）                                                                                                                                                                                                                                                                                                                                                |

改 proto 后运行 `pnpm gen:proto` 和 `pnpm breaking:proto`。这次有不兼容的改动，按“不需要向后兼容”处理。

## 14. 实施步骤和验证

步骤见总览 §8。每一步的验证：

| 步骤 | 验证                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1a   | 单测：到上限时提交留在队列、不暂停；一轮结束后另一个会话的记录被开出；带 `Resumes` 的不受限；系统消息不占 100 条。用 `batonctl` 把上限配成 2，开三个会话各发一条，看第三条在第一条结束后开始                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 1b   | 单测：三种读对各类条目的整理和限长；`Send`、`Amend`、`Withdraw` 之后归属方收到 `OnEvents`、自己那一行更新                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 1c   | 单测：会话正在跑时再提交，消息进队列并在上一轮结束后发出；记忆在发出时才准备，第一轮的冻结索引和已告知状态在提交后才写，回调返回 `Hold` 时不写；第一轮的判断在队列写过事件之后仍然正确；归档的会话、归档的智能体不发；推送带 `from_seq`、`to_seq`。`batonctl` 走一遍智能体会话的提交和队列操作                                                                                                                                                                                                                                                                                                                                                                                               |
| 2    | 单测覆盖 9.1、9.2、9.3、9.7、9.8 的每一行，以及跨模块的创建（普通会话派给智能体时，委派条目的事件到了普通会话这一行；智能体聊天派给 provider 时子对话不出现在会话列表、不带委派工具）。`batonctl`：派给 provider 和派给智能体各一次，子任务结束后主会话被唤醒；主会话正在跑时两个子任务先后结束，只有一条唤醒；重启后 `running` 的子任务接续一次；用户停止主会话的一轮后子任务继续跑，结束后的唤醒留在暂停的队列里，点“继续”后发出；子任务会话的队列暂停时主会话再发消息，队列恢复；主会话那一轮被重启打断时，唤醒进队列并暂停；删除主会话后另一个模块的子会话、委派的五张表都不留记录；归档智能体后它的子任务仍能停止、回答、随主会话删除。迁移：用一份带旧子任务的数据库升级，卡片状态正确 |
| 3    | 单测覆盖 9.4 的去向表和 9.5 的“同类”表。`batonctl`：worker 提问 → 主会话回答；主会话转交 → 用户回答；授权选“所有子任务” → 另一个子任务的同类请求自动通过，`delegation_grant_use` 有记录                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

每一步改完 Go 后运行 `make check`。

## 15. 实施时要确认的事

| 事项                                         | 说明                                                                                                                                                                                       |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `beginTurn` 和排队的名额判断不叠加           | 5.1。`Manager.Send` 要能区分“排队开出的”和“直接 `Send` 的”                                                                                                                                 |
| 立即发送时名额不够                           | 5.1。被打断的那一轮结束后，选中的那一条开不出来（名额被直接 `Send` 的会话占了）时，清掉立即发送的标记，记录留在队首等补位；队列按 `priority_resume` 恢复或保持暂停。实现时按这个写并补单测 |
| 会话模块接口的提交后工作                     | 9.9 的表，`AnswerInteraction` 要改                                                                                                                                                         |
| 计划审批的形式                               | 总览 §9.2                                                                                                                                                                                  |
| “同类”的归一规则                             | 9.5，对着三个 provider 验证                                                                                                                                                                |
| 迁移里 `submission_id` 的回填                | 8.3。已结束的旧子任务可能找不到排队记录                                                                                                                                                    |
| `conversation.parent_conversation_id` 这一列 | 7.2、9.7。连带删除改由委派模块做之后它没有读取方了，确认前端和其他查询都不再用，再删                                                                                                       |
| 子任务会话不能单独删除、归档的错误码         | 9.7。普通会话用已有的 201016；智能体模块没有对应的码，在它的契约里登记一个                                                                                                                 |

review 时已核对、不再需要确认的：归属方回调对不带私有字段的 `item` 的处理（5.3）；重启恢复对空队列不暂停（9.8）；父会话是智能体会话时子对话的识别（7.2，daemon 的列表查询本来不排除子对话，是前端过滤的）；智能体“已告知的记忆”的保存位置（7.3，改为回调里登记到提交后）。
