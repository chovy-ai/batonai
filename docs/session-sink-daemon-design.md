# 会话公共能力下沉 · daemon 子方案：排队下沉到 `infra/agentrun`

> 日期：2026-11-29
> 状态：方案已逐项讨论确认；已按三份 review（架构规范、逻辑、歧义）修订；修订时新增的 7 项决定（D1–D7）已于 2026-11-29 确认，汇总在[总览 §5](session-sink-plan.md)
> 范围：`daemon/internal/infra/agentrun`、`daemon/internal/modules/agentconversation`，以及 `modules/agent` 一处小改动
> 总览：[session-sink-plan.md](session-sink-plan.md)
> 参考：`docs/architecture.md` §3.2、§4.3、§9.3.2、§9.3.6、§9.3.20、§9.3.24、§9.3.27、§9.7、§9.8

文中的 Go 和 SQL 都是草案，用来说明形状，没有编译过。名字在实施时按词汇表（§9.8）核对。

本文用到的几个词：

| 词       | 意思                                                                                                                 |
| -------- | -------------------------------------------------------------------------------------------------------------------- |
| 会话     | `agentrun` 里的一个 session，一个会话对应一个 provider 的对话                                                        |
| 对话     | 普通会话模块的一行 `conversation`。一个对话对应一个会话                                                              |
| 归属方   | 拥有某个会话的业务模块。会话上记着归属类型和归属 ID，例如普通会话的归属类型是 `agentconversation`，归属 ID 是对话 ID |
| 一轮     | 一次用户输入和模型对它的全部回应                                                                                     |
| 队列     | 一个会话的排队状态：版本号、是否暂停、暂停原因、排队条数、“立即发送”的切换信息。每个会话最多一行                     |
| 排队记录 | 用户提交的一条输入。排队中是 `queued`，发出后是 `attached`，被删除是 `removed`                                       |
| 切换     | “立即发送”从请求停止当前一轮，到选中的那条发出（或放弃）之间的这段状态                                               |
| 回调     | 专指“发出一轮之前，`agentrun` 向归属方取这一轮的配置”，接口名 `TurnPreparer`                                         |
| 通知     | 专指 `agentrun` 现有的 `Observer.OnEvents`：事件发生后告诉归属方                                                     |
| 启动配置 | 开一轮时交给 provider 进程的配置：说明、环境变量、MCP、技能。它不落盘，每次发送都要给出                              |

队列有四种状态，后文都用这四个说法：

| 状态       | 判断                                           |
| ---------- | ---------------------------------------------- |
| 运行       | 没有暂停                                       |
| 用户暂停   | 已暂停，没有暂停原因                           |
| 因错误暂停 | 已暂停，有暂停原因（错误码+说明）              |
| 切换中     | 记着“立即发送”选中的记录。此时队列一定是暂停的 |

---

## 1. 结论

- 排队从普通会话模块搬进 `agentrun`，成为可选能力。用排队的调用方调用新的排队方法，不用的继续调用现有的 `Send`。
- `agentrun` 新增一个回调：发出一轮之前，向会话的归属方取这一轮的配置。回调由业务模块实现。
- “中断后带着答案重开一轮”的文字拼装收进 `agentrun`，普通会话和智能体两个模块各删一份。任务面板那一份文字不同，不动（见总览 D4）。
- 委派和叫醒不下沉。
- proto、界面使用的 ID、事件的名称和内容、事件的先后顺序都不变。

## 2. 架构图

改造后的模块关系。实线是调用，虚线是 `agentrun` 回到业务模块的两种情况。

```mermaid
flowchart TB
  UI["界面的命令 / 模型的工具调用（MCP）"]

  subgraph modules["业务模块 modules"]
    AC["agentconversation 普通会话<br/>对话这一行、对外接口、委派和叫醒、旁支和分叉"]
    AG["agent 智能体会话"]
    IS["issue 任务面板"]
    IM["im"]
  end

  subgraph infra["infra/agentrun"]
    Q["排队（可选，新增）<br/>agentrun_queue、agentrun_submission"]
    S["会话的运行和记录（已有）<br/>session、turn、message、event、interaction"]
  end

  UI --> AC
  UI --> AG
  UI --> IS
  IM --> AG

  AC -- "Submit、UpdateQueue、TakeQueued、HoldQueue" --> Q
  AC -- "Steer、Interrupt、Answer" --> S
  AG -- "Send（不排队）" --> S
  IS -- "Send（不排队）" --> S
  Q -- "把排队记录开成一轮" --> S

  Q -. "回调 PrepareTurn：取这一轮的配置" .-> AC
  S -. "通知 OnEvents：事件发生后" .-> AC
  S -. "通知 OnEvents" .-> AG
  S -. "通知 OnEvents" .-> IS
```

改造前后的区别：

|                    | 改造前                                                                               | 改造后                                                |
| ------------------ | ------------------------------------------------------------------------------------ | ----------------------------------------------------- |
| 排队的规则和存储   | 在 `agentconversation` 里（`biz/queue`、`submission` 表、`conversation` 表的队列列） | 在 `agentrun` 里（两张 `agentrun_` 表）               |
| 一轮结束后发下一条 | `agentrun` 通知 `agentconversation`，后者再调 `Send`                                 | `agentrun` 自己发，发之前回调归属方取配置，发完再通知 |
| 智能体、任务面板   | 调 `Send`                                                                            | 不变                                                  |

## 3. 模块的调用方和职责

### 3.1 `agentrun` 的调用方和现状

`agentrun` 有三个调用方，IM 通过智能体会话间接使用。

| 能力                   | 普通会话           | 智能体会话                                   | 任务面板             | 现状                             |
| ---------------------- | ------------------ | -------------------------------------------- | -------------------- | -------------------------------- |
| 会话、轮次、记录、事件 | 用                 | 用                                           | 用                   | 已在 `agentrun`                  |
| 提问授权和回答         | 用                 | 用                                           | 用                   | 已在 `agentrun`                  |
| 中断后带着答案重开一轮 | 用                 | 用                                           | 用                   | 三个模块各写了一份，其中两份相同 |
| 忙的时候排队           | 自己实现，上限 100 | 没有，忙时拒绝；IM 自己又实现了一份，上限 20 | 不需要，它排的是任务 | 两份实现                         |
| 父子会话               | 用                 | 方案二才用                                   | 不用                 | 已在 `agentrun`                  |

由此得到三个判断：

1. 排队已经被实现了两次，它是多个调用方都需要的基础能力，应该在 `agentrun`。
2. 任务面板不需要消息排队，所以排队必须是可选的，不能替换直接发送。
3. 带着答案重开一轮的文字，普通会话（`biz/queue/queue.go`）和智能体（`biz/session/commands.go`）两份相同（“The interrupted action was … The user chose …”）；任务面板（`biz/execution/prompt.go`）的不同（“The daemon restarted while waiting for your …”，后面还带原始请求）。提问授权归 `agentrun` 管，相同的那两份收成一份。

委派和叫醒不满足“三个调用方都能用”，也不是会话运行和记录的一部分，所以不放进 `agentrun`。

### 3.2 改造后各模块的职责

**`infra/agentrun`**

| 负责                                                                   | 不负责                                                                      |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| 会话、轮次、消息、事件、提问授权的存储和运行（已有）                   | 对话的标题、预览、未读、归档、列表                                          |
| 父子会话的关系、主会话里的子任务卡片、运行计数、连带停止（已有）       | 派给谁、任务怎么写、要不要叫醒、叫醒时说什么                                |
| 排队：接受输入、按顺序发出、暂停和恢复、立即发送、重启后的处理（新增） | 排队记录里只有某个调用方才有的字段（引用、每条消息的设置、子对话 ID）的含义 |
| 队列和排队记录的存储（新增）                                           | 启动配置的内容。它只负责在发出前向归属方要                                  |
| 排队记录带的文件的绑定和释放（新增，和已发出消息的文件同一种做法）     | 对外的 RPC 接口，以及向界面推送                                             |
| 把已回答的中断提问拼成下一轮的文字（新增）                             | 决定什么时候重开这一轮；归属方自己的事件（如 `conversation.updated`）的内容 |

**`modules/agentconversation`（普通会话）**

| 负责                                                                                       | 不负责             |
| ------------------------------------------------------------------------------------------ | ------------------ |
| 对话这一行：标题、预览、未读、归档、置顶、项目、旁支和分叉的来源，以及列表摘要里的排队条数 | 排队的规则和存储   |
| 对外的 RPC 接口，把对话 ID 换成会话 ID，做自己的检查（已归档、内容校验）                   | 一轮结束后发下一条 |
| 实现回调：每条消息的设置、启动配置、旁支快照、被引用对话的内容、子任务结果                 | 排队记录的文件绑定 |
| 收到事件后更新自己这一行，并向界面推送                                                     |                    |
| 委派和叫醒：工具接口、子对话的创建、读结果、放叫醒消息、连带删除                           |                    |
| 旁支、分叉、压缩、导入、工作区                                                             |                    |

**`modules/agent`（智能体）**

方案一里职责不变，仍然直接调用 `Send`，不使用排队。唯一的改动是删掉自己那份文字拼装，改用 `agentrun` 给出的文字。

