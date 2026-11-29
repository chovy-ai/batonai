# 会话公共能力下沉 · web 子方案：`@batonai/session-base`

> 日期：2026-11-29
> 状态：方案已逐项讨论确认；已按三份 review（架构规范、逻辑、歧义）修订；修订时新增的 7 项决定（D1–D7）已于 2026-11-29 确认，汇总在[总览 §5](session-sink-plan.md)
> 范围：新包 `packages/session-base`，`packages/features/agent-conversation`、`packages/features/task-board` 的改造，`packages/data-service` 的类型整理，分层检查、脚手架和规则文档
> 总览：[session-sink-plan.md](session-sink-plan.md)
> 参考：`docs/architecture.md` §7.1、§7.6–7.8、§7.10、§7.12

文中的 TypeScript 都是草案，用来说明形状，没有编译过。名字在实施时核对。

本文用到的几个词：

| 词       | 意思                                                                                 |
| -------- | ------------------------------------------------------------------------------------ |
| 会话     | 界面上一段可以查看和操作的对话记录：一个普通对话、一个任务的执行记录、一个智能体会话 |
| 调用方   | 使用 `session-base` 的 feature：普通会话、任务面板，以及方案二的智能体               |
| 数据来源 | 调用方交给 `session-base` 的一个对象，`session-base` 通过它读写这个会话的数据        |
| 处理函数 | 调用方交给 `session-base` 的一组函数：会话里发生了某件事，但要由调用方处理           |
| 插槽     | 调用方放进会话视图里的组件                                                           |
| 实例     | `session-base` 为一个 `key` 建立的一组状态和订阅                                     |
| 输入框   | 写消息的地方：文字、附件、引用、模型和权限的选择、草稿                               |

---

## 1. 结论

- 新建 `@batonai/session-base`，位于 `packages/session-base`，是 `features` 之下独立的一层。
- 它承载“一个打开着的会话”的状态、同步、操作和视图，结构和 feature 相同，支持多实例，内部逻辑和能力闭环。
- 它不认识业务 ID，不调用业务数据服务。它定义一个数据来源接口，由调用方实现；调用方实现了哪些部分，就有哪些能力。
- 普通会话 feature 和任务面板 feature 改用它。任务面板删掉自己抄的那一份逻辑。
- 输入框在方案一里留在普通会话 feature，方案二做智能体聊天界面时再拆（见总览 D2）。
- 任务面板执行记录的三处协议向普通会话对齐（见总览 D1）。除此之外 daemon 的接口不变。界面和行为不变。

## 2. 架构图

**分层。** 箭头表示“可以引用”。

```mermaid
flowchart TB
  APP["apps/desktop<br/>路由、页面骨架、服务注册"]

  subgraph F["features"]
    FC["feature-agent-conversation<br/>对话列表、新对话、输入框、旁支和分叉、工作区"]
    FT["feature-task-board<br/>项目、任务、看板"]
    FA["feature-agent<br/>（方案二接入）"]
  end

  SB["session-base（新增的一层）<br/>一个会话的状态、同步、操作、视图"]

  subgraph L["下面三层"]
    UI["ui<br/>纯展示组件"]
    DS["data-service<br/>调用 daemon，会话的共用类型"]
    INF["infra"]
  end

  APP --> FC
  APP --> FT
  APP --> FA
  APP --> SB
  FC --> SB
  FT --> SB
  FA -.-> SB
  FC --> DS
  FT --> DS
  SB --> UI
  SB --> DS
  SB --> INF
```

**一个普通对话打开时的关系。** `session-base` 不知道对话 ID，所有和业务有关的东西都由调用方在打开时交给它。

```mermaid
flowchart LR
  subgraph FC["feature-agent-conversation"]
    CM["对话的 manager"]
    SRC["数据来源<br/>带着对话 ID 转调数据服务"]
    HD["处理函数<br/>设置变了、打开文件、标记已读……"]
    SL["插槽组件<br/>分叉、开旁支、子任务卡片……"]
    PG["对话页面"]
  end

  subgraph SB["session-base"]
    SVC["ISessionBaseService"]
    INST["实例（key = conversation:对话 ID）<br/>模型、订阅、命令"]
    VW["会话视图<br/>记录区、提问授权、队列"]
  end

  DS["IAgentConversationDataService"]
  DM["daemon"]

  CM -- "open(key, 数据来源, 处理函数)" --> SVC
  SVC --> INST
  INST -- "读写" --> SRC
  SRC --> DS
  DS --> DM
  INST -- "快照和事件应用之后" --> HD
  PG -- "放入，传 key 和插槽" --> VW
  VW -- "读模型、调命令" --> SVC
  VW -- "渲染" --> SL
```

## 3. 现状

| 位置                          | 内容                                                                                                                     |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `packages/ui`                 | 纯展示组件：消息、工具详情、文件变更、排队列表、子任务卡片、输入框的各个部件。已经是共用的，任务面板也在用               |
| `features/agent-conversation` | 会话的逻辑（轮次、消息、条目、提问的模型，把事件应用到模型上，同步，发送和排队的命令），以及把逻辑和展示组件接起来的视图 |
| `features/task-board`         | 自己抄了一份会话的逻辑，引用普通会话 feature 导出的接口再实现一遍                                                        |
| `features/agent`              | 没有聊天界面，方案二才做                                                                                                 |

任务面板抄的那一份（都在 `task-board/src/task-board/impl/`）：

| 任务面板                    | 行数 | 对应普通会话（`agent-conversation/src/agent-conversation/impl/`） | 行数 |
| --------------------------- | ---- | ----------------------------------------------------------------- | ---- |
| `task-turn-model.ts`        | 72   | `turn-model.ts`                                                   | 68   |
| `task-item-model.ts`        | 32   | `item-model.ts`                                                   | 32   |
| `task-message-model.ts`     | 9    | `message-model.ts`                                                | 9    |
| `task-interaction-model.ts` | 13   | `interaction-model.ts`                                            | 12   |
| `apply-task-event.ts`       | 210  | `apply-event.ts`                                                  | 257  |
| `issue-task-run-manager.ts` | 337  | `conversation-manager.ts` 里同步的部分                            | 440  |
| `issue-task-run-model.ts`   | 60   | `conversation-model.ts` 里会话的部分                              |      |

前五个是照抄。后两个是同一件事的另一种写法，两边的同步做法不一样：

|              | 普通会话                                       | 任务面板                                                        |
| ------------ | ---------------------------------------------- | --------------------------------------------------------------- |
| 第一次加载   | 一次读回快照：最近 10 轮、最后的事件序号、队列 | 读最近 20 轮（不带事件序号），再从序号 0 开始把全部事件重放一遍 |
| 推送         | 带着起止序号，可以发现漏掉的事件               | 不带序号，只应用序号更大的事件，漏了发现不了                    |
| 补漏         | 发现序号不连续就去读缺的那一段                 | 任务状态变化时再读一遍事件                                      |
| 翻页的字段名 | `hasOlderTurns`                                | `hasOlder`                                                      |