**`modules/issue`（任务面板）、`modules/im`**

不变。任务面板保留自己那份文字拼装。IM 自己的 `im_pending_message` 排队保留，等智能体会话接入排队后再去掉。

## 4. 范围

**做：**

- `agentrun` 新增排队的方法、排队的两张表、发出一轮之前的回调。
- `agentrun` 在回答的返回值里给出重开一轮的文字。
- 普通会话模块改为调用 `agentrun` 的排队，自己保留对话特有的处理。
- 智能体模块删掉自己那份文字拼装。

**不做：**

- 智能体会话接入排队。它在方案一里仍然忙时拒绝。
- IM 模块的排队。
- 委派、叫醒、可派对象。
- 全局运行上限 `MaxRunningTurns`。
- proto 和前端接口。
- 任务面板模块。

## 5. 目录结构

标记：`新增`、`改`、`删`、`缩小`。没有标记的文件不动。

### 5.1 `infra/agentrun`

架构检查（`GO-DIR-01`）规定 `infra/<能力>/` 下只能有一个契约文件 `<能力>.go`，测试也不能放在契约目录。所以排队的契约全部写进现有的 `agentrun.go`（现在 1145 行，预计增加约 250 行），不新增 `queue.go`、`resume.go`；测试放在 `agentrunimpl/`。

```
daemon/internal/infra/agentrun/
├── agentrun.go                    改    Service 新增排队的方法和 Prepare；新增 TurnPreparer、排队的类型、常量、错误；
│                                        AnswerResult 新增 ResumeText；包注释补充排队
├── agentrun.md                    改    补充排队用到的词
├── agentrunimpl/
│   ├── sessions.go                改    保存回调的登记
│   ├── session-callback.go        改    一轮结束的那一个函数里加上队列的处理；Recover 时处理队列
│   ├── session-read.go            改    ListRecoverable 带上有排队记录的会话
│   ├── queue.go                   新增  Submit、GetQueue、QueueStates、SubmissionForRequest、TakeQueued、HoldQueue
│   ├── queue-actions.go           新增  UpdateQueue 的 pause、resume、remove、replace、reorder
│   ├── queue-priority.go          新增  UpdateQueue 的 send_now，以及它的收尾
│   ├── queue-dispatch.go          新增  把一条排队记录开成一轮：调用回调、应用设置、开一轮
│   ├── resume.go                  新增  把已回答的中断提问拼成文字
│   ├── queue_test.go 等           新增  排队的测试，见 16
│   └── persistence/
│       ├── queries.sql            改    新增两张表的查询
│       └── models.go、querier.go、queries.sql.go   改  sqlc 重新生成
└── agentruntest/mock.go           改    重新生成

daemon/internal/infra/store/migrations/
└── 00NN_agentrun_queue.sql        新增  编号取下一个可用的，现在最新是 0028

devtools/internal/archcheck/rules_sql.go   改  表的归属：新增 agentrun_queue、agentrun_submission 归 infra/agentrun；去掉 submission
```

### 5.2 `modules/agentconversation`

```
daemon/internal/modules/agentconversation/
├── contract/
│   ├── queue.go                   改    Queue、Submission、QueueContent、QueueAction 改成 agentrun 同名类型的别名；
│   │                                    五个队列错误改成 agentrun 错误的别名；ErrInvalidItem 和 QueueService 不变
│   └── agentconversation.md       改    队列相关的词改为指向 agentrun.md
├── internal/biz/
│   ├── queue/
│   │   ├── queue.go               缩小  737 行 → 各命令的入口：自己的检查，然后调用 agentrun
│   │   ├── callback.go            缩小  只留处理事件的函数和启动恢复的编排
│   │   ├── prepare.go             新增  回调的业务逻辑，内容来自现在的 openTurn
│   │   ├── priority.go            删    搬进 agentrun
│   │   └── replace.go             删    搬进 agentrun
│   ├── conversation/
│   │   ├── unit.go                改    Record 去掉 9 个队列字段，保留 QueueCount；ChangeUnit 去掉 ClearQueuePause、ClearPriority；
│   │   │                                 Repo 去掉 ConversationsWithQueue；FileReleaser 删掉
│   │   ├── manager.go             改    删除对话时不再释放文件；ApplyStoredPermission 里“是否在切换中”改从 agentrun 读
│   │   └── title.go               改    判断“队列为空或已暂停”改从 agentrun 读
│   ├── delegation/delegation.go   改    三处用到排队的地方改为调用 agentrun（见 12）；删除子对话时不再释放文件
│   └── branch/branch.go           改    旁支接手排队记录改为 TakeQueued 再 Submit；压缩前“是否在切换中”改从 agentrun 读
├── internal/data/
│   ├── persistence/
│   │   ├── submission_repo.go     删
│   │   ├── queries.sql            改    去掉 submission 的 7 个查询和 ConversationsWithQueue；SaveConversation 去掉 8 个队列列
│   │   ├── conversation_repo.go   改    去掉 8 个队列列的读写
│   │   └── models.go、querier.go、queries.sql.go   改  sqlc 重新生成
│   └── runtime/
│       ├── runtime.go             改    加上排队方法的适配；把 agentrun 的“内容不合法”换成本模块的 ErrInvalidItem
│       ├── preparer.go            新增  实现 agentrun.TurnPreparer，转调 biz/queue 的 prepare
│       ├── observer.go            不动
│       └── files.go               删    文件改由 agentrun 绑定在会话上
├── internal/service/
│   └── samples_test.go            改    样例里的队列错误码
├── internal/service/ 其余          不动  接口和 proto 不变
└── module.go                      改    装配：去掉 SubmissionRepo、FileStore；在登记 Observer 的同一处登记回调
```

`biz` 不能引用 `infra/agentrun`（`GO-LAYER-04`）。所以：

- `agentrun.TurnPreparer` 由 `internal/data/runtime/preparer.go` 实现，它转调 `biz/queue` 的函数。登记写在 `module.go`，和现有的 `deps.Runtime.Observe(...)` 并列。
- `biz` 用到的 `agentrun` 类型，一律通过本模块 `contract` 里的别名取得。这和现有的 `Turn = agentrun.Turn`、`ErrNoRunningTurn = agentrun.ErrNoRunningTurn` 是同一种做法，不保留两份类型再互相转换。

### 5.3 其他

```
daemon/internal/modules/agent/internal/data/runtime/        改  回答的结果里带上 agentrun 给的 ResumeText
daemon/internal/modules/agent/internal/biz/session/commands.go   改  删掉 detachedInput，用结果里的文字
daemon/internal/shared/errs、docs/status-codes.md、
packages/infra/src/daemon-transport/status-codes.interface.ts    改  make gen-codes 生成
packages/features/agent-conversation/src/common/conversation-error.ts、
  src/agent-conversation/impl/conversation-command-manager.ts（及其测试）   改  五个状态码的名字，见 10
samples/agent-conversation/*.json（3 个文件带 201040）                    改  队列错误码
daemon/cmd/daemon/conversation_test.go、conversation_side_test.go          不动  引用的队列错误仍从普通会话的 contract 取，名字不变；实施时确认
```

## 6. 接口改造

### 6.1 `agentrun` 契约：新增的方法

排队的方法直接加在 `agentrun.Service` 上，不另起一个接口类型。和 `agentrun` 现有的写入方法一样，它们加入调用方的事务，把事件和提交后要执行的动作放在返回值里。

```go
// ---- 加在 Service 上 ----

// Prepare 按归属类型登记回调，和现有的 Observe 并列，在装配时调用一次。
// 登记了回调的归属类型才能使用排队。
Prepare(ownerKind string, preparer TurnPreparer)

// Submit 接受一条输入。满足 7.1 的条件时立即开一轮，否则排队。
Submit(ctx context.Context, sessionID string, input *SubmitInput) (SubmitResult, error)
// UpdateQueue 执行带版本号校验的操作：pause、resume、remove、replace、reorder、send_now。
UpdateQueue(ctx context.Context, sessionID string, action *QueueAction) (QueueResult, error)
// TakeQueued 取走一条排队中的记录并返回它，用来把它交给另一个会话。
TakeQueued(ctx context.Context, sessionID, submissionID string, revision int64) (TakeResult, error)
// HoldQueue 暂停队列，不校验版本号。规则见 7.5。
HoldQueue(ctx context.Context, sessionID string, reason *errs.Error) (QueueResult, error)

// GetQueue 返回队列和排队中的记录。
GetQueue(ctx context.Context, sessionID string) (QueueContent, error)
// QueueStates 一次读出多个会话的队列摘要。没有队列行的会话不出现在结果里。
QueueStates(ctx context.Context, sessionIDs []string) (map[string]QueueState, error)
// SubmissionForRequest 按请求 ID 找这个会话里已接受的记录。
SubmissionForRequest(ctx context.Context, sessionID, requestID string) (Submission, bool, error)
```

```go
type SubmitInput struct {
	Item      json.RawMessage // 排队记录的内容，见 6.4
	RequestID string          // 可选。重试时用它找到第一次接受的那条记录，见 7.1
	Resumes   []string        // 可选。这一轮恢复哪些被中断的提问
	Deferred  bool            // 只入队，不发出
}

type SubmitResult struct {
	Submission Submission
	Queue      Queue
	Turn       *Turn          // 立即开出一轮时非空
	Events     []SessionEvent
	Followup   Followup       // 立即开出一轮时是“启动 provider”，否则为空
}

type QueueResult struct {
	Queue    Queue
	Events   []SessionEvent
	Followup Followup
}

type TakeResult struct {
	Submission Submission // 被取走的记录，内容在 Item 里
	Queue      Queue
	Events     []SessionEvent
}

// QueueState 是批量读取用的摘要。
type QueueState struct {
	QueuedCount          int64
	Paused               bool
	PrioritySubmissionID string // 非空表示切换中
}
```

`Queue`、`Submission`、`QueueContent`、`QueueAction` 四个类型从普通会话模块的契约搬过来，字段和 JSON 的键都不变，因为 `queue.updated`、`submission.updated` 两个事件的内容就是它们。普通会话模块的契约把这四个名字改成别名。

`agentrun.SubmitInput`、`agentrun.SubmitResult` 和普通会话契约里已有的 `SubmitInput`、`SubmitResult` 同名但不是一回事：前者的内容是原始 JSON，后者是普通会话自己带类型的内容。两者分属两个包，普通会话的那两个不变。

各方法的边界情况：

| 情况                                                                          | 结果                                                                   |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| 归属类型没有登记回调，调用 `Submit`、`UpdateQueue`、`TakeQueued`、`HoldQueue` | 返回 `ErrInvalid`，不建队列行                                          |
| 归属类型没有登记回调，调用 `GetQueue`、`QueueStates`、`SubmissionForRequest`  | 按“没有队列行”返回：空队列、空结果、未找到                             |
| 没有登记回调的会话一轮结束、停止、重启                                        | 不做任何队列处理，不产生队列行和队列事件                               |
| 同一个归属类型登记两次                                                        | 后一次覆盖前一次，和现有的 `Observe` 相同。只在装配时调用              |
| 读取的三个方法                                                                | 可以在事务里也可以在事务外调用。在事务里读到的是这个事务已经写入的内容 |
| 操作没有产生变化（已暂停时再 `pause`、顺序相同的 `reorder`）                  | 返回当前的队列，`Events` 为空，版本号不变                              |

### 6.2 `agentrun` 契约：回调

```go
// TurnPreparer 在一条排队记录开出一轮之前，提供只有归属方知道的内容。
type TurnPreparer interface {
	PrepareTurn(ctx context.Context, session *Session, request *TurnRequest) (TurnPreparation, error)
}

type TurnRequest struct {
	Submission Submission  // 要发出的这条排队记录，内容在 Item 里
	Trigger    TurnTrigger // 为什么现在发：submit、next、priority、resume
}

type TurnPreparation struct {
	Hold             bool          // true 表示先不发，记录留在队列里
	Settings         SettingsPatch // 开这一轮之前要应用到会话上的设置。空表示不改
	Events           []AppendEvent // 归属方自己的事件，写在这一轮的用户消息之前
	Launch           *Launch       // 启动配置
	Context          string        // 只给模型看的内容
	ReferencePrefix  string
	PromptPrefix     string
	ObserveWorkspace bool
}
```

`SettingsPatch`、`AppendEvent`、`Launch` 都是 `agentrun` 已有的类型。

`Trigger` 的四个取值：

| 取值       | 什么时候                                                 |
| ---------- | -------------------------------------------------------- |
| `submit`   | 调用方刚提交，会话空闲，立即发出                         |
| `next`     | 上一轮完成后发下一条，或 `resume` 操作恢复队列后发下一条 |
| `priority` | “立即发送”选中的那条                                     |
| `resume`   | 带着已回答的中断提问重开一轮（提交时带了 `Resumes`）     |

回调的规则在第 8 节。

### 6.3 `agentrun` 契约：行为有变化的现有内容

签名都不变，只有 `AnswerResult` 多一个字段。

| 内容                                   | 变化                                                                                                        |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `AnswerResult`                         | 新增 `ResumeText string`。`DetachedInteractions` 非空时，它是 `agentrun` 拼好的下一轮文字；否则为空         |
| `Recover`                              | 多做两件事：清掉未完成的切换；队列里有记录就以“daemon 已重启”（202014）为原因暂停。队列事件放进返回的事件里 |
| `ListRecoverable`                      | 结果里加上有排队记录、但没有运行状态需要恢复的会话                                                          |
| `Delete`                               | 会话删除时，队列和排队记录随外键一起删除，绑定在会话上的文件一起释放                                        |
| 一轮结束（所有路径）                   | 先处理队列（7.2、7.4），再调用 `Observer.OnEvents`。归属方收到的事件里包含队列事件和新开的那一轮            |
| `Send`、`Answer`、`Interrupt`、`Steer` | 不变。`Send` 不经过队列，不调用回调                                                                         |

“一轮结束”在 `agentrun` 里有多条路径会到：provider 正常回调、发出失败、停止后的收尾、回调失败后的补救、`Recover`。队列的处理写在它们共用的那一个结束函数里，只写一份。其中 `Recover` 结束的那些轮不按 7.2 处理，按上表 `Recover` 那一行处理。

### 6.4 排队记录的内容

内容是一段 JSON，格式不变。`agentrun` 只解读所有调用方都有的字段，其余字段原样保存，在回调里交给归属方。

| 字段                                                           | 谁解读                                                                                           |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `text`、`files`、`paths`                                       | `agentrun`：组成这一轮的用户消息                                                                 |
| `kind`                                                         | `agentrun` 原样写进消息，不看取值；取值由归属方定义。空表示用户输入                              |
| `model`、`reasoning_effort`、`service_tier`、`permission_mode` | 归属方：在回调里读出来，放进 `TurnPreparation.Settings`；设置有变化时产出自己的事件放进 `Events` |
| `references`                                                   | 归属方：在回调里读取被引用的内容                                                                 |
| `child_conversation_id`                                        | 归属方：在回调里读取子任务结果                                                                   |

每条消息的设置为什么交给归属方：现在发出一条带设置的消息时，普通会话模块会先改设置，并写一个 `conversation.updated`（内容是新设置）事件，位置在用户消息之前。这个事件名是普通会话的，`agentrun` 不能认识它。所以由归属方在回调里决定改什么、写什么事件，`agentrun` 只负责把设置应用到会话上、把事件按顺序写进去。

校验和整理的分工：

- **普通会话模块，在调用 `Submit` 或 `replace` 之前：** 现有的全部校验照旧，失败时返回本模块的 `ErrInvalidItem`（201003，不变）。包括：内容不超过 2MB，最多 20 个文件，文字、文件、路径不能全空，用户提交的内容不能带 `kind` 和 `child_conversation_id`，`references` 合法。校验通过后把带类型的内容序列化成 JSON 交给 `agentrun`。
- **`agentrun`：** 再检查所有调用方都适用的部分（大小、文件个数、不能全空、文件存在），不通过时返回 `ErrInvalid`。普通会话模块的 `data/runtime` 适配把它换成 `ErrInvalidItem`，所以界面看到的错误码不变。这和现在 201007–201009 从 `agentrun` 的错误换过来是同一种做法。
- **`agentrun` 保存时的整理：** `files`、`paths` 保存成数组（没有时是空数组）；文件的名称、大小、类型从文件存储补全；不认识的字段原样保留。

### 6.5 普通会话模块的对外契约

`contract/queue.go` 的 `QueueService` 六个方法签名不变：`GetQueue`、`Submit`、`Steer`、`InterruptTurn`、`AnswerInteraction`、`UpdateQueue`。`service` 层和 proto 都不动。

类型和错误的变化：

| 名字                                                                                                         | 变化                                                             |
| ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| `Queue`、`Submission`、`QueueContent`、`QueueAction`                                                         | 改成 `agentrun` 同名类型的别名，字段不变                         |
| `SubmitItem`、`SubmitInput`、`SubmitResult`                                                                  | 不变，仍是普通会话自己的类型                                     |
| `ErrInvalidItem`（201003）                                                                                   | 不变，留在普通会话                                               |
| `ErrQueueFull`、`ErrQueueRevisionMismatch`、`ErrSubmissionNotQueued`、`ErrQueueTransition`、`ErrQueuePaused` | 名字保留，改成 `agentrun` 错误的别名；错误码换到 202 段（见 10） |

名字保留，所以 `biz` 里和 `daemon/cmd/daemon` 的测试里现有的引用不用改。

### 6.6 普通会话模块的内部接口

这些接口定义在 `biz` 里，由 `data` 实现。