这个差别来自 daemon 的两套协议，处理办法见 6.6。

纯展示的部分已经按规则放进了 `packages/ui`。没有共用的是逻辑和接线，这就是 `session-base` 要承担的。

## 4. 改造后各包的职责

判断一段代码放哪边的办法：所有调用方都能用的放 `session-base`，只有一个调用方有的留在那个调用方。

**`packages/ui`**（不变）

| 负责                                         | 不负责                        |
| -------------------------------------------- | ----------------------------- |
| 纯展示组件，只通过 props、插槽和回调接收数据 | 任何服务、MobX 模型、业务逻辑 |

**`packages/data-service`**

| 负责                                                                                           | 不负责 |
| ---------------------------------------------------------------------------------------------- | ------ |
| 各业务的数据服务：调用 daemon 的接口，校验返回的数据，把键名改成驼峰                           | 状态   |
| 会话的共用类型（轮次、消息、条目、提问授权、事件、排队记录、队列）。本方案把它们挪到 `common/` |        |

**`packages/session-base`**（新增）

| 负责                                                                                 | 不负责                                                                           |
| ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| 一个会话的状态：轮次、消息、条目、提问授权、待发送和发送失败的消息、队列             | 会话的列表、新建、删除、改名、归档                                               |
| 同步：加载快照和翻页，订阅事件并应用到状态上，发现漏掉的事件后补上，断线后追平       | 调用哪个 daemon 接口。它只调用数据来源                                           |
| 操作：发送一条准备好的消息、追加、重发、停止、回答、操作队列，以及进行中和失败的状态 | 业务 ID。它只认识调用方给的 `key`                                                |
| 视图：记录区、提问授权、队列，用 `packages/ui` 的组件接上面的状态                    | 输入框（方案一里）。它拿到的是一条已经准备好的消息                               |
| 消息里的图片和附件的读取                                                             | 只有某一个调用方才有的内容：旁支、分叉、压缩、引用其他对话、工作区面板、任务状态 |
|                                                                                      | 错误的文案。错误怎么说给用户，由数据来源决定                                     |
|                                                                                      | 页面的外框和布局                                                                 |

**`features/agent-conversation`**（普通会话）

| 负责                                                     | 不负责                       |
| -------------------------------------------------------- | ---------------------------- |
| 对话列表、分组、置顶、归档、未读                         | 轮次、消息、条目、提问的模型 |
| 新对话的草稿、项目选择、选 provider 和模型               | 把事件应用到模型上、同步     |
| 输入框：文字、附件、引用、每条消息的设置、草稿的保存     | 记录区、提问授权、队列的视图 |
| 旁支、分叉、压缩、导入原生历史                           |                              |
| 工作区和资源面板、用量                                   |                              |
| 实现数据来源、处理函数、插槽；决定保留多少个打开过的对话 |                              |
| 对话页面的外框，把 `session-base` 的视图放进去           |                              |

**`features/task-board`**（任务面板）

| 负责                                                               | 不负责                       |
| ------------------------------------------------------------------ | ---------------------------- |
| 项目、任务、看板、任务详情                                         | 轮次、消息、条目、提问的模型 |
| 实现数据来源；任务这一行（状态等）                                 | 把事件应用到模型上、同步     |
| 任务详情里的执行记录视图。这次不动，只是它读的模型换成了共用的那套 |                              |

## 5. 目录结构

标记：`新增`、`改`、`删`、`搬走`、`缩小`。没有标记的不动。

### 5.1 `packages/session-base`（全部新增）

```
packages/session-base/
├── package.json                      名字 @batonai/session-base；入口只有 "."、"./register"、"./views"
├── tsconfig.json
├── vitest.config.ts
└── src/
    ├── index.ts                      只转出对外服务的契约：ISessionBaseService、模型接口、ISessionSource 和相关类型
    ├── register.ts                   把服务注册进容器
    ├── session-base/
    │   ├── session-base.interface.ts 对外服务和全部对外类型
    │   └── impl/
    │       ├── session-base-service.ts    对外服务；按 key 管理实例
    │       ├── session-manager.ts         一个实例：加载、订阅、补漏、追平
    │       ├── session-command-manager.ts 一个实例的命令：发送、追加、重发、停止、回答、操作队列
    │       ├── session-file-manager.ts    消息里的图片和附件的读取
    │       ├── session-model.ts           一个会话的状态
    │       ├── turn-model.ts
    │       ├── item-model.ts
    │       ├── message-model.ts
    │       ├── interaction-model.ts
    │       ├── pending-message-model.ts
    │       ├── apply-event.ts             把事件应用到状态上
    │       └── *.test.ts                  随代码搬来的测试
    ├── common/
    │   └── project-turn-rows.ts      把一轮的内容排成行（纯函数，视图和模型都用）
    ├── views/
    │   ├── index.ts                  转出三组视图，以及插槽组件要用到的类型
    │   ├── transcript/               记录区
    │   ├── interaction/              提问授权
    │   ├── queue/                    队列
    │   └── i18n.ts                   搬来的视图用到的文案
    └── test-support/
```

### 5.2 `packages/features/agent-conversation`

```
packages/features/agent-conversation/src/
├── agent-conversation/
│   ├── agent-conversation.interface.ts    改    见 6.5
│   └── impl/
│       ├── agent-conversation-service.ts  改    单个会话的部分改为调用 session-base
│       ├── conversation-session-source.ts 新增  数据来源和处理函数的实现
│       ├── conversation-manager.ts        缩小  只留对话自己的部分（摘要、设置、叫醒消息对应的子对话）；同步的部分搬走
│       ├── conversation-command-manager.ts 缩小 只留对话自己的命令和发送前的准备（见 6.5）
│       ├── conversation-model.ts          缩小  只留 summary、settings、delegationSources
│       ├── retention-manager.ts           改    淘汰时调用 session-base 的 destroy
│       ├── turn-model.ts、item-model.ts、message-model.ts、interaction-model.ts、
│       │   pending-message-model.ts、apply-event.ts、project-turn-rows.ts（5 行的转出）   搬走
│       ├── conversation-attachment-manager.ts、conversation-image-manager.ts   搬走（见 11 第 3 条）
│       └── 其余（列表、新对话、导入、侧栏布局、工作区、资源、provider 目录、三个启动 job）  不动
├── composer/                              不动  输入框留在这里（见总览 D2）
├── common/
│   ├── project-turn-rows.ts               搬走
│   ├── conversation-error.ts              改    留下；通过数据来源的 describeError 提供给 session-base
│   └── compose-submission.ts、pasted-attachment.ts、settings.ts   不动  属于输入框和设置
└── views/
    ├── transcript/、interaction/           搬走
    ├── composer/conversation-queue.tsx、conversation-queue-item.tsx   搬走  到 session-base 的 views/queue/
    ├── composer/ 其余                      不动
    ├── slots/                             新增  放进会话视图的插槽组件（见 7）
    ├── detail/、side/                      改    放入 session-base 的视图，传入 key 和插槽
    ├── i18n.ts                            改    搬走的视图用到的文案挪到 session-base，其余留下（现在 890 行）
    ├── conversation-capabilities-context.ts   见 11 第 4 条
    └── list/、project-picker/              不动
```