| 接口                                     | 改动                                                                                                                                                                                                                       |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `queue.Repo`（排队记录的 7 个读写方法）  | 整个删掉                                                                                                                                                                                                                   |
| `queue.FileStore`（`Get`、`Retain`）     | 整个删掉                                                                                                                                                                                                                   |
| `conversation.FileReleaser`（`Release`） | 整个删掉                                                                                                                                                                                                                   |
| `queue.Runtime`                          | 去掉 `Send`。新增 `Submit`、`GetQueue`、`UpdateQueue`、`HoldQueue`、`SubmissionForRequest`，对应 `agentrun` 的同名方法。其余保留：`Get`、`Steer`、`Interrupt`、`Answer`、`ListRecoverable`、`Recover`、`SettleDelegations` |
| `conversation.Runtime`                   | 新增 `QueueStates`，标题生成和 `ApplyStoredPermission` 用它                                                                                                                                                                |
| `branch.Runtime`                         | 新增 `TakeQueued`、`Submit`、`QueueStates`。`Compact` 不变                                                                                                                                                                 |
| `delegation.WakeEnqueuer`                | `AcceptSubmission`、`EnqueueSubmission`、`PauseQueue` 三个方法换成 `Submit`、`HoldQueue`，不再接收 `ChangeUnit`。`IsStarting` 保留                                                                                         |
| `queue.DelegationWaker`                  | `WakeFromPayload` 保留，在处理事件的函数里调用；`WakeContext` 保留，改在回调的逻辑里调用                                                                                                                                   |
| `conversation.QueueReader`               | 保留，实现改为读 `agentrun`                                                                                                                                                                                                |
| `conversation.Repo`                      | 去掉 `ConversationsWithQueue`                                                                                                                                                                                              |
| `conversation.Record`                    | 现在有 10 个队列字段。去掉 9 个，保留 `QueueCount`（见总览 D3）                                                                                                                                                            |
| `conversation.ChangeUnit`                | 去掉 `ClearQueuePause`、`ClearPriority`                                                                                                                                                                                    |
| `conversation.LaunchSpec`、`LaunchFor`   | 不变，改在回调的逻辑里使用                                                                                                                                                                                                 |

排队包对外的协作方法 `AcceptSubmission`、`EnqueueSubmission`、`PauseQueue`、`CheckQueueRevision`、`QueuedSubmission`、`RemoveQueued`、`DecodeUserItem` 里，前六个删掉，调用方改用上表的接口；`DecodeUserItem` 保留，它是普通会话自己的校验。

### 6.7 智能体模块

删掉本模块的 `detachedInput`。回答一个已断开的提问后，`data/runtime` 的适配把 `AnswerResult.ResumeText` 带进本模块自己的结果类型，`biz` 用它作为下一轮的文字。开这一轮仍然调用现有的 `Send`，带自己的启动配置。普通会话模块同样处理。

## 7. 排队的规则

这一节把现有行为逐条写出来，下沉后必须相同。

### 7.1 提交

`agentrun.Submit` 按顺序判断：

1. **带了请求 ID。** ID 最长 128 个字符。这个会话里已有同一个请求 ID 的记录时：收到的内容和第一次的内容指纹相同，返回原来那条，不新建、不产生事件；指纹不同，返回参数不合法的错误。指纹是收到的内容字节的 SHA-256，所以归属方每次必须给出相同的序列化结果。没有带请求 ID 时，表里存空值，不参与去重。
2. **带了 `Resumes`。** 会话有进行中的一轮：返回 `ErrBusy`。队列在切换中：返回切换中的错误。不检查 100 条的上限。
3. **没有带 `Resumes`。** 排队中的记录已有 100 条：返回队列已满。
4. **写入。** 检查并整理内容（6.4），绑定文件，写入一条 `queued` 记录，位置取“当前版本号加一”。版本号加一，写 `submission.updated`、`queue.updated`。
5. **决定是否立即开一轮：**

| 情况                                                     | 结果                         |
| -------------------------------------------------------- | ---------------------------- |
| `Deferred` 为真                                          | 只入队                       |
| 带了 `Resumes`                                           | 立即开一轮，不看队列是否暂停 |
| 队列在运行、会话没有进行中的一轮、这条是队列里唯一的一条 | 立即开一轮                   |
| 其他                                                     | 留在队列                     |

普通会话模块在调用 `agentrun.Submit` 之前做的事，顺序和现在相同：

1. 带了请求 ID 时，先用 `SubmissionForRequest` 找。找到就直接交给 `agentrun.Submit` 处理（它会比对指纹并返回原记录）。所以对一个已归档的对话重试同一个请求，仍然返回第一次的结果，和现在相同。
2. 对话已归档：拒绝。
3. 校验内容（6.4）。

### 7.2 一轮结束之后

| 这一轮的结果                     | 队列的处理                                                                 |
| -------------------------------- | -------------------------------------------------------------------------- |
| 队列在切换中（不管这一轮是哪个） | 按 7.4 处理，不走下面两行                                                  |
| 完成                             | 队列里有记录、队列在运行：把位置最靠前的一条开成一轮（7.3）                |
| 失败或被停止                     | 队列里有记录、队列在运行：暂停，原因记为“上一轮没有完成”。队列为空则不处理 |

排队记录的先后按位置排，位置相同时按 ID 排。

### 7.3 把一条排队记录开成一轮

提交后立即发、上一轮完成后发下一条、恢复队列后发、立即发送，走的是同一段步骤：

1. 调用回调 `PrepareTurn`，传入会话当前的状态和这条记录。
2. 回调返回 `Hold` 或错误：按 8.2 处理，不再往下。
3. 把 `Settings` 应用到会话上；把 `Events` 写进事件。
4. 用记录里的文字、文件、路径，加上回调给的前缀和只给模型看的内容，开一轮。这一步和 `Send` 用的是同一段代码。写 `message.created`（带着这条记录的 ID）、`turn.started`。
5. 记录改为 `attached`，记下消息 ID；排队条数减一，版本号加一；写 `submission.updated`、`queue.updated`。
6. 启动 provider 是提交之后才做的动作：
   - 调用方发起的命令（`Submit`、`UpdateQueue`）：放在返回值的 `Followup` 里，由调用方在提交并推送之后执行，和现在的 `Send` 相同。
   - 一轮结束时由 `agentrun` 自己发下一条：`agentrun` 在调用完 `Observer.OnEvents` 之后，自己把它登记为提交后的动作。归属方的推送是在 `OnEvents` 里登记的，所以推送仍然先于启动，和现在的先后相同。

空闲时提交一条带设置的消息，事件的顺序和现在相同：

```
submission.updated（queued） → queue.updated → conversation.updated（设置有变化时才有，来自回调的 Events）
→ message.created → turn.started → submission.updated（attached） → queue.updated
```

版本号在这个过程里加了两次。

### 7.4 立即发送（`send_now`）

1. 校验版本号。请求里带的“当前这一轮的 ID”必须和会话正在进行的一轮相同，否则返回“没有进行中的一轮”。选中的记录必须在排队中。
2. 会话没有进行中的一轮：直接把选中的那条开成一轮（7.3，`Trigger` 是 `priority`）。到此结束。
3. 有进行中的一轮：请求停止它，不连带停止子任务。记下三样东西：选中的记录、等待结束的那一轮、暂停前队列是否在运行。然后暂停队列。版本号加一，写 `queue.updated`。停止的请求放在返回值的 `Followup` 里。
4. 调用方提交并推送之后执行 `Followup`。`Followup` 做两件事：把停止的请求送给 provider；然后 `agentrun` 自己开一个事务做收尾，并通过 `Observer.OnEvents` 通知归属方。收尾不随调用方的请求取消而取消。收尾只在“选中的记录、等待的那一轮”都还和第 3 步记下的相同时才做：

| 送达的结果 | 那一轮此时的状态 | 收尾                                                                                                                       |
| ---------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 失败       | 不看             | 清掉第 3 步记下的内容，把失败原因记为队列的暂停原因。队列保持暂停。版本号加一，写 `queue.updated`。`Followup` 返回这个失败 |
| 成功       | 还在进行         | 只记下“停止的请求已送达”，不写事件，版本号不变。等那一轮结束                                                               |
| 成功       | 已经结束         | 立即做第 5 步                                                                                                              |

5. 发出选中的那条：先调用回调（`Trigger` 是 `priority`）。
   - 回调返回 `Hold`：清掉第 3 步记下的内容，不恢复队列，队列保持暂停。版本号加一，写 `queue.updated`。
   - 否则：清掉第 3 步记下的内容；如果暂停前队列在运行就恢复；把选中的那条开成一轮。
6. 切换期间任何一轮结束，都不按 7.2 处理：
   - 结束的是等待的那一轮，而且已经记下“停止的请求已送达”：做第 5 步。
   - 其他情况：不处理队列。等第 4 步的收尾来做。
7. 切换期间，其他带版本号的操作、`TakeQueued`、带 `Resumes` 的提交都被拒绝，返回切换中的错误。

普通会话模块在调用 `send_now` 之前检查对话是否已归档，已归档就拒绝。`UpdateQueue` 接口的返回值是收尾之后的队列：普通会话模块执行完 `Followup` 再读一次 `GetQueue`。`Followup` 返回失败时，接口返回这个失败，和现在相同。

为什么收尾放在 `agentrun` 里：现在这段“先在一个事务里登记，提交后送出停止请求，再开一个事务确认”的流程写在普通会话模块里。下沉后如果仍然让调用方自己开第二个事务，每个使用排队的调用方都要照着写一遍。`agentrun` 本来就会在“发出失败”这类时刻自己开事务并通知归属方，收尾用的是同一条路。

### 7.5 其他操作

| 操作                 | 规则                                                                                                                                                               |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pause`              | 暂停，不记原因。已经暂停则不产生变化                                                                                                                               |
| `resume`             | 清掉暂停和暂停原因，然后按 7.2“完成”那一行尝试发下一条（`Trigger` 是 `next`）                                                                                      |
| `remove`             | 记录改为 `removed`。如果它是队列里最后一条，而且队列是因错误暂停的，清掉暂停和暂停原因                                                                             |
| `replace`            | 只能替换 `kind` 为空的记录。记录的 ID、位置、创建时间、请求 ID 不变，重新绑定文件。先写 `submission.updated`，再写 `queue.updated`                                 |
| `reorder`            | 给出的 ID 必须和排队中的记录完全相同，否则按版本号不一致处理。按给出的顺序把位置改写为 0、1、2……。顺序没有变化则不产生变化                                         |
| `TakeQueued`         | 校验版本号，记录改为 `removed`，返回它的内容。“最后一条且因错误暂停就清掉暂停”的规则和 `remove` 相同。`agentrun` 不看记录的 `kind`，能不能交给别的会话由调用方判断 |
| `HoldQueue` 不带原因 | 无条件暂停。用于用户停止之后                                                                                                                                       |
| `HoldQueue` 带原因   | 只有队列里有记录且在运行时才暂停，并记下原因；否则不产生变化                                                                                                       |

普通会话模块在调用 `replace` 之前检查对话是否已归档、校验新内容；其他操作不检查归档，和现在相同。

版本号的规则：

- 队列每发生一次变化，版本号加一，并写一个 `queue.updated` 事件。唯一的例外是 7.4 第 4 步的“只记下已送达”，它不改版本号也不写事件。
- 带版本号的操作，版本号和当前不一致时拒绝。
- 排队条数只在版本号增加的同一个地方更新。

排队记录带的文件：接受和替换时绑定到会话上；记录被移除、被替换时不释放；会话删除时统一释放。现在也是只在删除对话时释放，生命周期不变。

### 7.6 启动恢复

顺序由普通会话模块编排，和现在相同：

1. 取 `ListRecoverable` 的结果，逐个调用 `Recover`。`Recover` 按 6.3 处理队列：清掉未完成的切换；有排队记录就以“daemon 已重启”为原因暂停。被重启打断的那些轮由 `Recover` 结束，它们不按 7.2 处理（不会把原因记成“上一轮没有完成”）。
2. 调用 `SettleDelegations`，补上重启前已经结束的子任务的卡片。
3. 第 2 步会触发叫醒。恢复期间放叫醒消息用 `Deferred` 入队，再调用带原因的 `HoldQueue`，原因是“daemon 已重启”。

## 8. 回调的规则

### 8.1 什么时候调用

`agentrun` 每次要把一条排队记录开成一轮之前调用，共四种情况，对应 `Trigger` 的四个取值。直接调用 `Send` 不触发回调。

只有一条路径：调用方刚调用 `Submit`、会话正好空闲时，`agentrun` 也通过回调取配置。不提供“提交时直接带配置”的方式。

### 8.2 三种结果

| 触发                    | 回调正常返回 | 回调返回 `Hold`                                            | 回调返回错误                                                                                  |
| ----------------------- | ------------ | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `submit`                | 开这一轮     | 记录留在队列里，`Submit` 正常返回，队列不暂停              | `Submit` 返回这个错误，调用方的事务回滚，记录不会留下                                         |
| `next`（一轮结束后）    | 开这一轮     | 记录留在队列里，队列不暂停。之后要靠 `resume` 操作再次尝试 | 这个事务失败。`agentrun` 现有的补救把刚结束的那一轮记为失败，随后按 7.2“失败”那一行暂停队列   |
| `next`（`resume` 操作） | 开这一轮     | 同上                                                       | `UpdateQueue` 返回这个错误，调用方的事务回滚                                                  |
| `priority`              | 开这一轮     | 清掉切换的信息，不恢复队列（7.4 第 5 步）                  | 没有进行中的一轮时：`UpdateQueue` 返回错误并回滚。一轮结束后或收尾时：同 `next`（一轮结束后） |
| `resume`                | 开这一轮     | 不允许。按参数不合法处理，`Submit` 返回 `ErrInvalid`       | `Submit` 返回这个错误，调用方的事务回滚                                                       |

回调的错误都是原样往上返回，`agentrun` 不把它吞掉、不把它改记成队列的暂停原因。这和现在的行为相同：现在开一轮失败时，命令直接失败；一轮结束时失败，走的也是 `agentrun` 的补救。

### 8.3 回调里能做什么

回调在 `agentrun` 的写事务里执行，而且有时是在归属方自己的命令执行到一半时被调用。所以：

1. **只读数据库，没有外部 IO。** 被引用对话的内容、子任务结果都是在这个事务里读。
2. **不写数据库。** 归属方的命令这时可能已经把自己那一行读进内存，回调里写的内容会在命令保存时被覆盖。要写的东西通过返回值表达：设置放进 `Settings`，事件放进 `Events`。
3. **不调用 `agentrun` 对这个会话的写入方法。**
4. **会话的状态用传进来的 `session`，不要再调用 `agentrun.Get` 读同一个会话。** 一轮结束时，会话的最新状态还在 `agentrun` 的内存里没有保存，`Get` 读到的是旧值。
5. **回调读到的是事务里已经写入的状态。** 归属方在调用 `Submit` 之前，要先把回调依赖的内容写入数据库，不能只改在内存里。例如创建子对话后给它提交第一条任务：子对话这一行必须先插入，回调才读得到它。
6. **和通知的先后。** 一轮结束时，`agentrun` 先处理队列并调用回调，再调用 `Observer.OnEvents`。所以回调执行时，归属方还没有处理这一轮的结束事件。回调的逻辑不能依赖“完成位置”这类由结束事件更新的字段。

### 8.4 普通会话模块的回调

内容来自现在的 `openTurn`：

| 返回的内容         | 规则                                                                                          |
| ------------------ | --------------------------------------------------------------------------------------------- |
| `Hold`             | 对话已归档，并且 `Trigger` 不是 `resume`。现在回答中断的提问不检查归档，保持不变              |
| `Settings`         | 记录里的 `model`、`reasoning_effort`、`service_tier`、`permission_mode`                       |
| `Events`           | 上面的设置和传进来的会话当前设置不同时，一个 `conversation.updated`，内容是新设置。相同则没有 |
| `Launch`           | `conversation.LaunchFor`：非子对话、非旁支时带上委派工具的 MCP 配置、令牌、工具说明           |
| `ReferencePrefix`  | 旁支的引用快照                                                                                |
| `PromptPrefix`     | 这条记录的 `references` 指向的对话内容                                                        |
| `Context`          | `kind` 是 `delegation` 时，`child_conversation_id` 对应的子任务结果                           |
| `ObserveWorkspace` | 固定为真                                                                                      |

## 9. 归属方怎么让自己的记录保持同步

沿用 `agentrun` 现有的约定，不新增机制：

- 归属方发起的命令：事件放在返回值里。
- `agentrun` 自己开事务的变化（provider 的回调、自动发出下一条、立即发送的收尾）：通过 `Observer.OnEvents` 通知，它是会话事务的最后一步。

普通会话模块写一个处理事件的函数，两种来源都交给它，然后由现有的提交流程保存对话这一行、推送给界面。现在散在排队代码里的更新收进这个函数：

| 更新什么           | 依据                                                                                                  | 现在的位置                              |
| ------------------ | ----------------------------------------------------------------------------------------------------- | --------------------------------------- |
| 预览               | `message.created`                                                                                     | `applySessionEvent`，已是如此           |
| 最近发送时间       | 开出一轮的那条用户消息（同一批事件里有这一轮的 `turn.started`）。追加进当前一轮的消息不算             | `finishOpenTurn`                        |
| 初始标题           | 第 1 轮的用户消息，并且标题和标题状态都为空。标题的事件由本模块追加在 `agentrun` 的事件之后，位置不变 | `finishOpenTurn`                        |
| 完成位置和未读     | `turn.completed` 且状态是完成                                                                         | `finishConversationTurn`，已是如此      |
| 是否生成标题       | `turn.completed` 且状态是完成，同一批事件里没有新开的一轮                                             | `finishConversationTurn`                |
| 排队条数           | `queue.updated` 里的条数，写到对话这一行的 `queue_count`（见总览 D3）                                 | 排队代码直接改                          |
| 列表摘要要重新推送 | 排队条数有变化，以及提问授权、后台任务、子任务卡片的事件                                              | 分散在各处                              |
| 放叫醒消息         | 子任务卡片的 `item.completed`                                                                         | `applySessionEvent` → `WakeFromPayload` |

在 `OnEvents` 里要追加自己的事件（初始标题）时，调用 `agentrun` 现有的 `Append`。`OnEvents` 里本来就允许调用加入事务的方法。

**排队条数为什么留在对话这一行**（见总览 D3）：对话列表的摘要带着排队条数，摘要在 5 个地方生成。条数留在对话行上，这些地方都不用改，读列表时也不用再去读 `agentrun`。它和预览、未读一样，是归属方根据事件算出来存在自己这里的一份，在同一个事务里更新，不会和 `agentrun_queue` 不一致。队列的其他状态（是否暂停、是否在切换中）不存在对话行上，要用时调用 `QueueStates`。没有采用的做法是对话行上完全不留，读列表时用 `QueueStates` 一次取回。

## 10. 错误码

队列相关的错误现在登记在普通会话模块的号段（`201`）。其中五个下沉后属于 `agentrun`，在 `agentrun` 的号段（`202`）重新登记（见总览 D5）：

| 含义                     | 旧码   | 旧的原因标识              | 新的原因标识                    |
| ------------------------ | ------ | ------------------------- | ------------------------------- |
| 队列已满                 | 201004 | `queue_full`              | `agent_queue_full`              |
| 版本号不一致             | 201005 | `queue_revision_mismatch` | `agent_queue_revision_mismatch` |
| 这条记录已不在队列里     | 201006 | `submission_not_queued`   | `agent_submission_not_queued`   |
| 正在切换到选中的记录     | 201010 | `queue_transition`        | `agent_queue_transition`        |
| 上一轮没有完成，队列暂停 | 201040 | `queue_paused`            | `agent_queue_paused`            |

- 新码从 202017 起分配（`agentrun` 现在用到 202016），具体取值在实施时定，随后运行 `make gen-codes`。
- 原因标识加 `agent_` 前缀，是 `202` 段现有 16 个错误的一致写法，也是上一次把轮次相关的错误挪到 `202` 时的做法（§9.3.24“错误码”）。
- “输入内容不合法”（201003，`invalid_submit_item`）不挪，留在普通会话模块，见 6.4。
- “daemon 已重启”（202014）本来就是 `agentrun` 的错误，不变。

规则上要处理的三件事：

1. **“登记后不改、不复用”。** 状态码的规则不允许改已登记的码。上一次挪码是作为用户确认的决定写进 §9.3.24 的，这次同样处理：在 §9.3.24 的“错误码”里登记这次决定和五个停用的旧码。
2. **旧码不再分配给别的意思。** 生成器没有保留号码的机制，旧码删除后会从 `docs/status-codes.md` 消失，只能靠 §9.3.24 记着。尤其是 201040，它比 `201` 段现在的最大号 201016 大，以后按“只增”分配时要跳过它。
3. **新旧定义不能并存。** 原因标识全仓库唯一，所以只能一次切换，和第 15 节的第 2 步一致。

受影响的地方：

- 状态码表 `packages/infra/src/daemon-transport/status-codes.interface.ts` 和 `docs/status-codes.md` 由 `make gen-codes` 生成。
- 前端按名字引用的地方，名字跟着原因标识变（例如 `queueFull` 变成 `agentQueueFull`）：`packages/features/agent-conversation/src/common/conversation-error.ts`、`src/agent-conversation/impl/conversation-command-manager.ts` 和它的测试。
- 样例：`daemon/internal/modules/agentconversation/internal/service/samples_test.go`，以及仓库根目录 `samples/agent-conversation/` 下带 201040 的三个 JSON 文件。
- 历史事件里的 `queue.updated` 仍然带着旧码 201040。它只在重放旧事件时出现，当前的队列状态来自新表，不受影响。
- `docs/ui-acceptance/conversation-v26/` 里的旧码是历史验收记录，不改。

没有采用的做法：原因标识保持不变、只换号码。那样前端不用改，但 `202` 段里会出现五个不带 `agent_` 前缀的原因标识。

## 11. 数据库改造

### 11.1 改造前

队列的数据在三个地方：

**`conversation` 表上的 9 列**（来自迁移 0004 和 0011）：

| 列                      | 类型                       | 含义                           |
| ----------------------- | -------------------------- | ------------------------------ |
| `queue_revision`        | INTEGER NOT NULL DEFAULT 0 | 版本号                         |
| `queue_paused`          | INTEGER NOT NULL DEFAULT 0 | 是否暂停                       |
| `queue_error_code`      | INTEGER                    | 暂停原因的错误码               |
| `queue_error_msg`       | TEXT                       | 暂停原因的说明                 |
| `queue_count`           | INTEGER NOT NULL DEFAULT 0 | 排队中的条数                   |
| `queue_priority_target` | TEXT                       | “立即发送”选中的记录           |
| `queue_priority_turn`   | TEXT                       | 等待结束的那一轮               |
| `queue_priority_ready`  | INTEGER NOT NULL DEFAULT 0 | 停止的请求已送达，等那一轮结束 |
| `queue_priority_resume` | INTEGER NOT NULL DEFAULT 0 | 发完后是否恢复队列             |

代码里的 `conversation.Record` 有 10 个队列字段：上面 9 列各一个，加上一个表示“有没有暂停原因”的 `HasQueueError`。

**`submission` 表**（来自迁移 0004 和 0010）：`id`、`conversation_id`、`position`、`item`、`status`、`message_id`、`reserved_for_conversation_id`、`created_at`、`client_request_id`、`request_fingerprint`。

**`file_ref` 表里归属类型为 `agentconversation` 的记录**：排队记录带的文件绑定在对话上。

### 11.2 改造后

```sql
-- 队列，每个会话最多一行
CREATE TABLE agentrun_queue (
  session_id      TEXT PRIMARY KEY REFERENCES session(id) ON DELETE CASCADE,
  revision        INTEGER NOT NULL DEFAULT 0,
  paused          INTEGER NOT NULL DEFAULT 0,
  error_code      INTEGER,
  error_msg       TEXT,
  queued_count    INTEGER NOT NULL DEFAULT 0,
  priority_target TEXT,
  priority_turn   TEXT,
  priority_ready  INTEGER NOT NULL DEFAULT 0,
  priority_resume INTEGER NOT NULL DEFAULT 0
);