### 5.3 `packages/features/task-board`

```
packages/features/task-board/src/task-board/
├── task-board.interface.ts               改    模型接口改从 @batonai/session-base 引用；方法不变（见 6.6）
└── impl/
    ├── task-session-source.ts            新增  用 ITaskBoardDataService 实现数据来源
    ├── task-board-service.ts             改    打开任务的执行记录改为调用 session-base
    ├── issue-task-run-manager.ts         缩小  同步的部分删掉，只留任务这一行和句柄的管理
    ├── issue-task-run-model.ts           改    会话的字段改为读 session-base 的模型
    └── task-turn-model.ts、task-item-model.ts、task-message-model.ts、
        task-interaction-model.ts、apply-task-event.ts     删
```

### 5.4 `packages/data-service`

```
packages/data-service/src/
├── common/
│   └── session-types.ts                  新增  会话的共用类型，从 agent-conversation-data 的接口文件里挪出来
├── agent-conversation-data/agent-conversation-data.interface.ts   改  共用类型改为从 common 引用并转出
└── task-board-data/
    ├── task-board-data.interface.ts      改  共用类型改为从 common 引用；三处类型按对齐后的协议（6.6）
    └── impl/                             改  映射跟着协议变
```

### 5.5 应用、规则和脚本

```
apps/desktop/package.json                 改    加上 @batonai/session-base 的依赖
apps/desktop/src/renderer/services.ts     改    注册 session-base 的服务，加进服务清单
apps/desktop/src/renderer/…/empty-draft-tab.ts   不动  它用的是输入框，输入框没有搬
packages/ui/src/styles.css                改    Tailwind 的扫描范围加上 session-base
biome.json                                改    现在有 19 处按 packages/features 写的路径规则，对 session-base 同样生效
scripts/arch/*、scripts/new-*.mjs          改    见 9
AGENTS.md、docs/architecture.md            改    见 9
docs/ui-acceptance/**/fixtures.ts         改    按相对路径引用了要搬走的文件，路径跟着改
proto/batonai/daemon/v1/issue.proto       改    见 6.6（见总览 D1）
```

## 6. 接口改造

### 6.1 数据来源：由调用方实现

daemon 的接口留在各业务模块，所以各调用方读写会话用的是不同的数据服务。`session-base` 定义一个接口，调用方用自己的数据服务实现它。

```ts
/** 一个会话的数据来源。一个对象代表一个会话，由调用方实现。 */
export interface ISessionSource<TSnapshot extends SessionSnapshot = SessionSnapshot> {
  // ---- 所有调用方都要实现 ----
  /** 读快照：最近若干轮、最后的事件序号，有队列的话带上队列。第一次打开和需要整份刷新时调用。 */
  load(turnLimit: number, signal?: AbortSignal): Promise<TSnapshot>;
  listTurns(beforeIndex: number, limit: number, signal?: AbortSignal): Promise<TurnPage>;
  listEvents(afterSeq: number, limit: number, signal?: AbortSignal): Promise<EventPage>;
  subscribe(receive: (push: SessionPush) => void): IDaemonSubscription;
  answerInteraction(interactionId: string, answer: Answer): Promise<void>;
  /** 把一个错误变成给用户看的说明，并指出这个会话是否已经不存在。 */
  describeError(error: unknown): SessionError;

  // ---- 以下每一组是一项能力。实现了哪一组，就有哪项能力 ----
  /** 可以停止进行中的一轮。 */
  readonly interrupting?: {
    interruptTurn(turnId: string): Promise<void>;
  };
  /** 可以发送消息。 */
  readonly sending?: {
    submit(item: SubmitItem, clientRequestId?: string): Promise<SubmitResult>;
    /** 可以在进行中的一轮里追加。没有实现时，追加一律改为提交。 */
    steer?(input: SteerInput): Promise<{ message: Message }>;
    /** 待发送和发送失败的消息的保存。没有实现时只存在内存里。 */
    readOutbox?(): readonly OutboxEntry[];
    writeOutbox?(entries: readonly OutboxEntry[]): void;
  };
  /** 忙的时候排队，可以操作队列。 */
  readonly queue?: {
    getQueue(signal?: AbortSignal): Promise<QueueContent>;
    updateQueue(action: QueueAction, revision: number): Promise<Queue>;
  };
  /** 可以按轮次跳转。 */
  readonly navigation?: {
    getTurnNavigation(
      query: TurnNavigationQuery,
      signal?: AbortSignal,
    ): Promise<TurnNavigationPage>;
  };
}

export interface SessionSnapshot {
  readonly turns: readonly TurnContent[];
  readonly hasOlderTurns: boolean;
  readonly lastSeq: number;
  readonly queue?: Queue; // 实现了 queue 这一组时必须给出
  readonly submissions?: readonly Submission[];
}

export interface TurnPage {
  readonly turns: readonly TurnContent[];
  readonly hasOlderTurns: boolean;
}

export interface EventPage {
  readonly events: readonly SessionEvent[];
  readonly lastSeq: number;
}

/** 一次推送。带着起止序号，session-base 靠它发现漏掉的事件。 */
export type SessionPush =
  | { readonly fromSeq?: number; readonly toSeq: number; readonly events?: readonly SessionEvent[] }
  | { readonly type: 'invalid'; readonly error: Error };
```

规则：

1. **方法里没有会话的 ID。** ID 由调用方在实现里带上。`session-base` 不需要知道对话 ID、任务 ID 这些业务 ID。
2. **实现里不做数据转换。** 调用方的实现只是带上 ID 转调自己的数据服务，返回值原样交回，不改名、不重新组装。上面的类型取的是两边数据服务返回值的共同形状，所以数据服务返回的对象不经转换就满足这些类型（多出来的字段不影响）。这要求两个数据服务在这几处返回相同的字段，见 6.6。
3. **实现里可以多带东西，但不能少。** 普通会话的快照里还有对话的摘要和设置。它们留在同一个对象里交给 `session-base`，`session-base` 只读自己认识的字段，再把整个对象原样交回给调用方的处理函数（6.2）。所以接口带一个类型参数。
4. **能力看“实现了哪一组”，不另设开关。** 能力在打开时确定，之后不变。同一个会话的能力如果会随状态变化（例如归档后不能发送），由调用方用自己的状态去控制界面是否可操作，不通过能力表达。
5. **错误的文案归调用方。** `session-base` 把数据来源抛出的错误交给 `describeError`，把得到的说明记在模型上。两个 feature 现在各有一套文案（`conversation-error.ts`、`describeTaskBoardError`），都留在原处。
6. **`session-base` 自己要判断的错误只有两种**，都是 `agentrun` 号段的状态码，和业务无关：追加时“没有进行中的一轮”（改为提交）；操作队列时“版本号不一致”（重新读队列）。“这个会话已经不存在”这类业务判断由 `describeError` 的结果给出，`session-base` 不认识对话模块的状态码。

各调用方实现的部分：

|                     | 普通会话                                          | 任务面板                                              |
| ------------------- | ------------------------------------------------- | ----------------------------------------------------- |
| 数据服务            | `IAgentConversationDataService`                   | `ITaskBoardDataService`                               |
| `load`              | `getConversation`                                 | `listTaskTurns` 的第一页（对齐后带最后的事件序号）    |
| `listTurns`         | `listTurns`                                       | `listTaskTurns`                                       |
| `listEvents`        | `listEvents`                                      | `listTaskEvents`                                      |
| `subscribe`         | `subscribeConversation`                           | `subscribeIssueTask`                                  |
| `answerInteraction` | `answerInteraction`                               | `answerIssueInteraction`（实现里带任务所属的问题 ID） |
| `describeError`     | `conversation-error.ts`                           | `describeTaskBoardError`                              |
| `interrupting`      | 有，`interruptTurn`                               | 没有。任务的取消是任务面板自己的操作，不在执行记录里  |
| `sending`           | 有，`submit`、`steer`；待发送的保存用草稿数据服务 | 没有                                                  |
| `queue`             | 有，`getQueue`、`updateQueue`                     | 没有                                                  |
| `navigation`        | 有，`getTurnNavigation`                           | 没有                                                  |

任务面板这一列是按它现在的数据服务接口和界面填的，搬代码时按实际行为核对。

### 6.2 处理函数：会话里发生了事，要由调用方处理

```ts
/** 调用方在打开会话时交给 session-base 的一组函数。都是可选的。 */
export interface SessionHandlers<TSnapshot extends SessionSnapshot = SessionSnapshot> {
  /** 快照已经应用到模型上。snapshot 就是数据来源 load() 返回的那个对象。 */
  snapshotApplied?(snapshot: TSnapshot): void;
  /** 一批事件已经应用到模型上。 */
  eventsApplied?(events: readonly SessionEvent[]): void;

  // 以下是视图里发生、要由调用方处理的操作。清单在搬代码时按 7 的表核对
  openResource?(resource: TranscriptResource): void;
  completionShown?(position: CompletionPosition): void;
  editQueued?(submissionId: string, revision: number): void;
}
```

- `snapshotApplied`、`eventsApplied` 和模型的更新在同一个 MobX action 里同步调用，所以调用方跟着改自己的状态时，界面不会看到“会话已经更新、调用方那部分还没更新”的中间状态。
- 普通会话用它们做现在 `conversation-manager.ts` 里顺带做的事：把快照里的摘要和设置写进对话的模型；设置变了就同步给输入框；有文件变化时刷新资源面板；根据叫醒消息更新 `delegationSources`。
- 调用方不再为同一个会话另外订阅一次事件。

### 6.3 `session-base` 的对外服务

```ts
export interface SessionOpenOptions<TSnapshot extends SessionSnapshot = SessionSnapshot> {
  readonly source: ISessionSource<TSnapshot>;
  readonly handlers?: SessionHandlers<TSnapshot>;
}

export interface ISessionBaseService extends BrandedService {
  /** 打开一个会话，开始加载和订阅。同一个 key 重复打开共用一个实例。返回的句柄用完后释放。 */
  open<TSnapshot extends SessionSnapshot>(
    key: string,
    options: SessionOpenOptions<TSnapshot>,
  ): IDisposable;
  /** 没有这个实例时返回 undefined。 */
  session(key: string): ISessionModel | undefined;
  /** 丢弃这个实例的全部状态，不管还有没有句柄。 */
  destroy(key: string): void;

  loadOlder(key: string): Promise<void>;
  retry(key: string): void;
  readTurnNavigation(
    key: string,
    query: TurnNavigationQuery,
  ): Promise<NavigationResult | undefined>;

  /** 发送一条已经准备好的消息。intent 是 steer 时先尝试追加。 */
  send(key: string, item: SubmitItem, intent?: 'send' | 'steer'): void;
  resend(key: string, target: { pendingKey: string } | { turnId: string }): void;
  interrupt(key: string): void;
  answer(key: string, interactionId: string, answer: Answer): void;

  resumeQueue(key: string): void;
  pauseQueue(key: string): void;
  sendQueuedNow(key: string, submissionId: string, revision: number): void;
  removeQueued(key: string, submissionId: string): void;
  /** 调整一条排队记录的位置。 */
  moveQueued(key: string, submissionId: string, targetId: string, revision: number): void;
  /** 用新的内容替换一条排队记录。返回是否成功。 */
  replaceQueued(
    key: string,
    submissionId: string,
    item: SubmitItem,
    revision: number,
  ): Promise<boolean>;

  // 消息里的图片和附件，名字和行为照搬现在的
  image(key: string, fileId: string): ImageState | undefined;
  holdImage(key: string, fileId: string): IDisposable;
  retryImage(key: string, fileId: string): void;
  attachment(key: string, fileId: string): AttachmentState | undefined;
  holdAttachment(key: string, fileId: string): IDisposable;
  loadAttachment(key: string, fileId: string): void;
}
```

除了 `send` 的第二个参数、`replaceQueued`、`destroy` 之外，这些方法都是从 `IAgentConversationService` 搬来的，名字和行为不变，只是第一个参数从对话 ID 换成 `key`。没有对应能力时调用命令：不做任何事。

对外的模型接口：

```ts
/** 一个会话的只读状态。来自现在的 IConversationModel，去掉了对话特有的字段。 */
export interface ISessionModel {
  readonly capabilities: SessionCapabilities; // 从数据来源实现了哪些组算出来
  readonly seq: number;
  readonly turnIds: readonly string[];
  readonly orderedTurnIds: readonly string[];
  readonly recentTurnIds: readonly string[];
  readonly navigationEntries: ReadonlyMap<number, TurnNavigationEntry>;
  readonly turns: ReadonlyMap<string, ITurnModel>;
  readonly items: ReadonlyMap<string, IItemModel>;
  readonly messages: ReadonlyMap<string, IMessageModel>;
  readonly interactions: ReadonlyMap<string, IInteractionModel>;
  readonly submissions: ReadonlyMap<string, Submission>;
  readonly queue: Queue;
  readonly queueErrorMessage?: string;
  readonly hasOlderTurns: boolean;
  readonly sync: SyncState;
  readonly pending: ReadonlyMap<string, IPendingMessageModel>;
  readonly pendingApprovalIds: readonly string[];
  readonly commandError?: SessionError;
  readonly olderError?: SessionError;
}

export interface SessionCapabilities {
  readonly send: boolean;
  readonly steer: boolean;
  readonly interrupt: boolean;
  readonly queue: boolean;
  readonly navigation: boolean;
}

export interface SessionError {
  readonly message: string;
  /** 这个会话已经不存在（被删除等）。 */
  readonly gone?: boolean;
}
```