-- 排队记录
CREATE TABLE agentrun_submission (
  id                  TEXT PRIMARY KEY,
  session_id          TEXT NOT NULL REFERENCES session(id) ON DELETE CASCADE,
  position            INTEGER NOT NULL,
  item                TEXT NOT NULL,
  status              TEXT NOT NULL CHECK (status IN ('queued','attached','removed')),
  message_id          TEXT,
  client_request_id   TEXT,
  request_fingerprint TEXT,
  created_at          INTEGER NOT NULL
);
CREATE INDEX agentrun_submission_queue ON agentrun_submission (session_id, position);
CREATE UNIQUE INDEX agentrun_submission_request ON agentrun_submission (session_id, client_request_id)
  WHERE client_request_id IS NOT NULL;
```

`error_code` 为空表示没有暂停原因，不再另设一个“有没有原因”的标记。没有带请求 ID 的记录，`client_request_id` 存空值（NULL），不存空字符串，否则唯一索引会把它们当成重复。

### 11.3 新旧对照

| 改造前                                      | 改造后                                                                                            |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `conversation.queue_revision`               | `agentrun_queue.revision`                                                                         |
| `conversation.queue_paused`                 | `agentrun_queue.paused`                                                                           |
| `conversation.queue_error_code`             | `agentrun_queue.error_code`                                                                       |
| `conversation.queue_error_msg`              | `agentrun_queue.error_msg`                                                                        |
| `conversation.queue_count`                  | `agentrun_queue.queued_count`。`conversation.queue_count` 保留，作为列表摘要用的一份（见总览 D3） |
| `conversation.queue_priority_target`        | `agentrun_queue.priority_target`                                                                  |
| `conversation.queue_priority_turn`          | `agentrun_queue.priority_turn`                                                                    |
| `conversation.queue_priority_ready`         | `agentrun_queue.priority_ready`                                                                   |
| `conversation.queue_priority_resume`        | `agentrun_queue.priority_resume`                                                                  |
| `submission.conversation_id`                | `agentrun_submission.session_id`                                                                  |
| `submission.reserved_for_conversation_id`   | 删掉，没有代码在用                                                                                |
| `submission` 的其余 8 列                    | `agentrun_submission` 的同名列，类型不变                                                          |
| `file_ref` 里 `agentconversation` + 对话 ID | `file_ref` 里 `session` + 会话 ID，和已发出消息的文件相同                                         |

不变的表：`session`、`turn`、`message`、`event`、`interaction`、`message_file` 的结构都不动。`message.submission_id` 仍然记着这条消息来自哪条排队记录。`conversation_creation_receipt`（创建对话的去重）留在普通会话模块。

### 11.4 行的生命周期

1. **用到时才建行。** 会话第一次提交或被暂停时才写入 `agentrun_queue`。没有这一行等于“空队列、在运行、版本号 0”，读取时按这个默认值处理。
2. **建了就不删，直到会话删除。** 队列清空后如果删掉这一行，版本号会回到 0，界面手里的旧版本号可能被误判为匹配。
3. **排队记录不删。** 发出后是 `attached`，被删除是 `removed`，记录都保留，和现在相同。它们随会话一起删除。
4. **会话删除时一起删。** 两张表都靠外键级联。

### 11.5 查询的变化

`agentconversation` 的 `queries.sql`：

| 查询                                                                                                                                      | 处理                                     |
| ----------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `QueuedSubmissions`、`InsertSubmission`、`SubmissionForRequest`、`GetSubmission`、`SaveSubmission`、`SetQueuedPosition`、`SaveQueuedItem` | 删掉                                     |
| `ConversationsWithQueue`                                                                                                                  | 删掉                                     |
| `SaveConversation`                                                                                                                        | 去掉 8 个队列列，保留 `queue_count`      |
| 所有 `SELECT * FROM conversation`                                                                                                         | 语句不变，sqlc 重新生成后结果里少了 8 列 |

`agentrun` 的 `queries.sql` 新增：

| 查询                    | 用途                                                     |
| ----------------------- | -------------------------------------------------------- |
| 上面 7 个排队记录的查询 | 键从对话 ID 换成会话 ID，其余不变。排序是 `position, id` |
| `GetQueue`              | 按会话 ID 读队列                                         |
| `GetQueues`             | 按一批会话 ID 读队列，给 `QueueStates` 用                |
| `UpsertQueue`           | 写队列，没有行就插入                                     |
| `QueuesWithSubmissions` | 排队条数大于 0 的会话，给 `ListRecoverable` 用           |

### 11.6 迁移

不需要向后兼容，不搬旧的排队记录。一个迁移文件，迁移执行器对每个文件用一个事务，所以它整体成功或整体失败：

```sql
CREATE TABLE agentrun_queue ( ... );          -- 见 11.2