`ITurnModel`、`IItemModel`、`IMessageModel`、`IInteractionModel`、`IPendingMessageModel`、`TurnRow`、`SyncState`、`NavigationResult` 原样搬过来。它们是 MobX 的模型，直接引用数据服务给的对象，不是另建一层视图模型。

`IConversationModel` 里留在普通会话 feature 的三个字段：

| 字段                | 原因                                       |
| ------------------- | ------------------------------------------ |
| `summary`           | 对话列表的摘要，属于对话                   |
| `settings`          | 对话当前的模型和权限，由普通会话的接口修改 |
| `delegationSources` | 叫醒消息对应哪个子对话，属于委派           |

### 6.4 实例、`key` 和生命周期

- **`key` 由调用方决定**，带上自己的前缀避免冲突：普通会话用 `conversation:<对话 ID>`，任务面板用 `issue-task:<任务 ID>`。`session-base` 不解析它。
- **每个 `key` 一个实例。** 服务内部用 `createInstance` 为它创建 manager，持有这个会话的模型、订阅、数据来源和处理函数，用 `_register` 管理资源。
- **同一个 `key` 重复打开**共用已有的实例，后传入的数据来源和处理函数被忽略。调用方要保证同一个 `key` 始终对应同一个会话。
- **构造函数不发起 IO。** 加载和订阅在 `open` 时开始。

一个实例有三种状态：

| 状态   | 什么时候                         | 订阅 | 模型（包括待发送和发送失败的消息） |
| ------ | -------------------------------- | ---- | ---------------------------------- |
| 活动   | 至少有一个句柄没有释放           | 有   | 保持更新                           |
| 挂起   | 句柄全部释放，还没有被 `destroy` | 取消 | 保留，不更新                       |
| 不存在 | 从未打开，或已经 `destroy`       | 没有 | 没有，`session(key)` 返回空        |

- 挂起的实例再次 `open`：重新订阅，从记下的事件序号开始追平，不重新加载整份快照。这和两个 feature 现在的做法相同：都是释放时取消订阅，但把模型留着。
- **保留多少个挂起的实例由调用方决定。** 两个 feature 现在都是最多留 20 个（普通会话的 `retention-manager.ts`、任务面板的 `MAX_INACTIVE_RUNS`）。这个策略留在各自那里，超出时由调用方对最久没用的那个调用 `destroy(key)`。
- **会话被删除时**，调用方调用 `destroy(key)`，即使还有句柄没有释放。之后那些句柄的释放不做任何事。
- **不存在的 `key` 调用命令**：不做任何事。

### 6.5 `IAgentConversationService` 的变化

原则：只被搬走的视图使用的方法，从这里删掉；留在本包的视图还在用的方法，留下。本包的视图只能使用本包的服务，所以留下的方法里有一部分只是转调 `session-base`。

| 类别             | 方法                                                                                                                                                                                                                                                                                             | 去向                                                                                                                     |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| 打开             | `open`                                                                                                                                                                                                                                                                                           | 留下。内部做两件事：持有 `session-base` 的句柄，以及准备对话自己的部分                                                   |
| 读状态           | `conversation`                                                                                                                                                                                                                                                                                   | 留下。返回 6.3 里留下的三个字段                                                                                          |
| 加载             | `loadOlder`、`readTurnNavigation`                                                                                                                                                                                                                                                                | 删掉，记录区的视图直接用 `session-base` 的                                                                               |
| 重试             | `retry`                                                                                                                                                                                                                                                                                          | 留下，转调 `session-base` 的 `retry`                                                                                     |
| 输入框           | `composer`、`canSend`、`setText`、`foldPastedText`、`restorePastedText`、`setQuote`、`addFiles`、`removeAttachment`                                                                                                                                                                              | 留下，不变（见总览 D2）                                                                                                  |
| 发送             | `send`                                                                                                                                                                                                                                                                                           | 留下。发送前的准备不变：识别 `/compact`、记住模型偏好、把输入框的内容组成一条消息；然后调用 `session-base` 的 `send`     |
| 停止             | `interrupt`                                                                                                                                                                                                                                                                                      | 留下，转调。输入框上的停止按钮在用                                                                                       |
| 重发、回答       | `resend`、`answer`                                                                                                                                                                                                                                                                               | 删掉，记录区和提问授权的视图直接用 `session-base` 的                                                                     |
| 队列             | `resumeQueue`、`pauseQueue`、`sendQueuedNow`、`removeQueued`、`moveQueued`                                                                                                                                                                                                                       | 删掉，队列的视图直接用 `session-base` 的                                                                                 |
| 编辑排队记录     | `editQueued`、`cancelQueuedEdit`                                                                                                                                                                                                                                                                 | 留下。它把排队记录的内容放回输入框；保存时调用 `session-base` 的 `replaceQueued`。队列视图通过处理函数 `editQueued` 触发 |
| 消息里的文件     | `image`、`holdImage`、`retryImage`、`attachment`、`holdAttachment`、`attachmentPreview`、`loadAttachment`、`openAttachment`                                                                                                                                                                      | 记录区用到的搬到 `session-base`；输入框还在用的留下并转调。逐个核对，见 11 第 3 条                                       |
| 已读             | `markCompletionRead`                                                                                                                                                                                                                                                                             | 留下。记录区通过处理函数 `completionShown` 触发                                                                          |
| 列表             | `startListSync`、`retryList`、`isMissing`、`setSectionExpanded`、`pin`、`archive`、`rename`、`remove`                                                                                                                                                                                            | 不变。`remove` 成功后调用 `session-base` 的 `destroy`                                                                    |
| 对话的设置       | `setDirectory`、`setSettings`、`selectModel`                                                                                                                                                                                                                                                     | 不变                                                                                                                     |
| 新对话           | `createDraft`、`draft`、`discardDraft`、`landingDraftKey`、`renewLandingDraft`、`releaseLandingDraft`、`selectDraftProvider`、`chooseDirectory`、`setDraftDirectory`、`chooseProjectFolder`、`setProjectHidden`、`setProjectPinned`                                                              | 不变                                                                                                                     |
| 旁支、分叉、压缩 | `createSideFromDraft`、`createSideConversation`、`forkConversation`、`compact`、`insertReference`                                                                                                                                                                                                | 不变                                                                                                                     |
| 导入             | `loadNativeHistory`、`selectHistoryProvider`、`selectHistoryEntry`、`importHistory`、`cancelHistoryImport`                                                                                                                                                                                       | 不变                                                                                                                     |
| 工作区和侧栏     | `workspace`、`resources`、`loadResources`、`previewChange`、`browseWorkspace`、`previewWorkspaceFile`、`chooseSidePreview`、`sideLayout`、`sideLayoutError`、`setSideOpen`、`setSideExpanded`、`activateSideTab`、`openTranscriptResource`、`openSideWebTab`、`updateWebPreview`、`closeSideTab` | 不变。记录区通过处理函数 `openResource` 触发 `openTranscriptResource`                                                    |
| 其他             | `usage`、`loadUsage`、`stopBackgroundTasks`、`restoreModelPreferences`、`loadProviders`、`loadModels`                                                                                                                                                                                            | 不变                                                                                                                     |

**发送时输入不能丢。** 现在的顺序是：先把输入框的内容原子地挪到“待发送”并保存，再发出；保存失败就不清空输入框。拆开以后仍然要保证这一点：`session-base` 的 `send` 先通过数据来源的 `writeOutbox` 保存待发送的消息，保存成功才算接受；普通会话 feature 在它接受之后才清空输入框。普通会话的 `writeOutbox` 用的仍是草稿数据服务，按对话 ID 保存，所以重启后待发送和发送失败的消息还在。具体怎么保持“挪过去”是一次写入，见 11 第 2 条。

### 6.6 任务面板：协议对齐和服务的变化

**协议对齐**（见总览 D1）

`session-base` 只有一套同步的做法（普通会话现在的那套：读快照，按序号应用事件，发现不连续就补）。任务面板要用它，数据服务就要给出同样形状的数据。现在有三处不同，都来自 `issue.proto`：

| 位置                           | 现在               | 对齐后                                                                                          |
| ------------------------------ | ------------------ | ----------------------------------------------------------------------------------------------- |
| 读轮次的返回                   | `has_older`        | 改名为 `has_older_turns`；再加一个 `last_seq`（这一页读出时最后的事件序号），第一页可以当快照用 |
| 事件的推送 `issue_task.events` | 只有任务 ID 和事件 | 加上 `from_seq`、`to_seq`                                                                       |
| 读事件的返回                   | 多一个 `has_more`  | 不动。多出来的字段不影响，`session-base` 用序号判断是否读完                                     |

- 这是对 `issue.proto` 的三处改动，以及任务面板模块（daemon 的 `modules/issue`）服务层对应的填值。会话的事件本来就带序号，任务面板模块填得出来。改完运行 `pnpm gen:proto` 和 `pnpm breaking:proto`。
- 它和 daemon 子方案（排队下沉）无关，是 web 子方案第 3 步的前置，单独一个提交。
- 任务的执行记录只包含任务开始之后的事件，这一点由 daemon 侧裁剪，对齐时保持不变。
- 对齐后任务面板的同步从“全部重放、漏了发现不了”变成“按序号、能补漏”，界面上看不出区别，更可靠。翻页的大小跟着 `session-base` 走（现在两边不同：普通会话快照 10 轮、事件每页 500；任务面板 20 轮、每页 200）。

为什么不在前端消化这个差别：规则是数据只在数据服务这一处转换，而且转换不改名、不重新组装（§7.1）。两边协议不同，要么数据服务里改名，要么数据来源的实现里改，都违反这条规则。另一种做法是 `session-base` 同时支持两种同步方式，那样调用方的差别就进了公共层，而且任务面板继续漏了事件发现不了。

**`ITaskBoardService` 的变化**

方法的名字和签名都不变，任务详情的视图不用改：

| 方法                                                 | 变化                                                                                    |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `openTaskRun(taskId, task?)`                         | 内部改为持有 `session-base` 的句柄（`key` 是 `issue-task:<任务 ID>`），并记下任务这一行 |
| `taskRun(taskId)`                                    | 仍然返回 `IIssueTaskRunModel`                                                           |
| `loadOlderTaskTurns(taskId)`、`retryTaskRun(taskId)` | 转调 `session-base` 的 `loadOlder`、`retry`                                             |
| `readTaskChange(taskId, seq, index)`                 | 不变，它读的是任务面板自己的接口                                                        |

`IIssueTaskRunModel` 的字段不变。任务这一行（`task`）仍是它自己的；轮次、消息、条目、提问、同步状态这些字段改成 getter，直接返回 `session-base` 模型里的同一个对象。接口文件里这些模型的类型改从 `@batonai/session-base` 引用，不再引用普通会话 feature。

现在“任务状态变化时再读一遍事件”的补漏不再需要，删掉。

### 6.7 `data-service` 的变化

会话的共用类型现在定义在普通会话数据服务的接口文件里，任务面板的数据服务从那里引用。它们挪到 `common/session-types.ts`（`common/` 已经存在，有 `file-ref.ts` 的先例），两个接口文件都从那里引用：

`Turn`、`TurnContent`、`TurnPage`、`Message`、`Item`、`Interaction`、`Answer`、`ConversationEvent`、`EventPage`、`Submission`、`SubmitItem`、`Queue`、`QueueAction`、`QueueContent`、`FileRef`、`PathRef`、`FileEdit`、`TurnNavigationQuery`、`TurnNavigationPage`、`TurnNavigationEntry`。

- `@batonai/data-service` 对外转出的名字不变，现有的引用不用改。清单以“`session-base` 的接口用到的类型”为准，搬的时候按编译结果补齐。
- 6.1 草案里的 `SessionEvent` 就是这里的 `ConversationEvent`。要不要改名按词汇表定，见 11 第 6 条。
- 任务面板数据服务的 `TaskTurnPage`、`TaskEventPage`、`IssueTaskEventsPush` 保留各自的名字，字段按对齐后的协议。它们不经转换就满足 `session-base` 的 `TurnPage`/`SessionSnapshot`、`EventPage`、`SessionPush`。

## 7. 视图：`session-base` 的视图怎么用，调用方的内容怎么放进去

`session-base` 的 `./views` 入口导出三组视图：记录区、提问授权、队列。

1. **业务参数只有 `sessionKey`。** 视图内部通过 `ISessionBaseService` 取模型和调用命令，不接收服务、模型和业务数据。
2. **视图不引用任何 feature。** 记录区和队列里现在有一些只属于普通会话的内容，它们不搬进 `session-base`，分两种方式由调用方提供：
   - **要调用方处理的操作**（没有界面）：走 6.2 的处理函数。视图调用 `session-base` 的服务，服务转给这个会话的处理函数。
   - **要调用方显示的内容**（有界面）：走插槽。调用方提供一个组件，`session-base` 的视图在对应的位置渲染它，只传 `sessionKey` 和所在位置的 ID（消息 ID、条目 ID、排队记录 ID）。插槽组件是调用方自己包里的业务组件，自己用 `useService` 取本包的服务，自己取数据。