-- 版本号接着原来的走，不回到 0
INSERT INTO agentrun_queue (session_id, revision)
SELECT s.id, c.queue_revision
FROM conversation c
JOIN session s ON s.owner_kind = 'agentconversation' AND s.owner_id = c.id
WHERE c.queue_revision > 0;

DROP TABLE submission;                         -- 索引随表删除
CREATE TABLE agentrun_submission ( ... );      -- 见 11.2
CREATE INDEX agentrun_submission_queue ...;
CREATE UNIQUE INDEX agentrun_submission_request ...;

UPDATE conversation SET queue_count = 0;
ALTER TABLE conversation DROP COLUMN queue_revision;
ALTER TABLE conversation DROP COLUMN queue_paused;
ALTER TABLE conversation DROP COLUMN queue_error_code;
ALTER TABLE conversation DROP COLUMN queue_error_msg;
ALTER TABLE conversation DROP COLUMN queue_priority_target;
ALTER TABLE conversation DROP COLUMN queue_priority_turn;
ALTER TABLE conversation DROP COLUMN queue_priority_ready;
ALTER TABLE conversation DROP COLUMN queue_priority_resume;

DELETE FROM file_ref WHERE owner_kind = 'agentconversation';
```

- 这 8 列上没有索引，可以直接删列。迁移 0023 已经用过 `DROP COLUMN`，迁移 0004 用过同一条 `DELETE FROM file_ref`。
- 版本号要接着原来的走：历史事件里的 `queue.updated` 带着旧的版本号，界面按版本号判断新旧，回到 0 会让新的队列状态看起来比旧的还旧。
- 删掉 `file_ref` 的记录后，文件存储不会主动清理文件内容（`Release` 只删引用），内容会留在磁盘上。这和现在删除对话后的情况相同，等文件存储的清理任务（§9.3.23，还没有做）统一处理。

升级后丢失的内容：

- 还在排队、没有发出的记录。
- 队列的暂停状态和暂停原因。记录没有了，队列回到“空、在运行”。
- 历史上已发出记录的去重信息。升级前发出的请求如果在升级后用同一个请求 ID 重试，会被当成新请求。
- 排队中记录带的、还没有随消息发出的文件的绑定。

不受影响的内容：已发出的消息、全部历史、事件流。已发出消息的文件另有一份绑定在会话上。

## 12. 委派和叫醒：只改用到排队的地方

委派留在普通会话模块（`biz/delegation`）。它用到排队的地方有三处，都改成调用 `agentrun`：

1. **放叫醒消息。** `WakeFromPayload` 现在调用本模块的排队，改成调用 `agentrun` 的 `Submit`，内容的 `kind` 是 `delegation`。启动恢复期间按 7.6 第 3 步处理。触发方式不变，仍在处理事件的函数里。
2. **叫醒时给模型看的内容。** 现在由排队代码在发出时调用 `WakeContext`，改成在回调的逻辑里调用。
3. **子对话的第一条任务。** 创建子对话（`createChildInTx`）时，第一条任务是通过排队提交给子对话的。改成对子对话的会话调用 `agentrun` 的 `Submit`。调用之前子对话这一行要先写入数据库（8.3 第 5 条）。

另有三处只是读队列的状态，改成读 `agentrun`：

| 位置                                                 | 读什么               | 改成          |
| ---------------------------------------------------- | -------------------- | ------------- |
| `conversation/manager.go` 的 `ApplyStoredPermission` | 是否在切换中         | `QueueStates` |
| `branch/branch.go` 的压缩前检查                      | 是否在切换中         | `QueueStates` |
| `conversation/title.go`                              | 队列是否为空或已暂停 | `QueueStates` |

三条跳过规则不变，都由普通会话模块判断：主会话自己取消的子任务不叫醒；队列已满不叫醒（读对话行上的排队条数）；主对话已归档不叫醒。

旁支接手一条排队记录（`moveQueuedToSide`）：对原会话 `TakeQueued`，普通会话模块检查取到的记录是用户输入（叫醒消息不能移走，是的话返回错误，事务回滚），再对旁支的会话 `Submit`。

其余不动：`child_conversation_id` 字段、工具接口、MCP 配置、创建和读取子任务。删除子对话的流程里去掉“释放文件”这一步，其余不动。

## 13. 几个流程的走法

**忙的时候提交，上一轮完成后自动发出**

```mermaid
sequenceDiagram
  participant UI as 界面
  participant AC as agentconversation
  participant AR as agentrun
  participant P as provider

  UI->>AC: Submit（对话 ID）
  AC->>AC: 检查归档、校验内容
  AC->>AR: Submit（会话 ID）
  AR->>AR: 写入排队记录；有进行中的一轮，留在队列
  AR-->>AC: 事件（submission.updated、queue.updated）
  AC->>AC: 处理事件，保存对话行，提交，推送
  AC-->>UI: 返回

  P->>AR: 进行中的一轮完成
  AR->>AR: 记下这一轮完成；取队列里最靠前的记录
  AR-->>AC: 回调 PrepareTurn（Trigger = next）
  AC-->>AR: 设置、事件、启动配置、附加内容
  AR->>AR: 开一轮；记录改为 attached
  AR-->>AC: 通知 OnEvents（上一轮完成、队列变化、新一轮开始）
  AC->>AC: 处理事件，保存对话行，登记推送
  AR->>AR: 提交
  AC-->>UI: 推送
  AR->>P: 启动新的一轮
```

**空闲时提交**

1. 界面调用普通会话模块的 `Submit`。
2. 普通会话模块读出对话，检查没有归档，校验内容，调用 `agentrun.Submit`。
3. `agentrun` 写入排队记录，判断可以立即发出，调用回调。
4. 普通会话模块的回调返回设置、事件、启动配置和附加内容。
5. `agentrun` 开一轮，把排队记录改为 `attached`，返回事件和“启动 provider”的 `Followup`。
6. 普通会话模块用处理事件的函数更新对话这一行，提交事务，推送，执行 `Followup`。

**立即发送，当前有进行中的一轮**

```mermaid
sequenceDiagram
  participant UI as 界面
  participant AC as agentconversation
  participant AR as agentrun
  participant P as provider

  UI->>AC: UpdateQueue（send_now）
  AC->>AC: 检查归档
  AC->>AR: UpdateQueue（send_now）
  AR->>AR: 校验；记下选中的记录和等待的那一轮；暂停队列
  AR-->>AC: 事件（queue.updated）+ Followup
  AC->>AC: 处理事件，提交，推送
  AC->>AR: 执行 Followup
  AR->>P: 请求停止当前一轮
  P-->>AR: 已收到
  AR->>AR: 自己开事务：记下“已送达”
  AC->>AR: GetQueue
  AC-->>UI: 返回队列

  P->>AR: 那一轮结束（被停止）
  AR-->>AC: 回调 PrepareTurn（Trigger = priority）
  AC-->>AR: 设置、事件、启动配置、附加内容
  AR->>AR: 清掉切换的信息；恢复队列；开一轮
  AR-->>AC: 通知 OnEvents
  AC-->>UI: 推送
  AR->>P: 启动选中的那一轮
```

**用户停止**

1. 界面调用 `InterruptTurn`。
2. 普通会话模块读 `QueueStates`，在切换中就拒绝；否则调用 `agentrun.Interrupt`（连带停止子任务），再调用不带原因的 `HoldQueue`。
3. 那一轮结束时队列已经是暂停状态，不再处理。

**子任务结束后叫醒主会话**

1. 子会话第一轮结束，`agentrun` 把主会话里的子任务卡片改成结束状态，通知主会话的归属方。
2. 普通会话模块在处理事件的函数里看到子任务卡片结束，按三条跳过规则判断后调用 `agentrun.Submit`，内容的 `kind` 是 `delegation`。
3. 主会话空闲则立即发出，回调里读取子任务结果作为只给模型看的内容；主会话忙则排队。

## 14. 要改的规则和文档

这一节列出本方案和现有规则、现有文档不一致的地方。它们都要在实施的同一次提交里改掉。涉及规则本身的三处例外已确认（见总览 D7）。

**已确认的三处例外：**

| 现有规则                                                                                    | 本方案的做法                                                                  | 理由                                                                                                                                                                   |
| ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| §9.3.2：`infra` 不负责产品的业务规则；判断模块归属时“业务规则归 `modules`”排在 `infra` 之前 | 排队的规则（上限 100、失败后暂停、重启后暂停、立即发送）放在 `infra/agentrun` | 排队是会话运行的一部分，规则对所有使用它的调用方相同，不认识任何业务概念（不知道对话、任务、智能体）。上限这些数字是这个机制自己的常量。已确认“规则下沉后各种会话相同” |
| §9.3.6、§9.3.24：`infra` 不提供按种类登记的回调，唯一的例外是 `Observer`                    | 新增第二个按归属类型登记的回调 `TurnPreparer`                                 | 和 `Observer` 的理由相同：会话落库、跨越重启，一轮结束后自动发下一条时没有正在等待的发起者，只能按归属类型找到归属方。已确认“走回调，业务层提供实现”                   |
| §9.3.24：使用方自己调用的方法不回调使用方                                                   | 归属方调用 `Submit` 时，`agentrun` 会回调归属方的 `PrepareTurn`               | 那条规则的原因是嵌套回调会改同一行、被外层保存覆盖。`PrepareTurn` 不写数据库，只通过返回值表达（8.3），不存在这个问题。`Observer.OnEvents` 仍然遵守原规则              |

**要同步修订的文档：**

| 文档                                                                      | 位置                                    | 改什么                                                                                                                                                                                                     |
| ------------------------------------------------------------------------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/architecture.md`                                                    | §9.3.2                                  | 上表第一行的说明                                                                                                                                                                                           |
|                                                                           | §9.3.6、§9.3.24“和 9.3.4、9.3.6 的关系” | 上表第二、三行；回调的规则（本文第 8 节）                                                                                                                                                                  |
|                                                                           | §9.3.24                                 | 现在写着由业务模块负责的内容，改为由 `agentrun` 负责：提交队列的归属、队列列的归属、“在 `OnEvents` 里发下一条”、`queue.updated` 和 `submission.updated` 由谁写、排队文件登记在谁名下、启动恢复里队列的处理 |
|                                                                           | §9.3.24“错误码”                         | 登记这次挪码的决定和五个停用的旧码；原来“201040 留在 biz”那一句                                                                                                                                            |
|                                                                           | §9.3.20                                 | `submission` 表的说明                                                                                                                                                                                      |
|                                                                           | §9.8                                    | `queue.updated`、`submission.updated` 两个事件和相关的词的归属模块                                                                                                                                         |
|                                                                           | §3.2、§4.3                              | 状态码的例子；“`Submit` 带请求 ID”现在是 `agentrun` 的能力（见下）                                                                                                                                         |
| `docs/daemon-microservices/06-module-agentconversation.md`                | 队列相关的小节                          | 改为指向 `agentrun`                                                                                                                                                                                        |
| `daemon/internal/infra/agentrun/agentrun.md`                              |                                         | 补充排队用到的词                                                                                                                                                                                           |
| `daemon/internal/modules/agentconversation/contract/agentconversation.md` |                                         | 队列的词改为指向 `agentrun.md`                                                                                                                                                                             |
| `agentrun.go` 的包注释                                                    |                                         | 写清排队的输入输出、错误、并发和副作用；之后运行 `make gen-index`                                                                                                                                          |
| `devtools/internal/archcheck/rules_sql.go`                                | 表的归属                                | 见 5.1                                                                                                                                                                                                     |

**请求 ID（去重）：** 规则是“命令默认不做幂等，只为有明确需求的那个命令单独设计”（§4.3）。`Submit` 带请求 ID 的需求来自 `docs/local-conversation-migration.md`（创建对话和提交两处）。下沉后它成了 `agentrun` 排队的一个可选参数，但需求仍然是普通会话的：其他调用方要有自己的明确需求才传，没有需求就不传。这一点写进 `agentrun.md`。

## 15. 实施步骤

1. **原地整理。** 在普通会话模块里把排队代码整理成下沉后的形状：对话特有的处理收进“回调的逻辑”和“处理事件的函数”，其余是通用的排队。不动数据，不动 `agentrun`，现有测试全过。
2. **一次搬过去。** 同一次提交里完成：迁移、`agentrun` 的排队方法和回调、普通会话模块的切换、委派的三处改动、文字拼装的替换、错误码的重新登记、第 14 节的规则和文档。数据迁移和读写位置的切换不能分开，因为代码只能从一个位置读队列；错误码的新旧定义也不能并存。

## 16. 验证

验收标准是行为不变。

**基准测试，断言不改：**

- `daemon/cmd/daemon/conversation_*_test.go`（约 1850 行）。它们从接口进、从事件和数据库出，覆盖排队的主要行为，是这次的基准。除了错误码的常量名，一行都不应该改。
- `make check`（包含架构检查、模块索引、状态码表的检查）。

**要重写的测试：**

- 普通会话模块 `biz/queue` 现有的单测用的是内存里的假实现。排队的逻辑搬走后，这些用例在 `agentrunimpl/` 里按真实的存储重写，用例的清单和断言的内容照搬。
- 普通会话模块留下的部分（回调的逻辑、处理事件的函数、各命令入口的检查）补上自己的单测。

**新增测试（在 `agentrunimpl/`）：**

- 迁移：升级后两张新表存在，`conversation` 表没有那 8 列，版本号接着原来的走，已有的对话和历史可读。
- 没有登记回调的归属类型：写入方法被拒绝，读取方法返回空；它的会话在停止、失败、重启后都不产生队列行和队列事件。
- 回调的每种结果：8.2 表里的每一格。
- 立即发送的收尾：7.4 第 4 步表里的三行。其中“停止的请求送达失败”用假的 provider 模拟，脚本化的 provider 做不到。
- 事件的顺序：7.3 列出的顺序。

**用隔离实例走一遍：** 按 §9.7 用 `bin/batonctl up` 起一个隔离实例，用脚本化的 provider 跑：

- 忙的时候提交，排队，上一轮完成后自动发出
- 一轮失败后队列暂停，恢复后继续
- 立即发送
- 重启后队列暂停
- 旁支接手一条排队记录
- 子任务结束后叫醒主会话，以及启动恢复期间的叫醒
- 对话归档后不发出，取消归档并恢复后发出
- 回答一个已断开的提问后重开一轮
- 发一条改了模型的消息，确认 `conversation.updated` 在用户消息之前

## 17. 实施时要确认的事

这些不影响方案的方向，但在写代码时要逐条核对。

1. **名字。** 新增的名字（`TurnPreparer`、`Prepare`、`TurnTrigger`、`TurnRequest`、`TurnPreparation`、`HoldQueue`、`TakeQueued`、`QueueStates`、`SubmissionForRequest`、`Deferred`、`ResumeText`）按词汇表核对后定。
2. **现有校验的完整清单。** 6.4 列的是已知的校验。第 1 步原地整理时，把普通会话模块现有的校验逐条列出来，确认每一条都留在了调用 `Submit` 之前。
3. **切换期间那一轮自然完成，同时对话已归档。** 这时回调返回 `Hold`，没有新的一轮，而那一轮的状态是“完成”。按第 9 节的规则会去生成标题，现在的代码在这个分支里不生成。确认处理事件的函数怎么识别这种情况。
4. **提交后动作的先后。** 7.3 第 6 步要求“归属方的推送先于启动 provider”。确认事务的提交后动作是按登记顺序执行的。
5. **在通知里再调用 `Submit`。** 放叫醒消息时，普通会话模块是在 `OnEvents` 里对同一个主会话调用 `Submit`。现在的代码已经是这种嵌套（在通知里对同一个会话调用 `Send`），`agentrun` 在这些方法里会重新读会话行。确认 `Submit` 同样如此，并且它触发的回调读到的是最新状态。
6. **在写事务里读被引用对话的内容。** 现在的实现也是这样，行为不变，但数据量大时要留意。
7. **`file_ref` 里 `agentconversation` 的记录没有别的用途。** 迁移会把它们全部删掉。
8. **新的错误码取值。**
9. **`agentrun.go` 的长度。** 加完后约 1400 行。如果要拆文件，需要先修改 `GO-DIR-01` 这条检查和相关文档，这是改规则，要另外确认。

## 18. 和方案二的关系

方案一做完后，方案二可以在这些基础上加，不需要再搬动公共能力：

- 智能体会话接入排队：智能体模块登记回调，改为调用 `Submit`。要先确认“准备记忆”这一步符合“回调只读数据库”的约束。
- IM 去掉 `im_pending_message`，改用智能体会话的排队。排队上限现在两边不同（100 和 20），到时要定。
- 委派做成两种会话共用的能力：方向是独立的业务模块，创建子会话整件事交给目标所属的业务模块。细节在方案二里定。
- 任务面板那份“带着答案重开一轮”的文字是否和另外两份统一，到任务面板改用智能体会话时一起定。