3. **不用“回调返回数据”和“props 传业务数据”。** 这两种做法会让业务数据从上层一路传下去，规则不允许（§7.12）。
4. **不定义 React context。**

插槽和处理函数的清单：

| 内容                             | 现在的位置 | 提供方式                                               |
| -------------------------------- | ---------- | ------------------------------------------------------ |
| 子任务卡片的状态和“打开子任务”   | 记录区     | 插槽，传条目 ID                                        |
| 消息上的“分叉”“开旁支”           | 记录区     | 插槽，传消息 ID                                        |
| 记录区工具栏上的摘要             | 记录区     | 插槽                                                   |
| 点击记录里的文件、链接、文件变更 | 记录区     | 处理函数 `openResource`                                |
| 看到了完成的位置（用来标记已读） | 记录区     | 处理函数 `completionShown`                             |
| 排队记录上的“编辑”               | 队列       | 处理函数 `editQueued`                                  |
| 排队记录上的“移到旁支”           | 队列       | 插槽，传排队记录 ID                                    |
| 在编辑器里打开文件               | 记录区     | 处理函数（现在走 `conversation-capabilities-context`） |

这张表在搬代码时逐项核对，以“视图里凡是需要调用普通会话服务的地方”为准。任务面板的执行记录视图这次不换成 `session-base` 的视图，所以它暂时不需要提供插槽。

**插槽组件怎么交到用它的地方**（见总览 D6）：调用方的页面在放入 `session-base` 的视图时，把一组插槽组件作为一个参数传入（它是一个不变的对象，里面是组件，不是业务数据）。`session-base` 最外层的视图把它登记到这个实例上，里面的组件在用到的地方从自己的服务取。这样不需要一层层往下传，也不需要 React context。这是一种新的做法，要写进 §7.12。

## 8. 容易混淆的几条规则

1. **谁订阅事件。** 会话的事件由 `session-base` 的实例通过数据来源订阅。普通会话 feature 不再为同一个对话另外订阅一次，它要跟着事件做的事放在处理函数里（6.2）。
2. **对话列表的推送不受影响。** `subscribeConversations` 是列表的推送，留在普通会话 feature。
3. **待发送和发送失败的消息归谁。** 它们是会话状态的一部分，在 `session-base` 的模型里，重发也在 `session-base`。它们存在哪里由数据来源决定（6.1 的 `readOutbox`、`writeOutbox`）。
4. **输入框归谁。** 方案一里归普通会话 feature，包括新对话还没有会话时的草稿。`session-base` 的 `send` 收到的是一条已经准备好的消息。
5. **新对话的第一条消息。** 流程不变，仍然由普通会话 feature 先创建对话，再打开会话、发送。
6. **`session-base` 用哪些数据服务。** 只用两样：`@batonai/data-service` 里会话的共用类型；`IFileDataService`，用来读消息里的图片和附件。文件和业务无关。它不使用任何其他数据服务，会话的数据一律走数据来源。
7. **业务数据仍然只经数据服务。** 数据来源的实现只做“带上 ID 转调数据服务”，不保存业务状态，不做转换，不绕开数据服务去用连接或存储。
8. **feature 之间仍然不能互相引用视图。** 任务面板不引用普通会话 feature 的任何东西，两者都只引用 `session-base` 和 `packages/ui`。
9. **feature 的视图怎么用 `session-base`。** 只能引用 `@batonai/session-base/views`（视图和插槽用到的类型），不能在自己的视图里直接取 `ISessionBaseService`。要调用它的命令，通过本包的服务转调。

## 9. 要改的规则、检查和文档

`@batonai/session-base` 不带 `feature-` 前缀，是独立的一层：

```
infra、data-service、ui  →  session-base  →  features  →  apps
```

**检查脚本和配置：**

| 文件                                                 | 改什么                                                                                                                                                                |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scripts/arch/frontend-rules.mjs`                    | 新增 `session-base` 一层，允许依赖 `bedrock`、`infra`、`data-service`、`ui`、`tsconfig`；`feature` 的允许列表加上它                                                   |
|                                                      | 包的清单检查现在只覆盖几个公共层，把 `packages/session-base` 加进去，按 feature 的规则检查：入口只有三个，`src/index.ts` 只转出对外服务的契约                         |
|                                                      | 新增：只有 apps 能引用 `@batonai/session-base/register`                                                                                                               |
|                                                      | 新增：`@batonai/session-base/views` 只能被 feature 的视图和 apps 引用                                                                                                 |
|                                                      | feature 视图允许的依赖里加上 `@batonai/session-base/views`。不加包的根入口（第 8 节第 9 条）                                                                          |
|                                                      | `session-base` 的视图只能引用本包的对外契约和展示依赖，和 feature 的视图相同                                                                                          |
|                                                      | 新增：`session-base` 从 `@batonai/data-service` 只能引用类型和 `IFileDataService`（第 8 节第 6 条）                                                                   |
|                                                      | “只有 app 能引用 feature 的视图”不改。它只拦截 `@batonai/feature-*/views`                                                                                             |
| `scripts/arch/typescript-files.mjs`                  | `isLayerRegistration` 认上 `packages/session-base/src/register.ts`，否则它引用 `impl/` 会被报错，依赖注入的检查也不生效；`featureName` 一类按路径取名字的函数同样处理 |
| `scripts/arch/react-rendering.mjs`                   | 检查范围现在只有 `apps` 和 `packages/features`，加上 `packages/session-base`                                                                                          |
| `scripts/arch/ui-boundaries.mjs`                     | 界面边界规则现在只认 `packages/features/*/src/views/`，加上 `packages/session-base/src/views/`                                                                        |
| `scripts/arch/ui-exceptions.mjs`                     | 例外清单里按路径登记的条目，跟着搬走的文件改路径                                                                                                                      |
| `scripts/arch-check-test.mjs`                        | 给上面每条新规则补用例                                                                                                                                                |
| `biome.json`                                         | 19 处按 `packages/features` 写的路径规则，对 `packages/session-base` 同样生效                                                                                         |
| `packages/ui/src/styles.css`                         | Tailwind 的 `@source` 加上 `session-base`，否则搬走的视图用到的类名不会生成                                                                                           |
| `scripts/new-service.mjs`、`scripts/new-feature.mjs` | 现在没有 `session-base` 这个范围，带模型的服务只允许 feature 和渲染进程。给 `new-service` 加上这个范围                                                                |
| `apps/desktop`                                       | 依赖、服务的注册和清单、组装测试（5.5）                                                                                                                               |

改完后运行 `pnpm test:boundaries`。

**要修订的规则条文：**

| 位置                                                                                             | 现在 | 改成                                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------ | ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AGENTS.md` 前端分层                                                                             | 五层 | 六层，写明 `session-base` 的位置和依赖方向                                                                                                                                 |
| `AGENTS.md`、§7.10：MobX 只用于 features 和渲染进程                                              |      | 加上 `session-base`                                                                                                                                                        |
| §7.10 的分层图和分层表                                                                           |      | 加上这一层                                                                                                                                                                 |
| §7.12：业务组件只在 `packages/features/*/src/views/`                                             |      | 加上 `packages/session-base/src/views/`。它的视图是业务组件，用 `observer`，不写组件单测                                                                                   |
| §7.12“跨 feature 组件复用”：两个以上 feature 复用的组件必须剥掉服务和 MobX，下沉到 `packages/ui` |      | 保留，并补充例外：会话的视图带着同步和命令的逻辑，剥不掉，放 `session-base`。判断标准是“离开 `ISessionBaseService` 就没法工作的会话视图”；纯展示的部分仍然放 `packages/ui` |
| §7.12                                                                                            |      | 新增插槽的做法（第 7 节）（见总览 D6）                                                                                                                                     |
| `AGENTS.md`、§7.10：视图只用本包的对外服务                                                       |      | 不改。feature 的视图只引用 `session-base` 的 `/views`                                                                                                                      |
| `AGENTS.md`：业务数据的读写一律通过数据服务                                                      |      | 补一句：`ISessionSource` 的实现只转调数据服务，不保存状态、不做转换                                                                                                        |
| §7.10：TS-FEAT-01 到 03 的说明文字                                                               |      | 按上面检查脚本的改动更新                                                                                                                                                   |

## 10. 实施步骤和验证

**步骤，每一步单独可合并：**

1. **搭架子。** 新建 `packages/session-base` 的空壳；改检查脚本、配置和规则文档（第 9 节）；`pnpm test:boundaries` 通过。把会话的共用类型挪到 `data-service/common`。
2. **搬普通会话。** 把普通会话 feature 里的会话逻辑和三组视图搬进去。普通会话 feature 实现数据来源、处理函数、插槽并改用它。输入框不动。界面不变。
3. **对齐任务面板的协议。** `issue.proto` 的三处改动和 daemon 任务面板模块的填值，数据服务的映射跟着改。任务面板的界面这时还用自己的逻辑，行为不变。
4. **任务面板改用。** 任务面板实现数据来源，改用 `session-base`，删掉自己那 5 个文件，缩小另外 2 个。界面不变。

**验证，验收标准是界面和行为不变：**

- `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm test:boundaries`。第 3 步另外运行 `pnpm gen:proto`、`pnpm breaking:proto` 和 `make check`。
- 现有的测试随代码搬走，断言不改：`apply-event.test.ts`、`conversation-model.test.ts`、`project-turn-rows.test.ts`。`conversation-manager.test.ts`、`conversation-command-manager.test.ts` 按搬走和留下的部分拆成两份，用例不减。任务面板的 `task-board-service.test.ts` 保持通过。
- 新增测试：
  - 同时打开两个会话，事件和命令互不影响。
  - 同一个 `key` 打开两次共用一个实例；全部释放后挂起、取消订阅、模型还在；再打开只追平不重载；`destroy` 之后模型没有了。
  - 数据来源没有实现的那一组，对应的命令不做任何事，对应的方法不被调用。
  - 推送的序号不连续时会去补。
  - 保存待发送的消息失败时，`send` 不接受，输入框的内容还在。
- 无界面启动测试保持通过。
- 界面对比：接了数据的页面没有现成的截图基线。做法是搬之前先用 `docs/ui-acceptance/` 里现有的夹具给普通会话页面和任务详情页面各截一组图，搬完再截一组对比。

## 11. 实施时要确认的事

这些不影响方案的方向，但在写代码时要逐条核对。

1. **名字。** `ISessionBaseService`、`ISessionSource`、`SessionHandlers`、`SessionSnapshot`、`SessionPush`、`SessionError`、`SessionCapabilities`、`ISessionModel` 按词汇表核对后定。
2. **发送时“挪到待发送”仍然是一次写入。** 现在草稿数据服务用一次写入把输入框的内容挪到待发送。拆开后写待发送的是 `session-base`（经数据来源），清输入框的是普通会话 feature。动手前先读完输入框服务（`composer/impl/composer-service.ts`，约 790 行）和草稿数据服务，确定是保留那一次写入（由数据来源的 `writeOutbox` 完成两件事），还是改成两次写入并保证失败时不丢输入。
3. **消息里的图片和附件。** 现在由普通会话 feature 的两个 manager 负责。方向是搬进 `session-base`（它只依赖文件数据服务）。输入框也在用它们预览附件，搬的时候逐个方法核对谁在用；`openAttachment` 依赖宿主的能力，确认它属于哪一边。
4. **`conversation-capabilities-context.ts`。** 它用 React context 往下传三样东西：技能列表、在编辑器里打开文件、旁支入口的开关。这本身不符合“不定义 React context”的规则。搬走的视图（队列）不能再用它，改走处理函数和插槽。留下的视图是否一起去掉它，要先给这三样东西找到服务层的来源，实施时定。
5. **任务面板对普通会话 feature 的依赖能否去掉。** 它现在引用的模型接口搬到 `session-base` 后，确认没有其他引用，然后从 `package.json` 里去掉这个依赖。
6. **`ConversationEvent` 要不要改名。** 它现在是两个 feature 共用的会话事件类型，名字带着“对话”。
7. **在 web 和 daemon 两个子方案先后合并时，状态码的名字。** 6.1 第 6 条里 `session-base` 判断的“版本号不一致”，在 daemon 子方案合并之前还登记在普通会话的号段，名字也会在那时变（见 daemon 子方案第 10 节）。后合并的那一个负责把名字改过来。
8. **脚手架。** `AGENTS.md` 要求新增服务先跑 `pnpm new:service`。第 1 步先给它加上 `session-base` 的范围，再用它生成。
9. **同一个会话上的多个任务。** 任务的执行记录是会话里从任务起始序号开始的一段（daemon 的 `ListTaskEvents` 从“起始序号减一”之后读）。对齐后推送和快照带的都是会话的序号。确认一个任务结束、同一个会话上的下一个任务开始之后，前一个任务的执行记录收到的事件和现在一致。
10. **任务面板的停止。** 6.1 的表里任务面板没有实现“停止”这一组。确认任务详情的执行记录里现在确实不提供停止一轮的操作。

## 12. 和方案二的关系

方案二做智能体的聊天界面时：

- 智能体 feature 实现一份数据来源，把 `session-base` 的记录区、提问授权、队列放进自己的页面，不需要再写一遍。
- 这时输入框有了第二个调用方，再从两个调用方的需要出发决定输入框怎么拆、哪些进 `session-base`。
- 从子任务卡片点进子任务的会话，是用子任务所属的数据来源打开另一个实例。
- 任务详情的执行记录视图是否换成 `session-base` 的记录区，到任务面板改用智能体会话时一起定。
