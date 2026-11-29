# 主会话和子任务 · web 子方案

> 日期：2026-11-29
> 状态：方案已逐项讨论确认，尚未实现
> 总览：[主会话和子任务（方案二）总览](delegation-plan.md)。决定的编号（E1–E29、F1–F5）见总览 §4
> 前提：方案一已实现（PR #95），`@batonai/session-base` 已存在。本文的“现状”指方案一合并之后的代码
> 说明：文中的 TypeScript 是示意，没有编译过；名字以实现时为准

---

## 1. 结论

1. 新建公共包 `packages/delegation-base`（`@batonai/delegation-base`）。它保存子任务的状态，提供卡片、会话列表上的标记、子任务会话的视图。普通会话和智能体聊天都用它。
2. `@batonai/session-base` 接收输入框的公共部分：文字、附件、草稿、发送、停止、编辑排队中的消息。
3. 数据层新增两个数据服务：委派、智能体会话。
4. 智能体 feature 增加聊天页面、对话列表和“新对话”入口。
5. 卡片的状态不再取自主会话记录里的条目，改为按子任务 ID 向委派模块取。唤醒消息在排队列表里也不再显示。

## 2. 架构图

```mermaid
flowchart TB
  APP["apps/desktop<br/>页面登记、路由"]
  FC["feature-agent-conversation<br/>对话列表、新对话、引用、每条消息的设置"]
  FA["feature-agent<br/>智能体定义；智能体的对话列表和聊天页面"]
  DB["delegation-base（新增）<br/>子任务状态、卡片、列表标记、子任务会话视图、@ 的对象列表"]
  SB["session-base<br/>会话的状态、同步、操作、视图；输入框的公共部分"]
  DS["data-service<br/>新增 delegation-data、agent-session-data"]
  UI["ui<br/>纯展示组件"]

  APP --> FC
  APP --> FA
  APP --> DB
  FC -- "登记数据来源和插槽" --> DB
  FA -- "登记数据来源和插槽" --> DB
  FC --> SB
  FA --> SB
  DB -- "打开子任务会话" --> SB
  DB --> DS
  FC --> DS
  FA --> DS
  SB --> UI
  DB --> UI
```

依赖方向：`bedrock → infra → data-service → session-base → delegation-base → features → apps`。

## 3. 现状

| 内容           | 现状                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 卡片           | 主会话记录里 `kind` 为 `delegation` 的条目，由 `session-base` 的 `delegation` 插槽渲染。普通会话 feature 提供插槽组件 `ConversationDelegationEntry`（`views/slots/conversation-delegation-entry.tsx`），状态由条目的状态和子对话的摘要算出（`delegationStatus`），卡片下面一行是子对话摘要里的最后一条消息预览（`lastMessagePreview`），用 `packages/ui` 的 `ConversationDelegationCard` 展示。卡片的 `status` 是共用的 `RunStatusValue`（`queued`、`running`、`pending`、`completed`、`failed`、`interrupted`） |
| 原始的工具调用 | `session-base` 的 `isHiddenDelegationCall`（`src/common/project-turn-rows.ts`）把服务名为 `batonai_delegation` 的工具调用隐藏，失败的才显示                                                                                                                                                                                                                                                                                                                                                                      |
| 唤醒消息       | 对话记录里不显示（`kind` 为 `delegation` 的用户消息被过滤）。排队列表里显示为只读的一行，带机器人图标和“系统 · 只读”标记（`views/queue/conversation-queue-item.tsx`）                                                                                                                                                                                                                                                                                                                                            |
| 按标题匹配     | `IConversationModel.delegationSources` 先按 ID、再按标题把唤醒消息对到子对话。没有任何视图使用它                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 列表标记       | 对话摘要的 `runningDelegations` 用于列表行的后台数量（`conversation-list-row.tsx`）、列表分组（`conversation-list-model.ts` 的 `isWorking`，`list-manager.ts` 也用它），以及输入框上方“后台子任务运行中（N 个）· 停止子任务”那一条（`views/detail/conversation-delegation-status.tsx`）                                                                                                                                                                                                                          |
| 子对话不进列表 | daemon 的对话列表本身包含子对话，前端 `conversation-list-model.ts` 按摘要里的 `parentConversationId` 把它们过滤掉                                                                                                                                                                                                                                                                                                                                                                                                |
| 进入子任务     | 点卡片 → 在同一个标签里跳到子对话的对话页面                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 输入框         | 整个在普通会话 feature 里（`IComposerService`，798 行的实现）。发送和停止在 `IAgentConversationService` 上                                                                                                                                                                                                                                                                                                                                                                                                       |
| 暂停条         | 队列暂停时总是显示暂停条和“继续”；排队列表为空时下面显示“队列已暂停，暂无待发送消息”（`views/queue/conversation-queue.tsx`）                                                                                                                                                                                                                                                                                                                                                                                     |
| 智能体聊天     | 没有。数据层没有智能体会话的数据服务，只有生成的协议代码。智能体详情页上有一个“发起对话”按钮，现在因为没有传入处理函数而禁用，提示“智能体专属对话尚未接入”                                                                                                                                                                                                                                                                                                                                                       |

## 4. 改造后各包的职责

**`packages/delegation-base`**（新增）

| 负责                                                       | 不负责                                                       |
| ---------------------------------------------------------- | ------------------------------------------------------------ |
| 子任务的状态：按子任务 ID 保存，订阅委派的推送             | 会话的状态（轮次、消息、条目）。那是 `session-base` 的       |
| 每个主会话的汇总：运行中几个、等用户的几个                 | 会话列表。它只提供列表行上要显示的数字                       |
| 操作：回答提问、批准或拒绝授权                             | 子任务会话里的回答。进入子任务会话后走 `session-base` 的操作 |
| 视图：卡片、列表标记、运行中提示条、子任务会话的视图       | 页面的外框和路由                                             |
| 保存各种会话登记进来的数据来源和插槽，用它们打开子任务会话 | 数据来源怎么实现                                             |
| @ 的对象列表，以及输入框里已选中的对象                     | 输入框本身                                                   |

**`packages/session-base`**

| 这次新增                                                                                       | 仍然不负责                                                         |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| 输入框的公共部分：文字、粘贴折叠、附件和上传、草稿的读写、取出一条待发的消息、编辑排队中的消息 | 引用其他对话、每条消息的设置、新对话时选 provider 和项目、@ 的对象 |
| 输入框的视图，带插槽                                                                           | 草稿存在哪里。由调用方提供存取的接口                               |
| 排队列表不显示系统消息；队列暂停且只有系统消息时仍显示暂停条；等名额的提示                     |                                                                    |

**`packages/data-service`**

| 这次新增                                                  | 这次删除                         |
| --------------------------------------------------------- | -------------------------------- |
| `delegation-data`：委派模块给界面的接口                   | 对话摘要的 `runningDelegations`  |
| `agent-session-data`：智能体会话的接口                    | `SubmitItem.childConversationId` |
| 会话共用类型里：`SubmitItem.mentions`；队列的系统消息条数 |                                  |
| 对话摘要的 `parentSessionId`（daemon 子方案 7.2）         |                                  |

**`features/agent-conversation`**

| 这次新增                                                     | 这次移走                                                                                 |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| 向 `delegation-base` 登记普通会话的数据来源和插槽            | `ConversationDelegationEntry`、`delegationStatus`、`delegationSources`、按标题匹配的代码 |
| 输入框里普通会话独有的部分，作为 `session-base` 输入框的扩展 | 输入框的公共部分（挪到 `session-base`）                                                  |

**`features/agent`**

| 这次新增                                            |
| --------------------------------------------------- |
| 智能体会话的数据来源                                |
| 智能体的对话列表、“新对话”面板、聊天页面            |
| 向 `delegation-base` 登记智能体会话的数据来源和插槽 |

**`packages/ui`**：卡片组件增加新的状态和卡片内的回答区域。仍然是纯展示。卡片现在的 `status` 用的是共用的 `RunStatusValue`，它也被别的组件（运行状态图标等）用，新状态（三种“等待”、`cancelled`）不加进这个类型：卡片另收一个显示文字，状态点按下表映射。

| 子任务状态                                             | 状态点（`RunStatusValue`） | 文字                             |
| ------------------------------------------------------ | -------------------------- | -------------------------------- |
| `queued`                                               | `queued`                   | 排队中                           |
| `running`                                              | `running`                  | 进行中                           |
| `waiting_approval`、`waiting_answer`、`waiting_parent` | `pending`                  | 等你确认、等你回答、等主会话回答 |
| `completed`、`failed`                                  | 同名                       | 已完成、失败                     |
| `interrupted`、`cancelled`                             | `interrupted`              | 已中断、已取消                   |

## 5. 目录结构

```
packages/
├── delegation-base/                         新增
│   ├── package.json                         @batonai/delegation-base；导出 "."、"./register"、"./views"
│   └── src/
│       ├── index.ts
│       ├── register.ts                      configureDelegationBase；登记启动时订阅推送的 job
│       ├── delegation-base/
│       │   ├── delegation-base.interface.ts 对外契约
│       │   └── impl/
│       │       ├── delegation-base-service.ts
│       │       ├── delegation-task-model.ts
│       │       ├── delegation-summary-model.ts
│       │       └── delegation-mention-manager.ts
│       └── views/
│           ├── index.ts
│           ├── delegation-entry.tsx         卡片（session-base 的 delegation 插槽）
│           ├── delegation-mark.tsx          列表行上的标记
│           ├── delegation-running-bar.tsx   输入框上方的提示条
│           └── delegation-task-view.tsx     子任务会话的视图
├── session-base/src/
│   ├── session-base/impl/session-composer-manager.ts   新增：输入框的公共部分
│   └── views/composer/                                 新增：输入框的视图
├── data-service/src/
│   ├── delegation-data/                     新增
│   └── agent-session-data/                  新增
├── features/agent-conversation/src/
│   ├── composer/                            改：只留普通会话独有的部分
│   └── views/slots/conversation-delegation-entry.tsx   删
└── features/agent/src/
    ├── agent/impl/agent-session-source.ts   新增
    ├── agent/impl/agent-chat-manager.ts     新增
    └── views/chat/                          新增：列表、新对话面板、聊天页面

apps/desktop/src/renderer/ui-configuration/registrations/
├── delegation/                              新增：子任务会话的页面
└── agent/                                   改：增加聊天页面
```

## 6. 接口改造

### 6.1 `data-service`

**`delegation-data`**（`IDelegationDataService`），对应 daemon 的 `DelegationService`：

```ts
// 示意
export interface DelegationOwner {
  /** agentrun 会话的归属方类型：'agentconversation' 或 'agent'。 */
  readonly kind: string;
  /** 对话 ID 或智能体会话 ID。 */
  readonly id: string;
  /** kind 为 'agent' 时的智能体 ID。 */
  readonly agentId?: string;
}
export type DelegationStatus =
  | "queued"
  | "running"
  | "waiting_approval"
  | "waiting_answer"
  | "waiting_parent"
  | "completed"
  | "failed"
  | "interrupted"
  | "cancelled";
export interface DelegationTask {
  readonly taskId: string;
  readonly parent: DelegationOwner;
  readonly owner: DelegationOwner;
  readonly target: {
    readonly kind: "provider" | "agent";
    readonly id: string;
    readonly name: string;
  };
  readonly title: string;
  readonly status: DelegationStatus;
  readonly rounds: number;
  readonly interaction?: Interaction;
  readonly question?: {
    readonly route: "parent" | "user";
    readonly note?: string;
    readonly answeredBy?: "parent" | "user";
  };
  /** 任务这一轮里最后一条有文字的消息的开头；那一轮还没开始时为空串。 */
  readonly lastMessagePreview: string;
  /** 这个子任务里按授权自动放行过几次。 */
  readonly grantUses: number;
  readonly updatedAt: string;
}
export interface DelegationSummary {
  readonly parent: DelegationOwner;
  readonly running: number;
  readonly waiting: number;
}
export interface DelegationTarget {
  readonly kind: "provider" | "agent";
  readonly id: string;
  readonly name: string;
  readonly description?: string;
}
export interface DelegationGrantUse {
  readonly interactionId: string;
  readonly action: "command" | "file_change" | "tool";
  readonly pattern: string;
  readonly createdAt: string;
}
export interface IDelegationDataService extends BrandedService {
  getTasks(
    taskIds: readonly string[],
    signal?: AbortSignal,
  ): Promise<DelegationTask[]>;
  listSummaries(signal?: AbortSignal): Promise<DelegationSummary[]>;
  listTargets(signal?: AbortSignal): Promise<DelegationTarget[]>;
  listGrantUses(
    taskId: string,
    signal?: AbortSignal,
  ): Promise<DelegationGrantUse[]>;
  answerQuestion(
    taskId: string,
    interactionId: string,
    answer: Answer,
  ): Promise<void>;
  answerApproval(
    taskId: string,
    interactionId: string,
    status: "approved" | "declined",
    scope: "once" | "session" | "parent_session",
  ): Promise<void>;
  subscribe(receive: (task: DelegationTask) => void): IDaemonSubscription;
}
```

`Interaction`、`Answer` 用会话共用类型里已有的。

**`agent-session-data`**（`IAgentSessionDataService`），对应 daemon 的 `AgentSessionService`：创建、列表（daemon 只返回 `source` 为 `chat` 的）、读一个、分页读轮次和事件、提交、插话（steer）、停止、回答、读队列、操作队列、改标题和归档、删除、订阅。daemon 的接口都按 `{agentId, sessionId}` 定位会话，所以这些方法都带两个 ID。数据结构用会话共用类型，只做键名的转换。

订阅的现状：智能体会话的事件推到主题 `agent-session:<智能体会话 ID>`，载荷 `{type: 'agent_session.events', agent_session_id, events}`；列表的变化推到主题 `agent-sessions`（`agent_sessions.updated`、`agent_session.deleted`）。事件推送现在没有 `from_seq`、`to_seq`，`session-base` 的 `SessionPush` 要用它们判断有没有漏事件，daemon 子方案 7.3 补上。列表推送里的会话摘要带 `source`，数据服务原样交出，由智能体 feature 只保留 `chat` 的。

**会话共用类型**（`common/session-types.ts`）：

| 改动                             | 内容                                                                |
| -------------------------------- | ------------------------------------------------------------------- |
| `SubmitItem.mentions`            | 新增。`{ kind: 'provider' \| 'agent'; id: string; name: string }[]` |
| `Queue`                          | 新增系统消息的条数                                                  |
| `SubmitItem.childConversationId` | 删除                                                                |
| `MessageKind`                    | 不变，仍然只有 `delegation`                                         |

### 6.2 `delegation-base` 的对外服务

```ts
// 示意
/** 保存子任务的状态并提供操作。失败记在模型上，不抛给视图。 */
export interface IDelegationBaseService extends BrandedService {
  /** 子任务的当前状态；还没取到时是 undefined。 */
  task(taskId: string): DelegationTask | undefined;
  /** 主会话记录里一条委派条目对应的子任务 ID。 */
  taskOf(sessionKey: string, itemId: string): string | undefined;
  /** 持有期间保证这个子任务的状态已读取并保持更新。 */
  hold(taskId: string): IDisposable;
  /** 某个主会话的汇总；没有未结束的子任务时是 undefined。 */
  summary(parent: DelegationOwner): DelegationSummary | undefined;

  answerQuestion(taskId: string, interactionId: string, answer: Answer): void;
  answerApproval(
    taskId: string,
    interactionId: string,
    status: "approved" | "declined",
    scope: "once" | "session" | "parent_session",
  ): void;
  /** 某个操作正在进行或失败时的状态，供卡片显示。 */
  pending(taskId: string): { readonly busy: boolean; readonly error?: string };
  /** 子任务会话里的一条授权是不是按授权自动放行的。子任务会话打开期间保持更新。 */
  grantUse(
    taskId: string,
    interactionId: string,
  ): DelegationGrantUse | undefined;

  /** 一种会话登记自己的数据来源和插槽。启动时调用一次。 */
  registerOwner(kind: string, owner: DelegationOwnerRegistration): IDisposable;
  /** 打开子任务的会话。返回的 key 交给 session-base 的视图。 */
  openTask(taskId: string): { readonly sessionKey: string } & IDisposable;

  /** @ 的对象列表。 */
  readonly targets: readonly DelegationTarget[];
  /** 某个输入框里已选中的对象。 */
  mentions(composerKey: string): readonly DelegationTarget[];
  addMention(composerKey: string, target: DelegationTarget): void;
  /** 取出要随消息发出的对象：只保留文字里仍然出现的那些。 */
  takeMentions(composerKey: string, text: string): SubmitItem["mentions"];
}

export interface DelegationOwnerRegistration {
  /** 用子任务的 owner 建数据来源；智能体会话要用到 owner.agentId。 */
  source(owner: DelegationOwner): ISessionSource;
  readonly slots?: SessionSlots;
  /** 输入框的草稿存在哪里。不给则不保存草稿。 */
  readonly drafts?: SessionComposerStore;
}
```

规则：

- **状态只有一个来源。** `task()` 的内容来自 `getTasks` 和推送，界面不根据会话里的事件自己推算。
- **读取。** `hold` 第一次持有一个子任务时把它排进下一批 `getTasks`。同一帧里进入视野的卡片合并成一次请求。
- **推送。** 包在 Ready 阶段登记一个 job：订阅 `delegation` 主题，读一次 `listSummaries`。收到 `DelegationTask` 时更新它的状态，并用它带的 `parent` 重新算那个主会话的汇总。连接断开后重连时，重新读汇总和所有被持有的子任务。
- **汇总的键。** 用主会话的归属方（类型和 ID）。普通会话 feature 用 `{kind: 'agentconversation', id: 对话 ID}` 查，智能体 feature 用 `{kind: 'agent', id: 智能体会话 ID}` 查。
- **卡片对应的子任务。** `taskOf` 从 `session-base` 的会话模型里取这个条目（`items.get(itemId)`），返回它的 `data.sessionId`（`agentrun` 的子会话 ID，也就是子任务 ID）。
- **打开子任务。** `openTask` 按子任务的 `owner.kind` 找登记的数据来源，用 `` `delegation:${taskId}` `` 作为 key 调用 `session-base` 的 `open`。没有登记对应类型时，模型上记一个错误。
- **按授权放行的记录。** `openTask` 持有期间读一次 `listGrantUses`；这个子任务的推送到达、`grantUses` 变了时重读。

### 6.3 `session-base`：输入框的公共部分（E27）

**现状。** `IComposerService` 在普通会话 feature 里。按职责分：

| 公共的（挪进 `session-base`）                                                                | 普通会话独有的（留下）                                                |
| -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| 文字：`text`、`setText`                                                                      | 引用其他对话：`references`、`insertReference`、最多 5 个              |
| 粘贴折叠：`foldPastedText`、`restorePastedText`                                              | 每条消息的设置：`settings`、`dirty`、`setSettings`、`receiveSettings` |
| 附件和上传：`attachments`、`paths`、`addFiles`、`removeAttachment`、最多 20 个               | 保存权限：`savePermission`；设置出错：`reportSettingsError`           |
| 取出和恢复：`take`、`stage`、`restore`、`canSend` 里的通用判断                               | 引用的文字：`quote`、`setQuote`                                       |
| 编辑排队中的消息：`beginQueueEdit`、`prepareQueueEdit`、`finishQueueEdit`、`cancelQueueEdit` | 新对话的第一条消息：`stageFirst`、`restoreRejectedFirst`              |
| 草稿的读写、`move`、`release`、`discard`                                                     | provider、模型、项目、目录的选择                                      |

**改成。** 输入框的状态按 key 保存在 `session-base` 里。key 不要求对应一个已经打开的会话：新对话还没创建时用草稿的 key，创建后 `move` 到会话的 key，和现在一样。

```ts
// 示意
export interface SessionComposerStore {
  read(key: string): SessionComposerDraft | undefined;
  save(key: string, draft: SessionComposerDraft): void;
  remove(key: string): void;
}
export interface SessionComposerOptions {
  readonly store?: SessionComposerStore;
  /** 调用方给消息补上自己的字段：引用、设置、@ 的对象。 */
  extend?(item: SubmitItem): SubmitItem;
  /** 调用方的额外判断，例如引用数量。 */
  canSend?(): boolean;
  /** 一条消息被放回输入框时，调用方恢复自己的字段。 */
  restore?(item: SubmitItem): void;
}
// ISessionBaseService 上新增（节选）
initComposer(key: string, options: SessionComposerOptions): IDisposable;
composer(key: string): ISessionComposerModel;
setComposerText(key: string, text: string): void;
addComposerFiles(key: string, files: readonly File[]): void;
removeComposerAttachment(key: string, attachmentKey: string): void;
stageComposer(key: string, requestId: string): SubmitItem | undefined;
restoreComposer(key: string, item: SubmitItem): void;
moveComposer(fromKey: string, toKey: string): void;
```

视图 `SessionComposer` 放在 `@batonai/session-base/views`，用 `packages/ui` 的输入框组件。调用方的内容通过两种方式进入：

| 方式                                                                                         | 放什么                                                                               |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 插槽（`SessionSlots` 新增 `composerControls`、`composerTray`）                               | 模型和权限的选择、目录和项目、用量。插槽只收 `sessionKey`，自己取所属 feature 的服务 |
| 处理函数（`SessionHandlers` 新增 `referenceCategories`、`selectReference`、`slashCommands`） | @ 菜单和 / 菜单的选项，以及选中后的处理                                              |

发送和停止仍然是 `ISessionBaseService` 已有的 `send`、`interrupt`。视图里按回车时，`session-base` 自己 `stageComposer` 再 `send`，不再绕回 feature。普通会话“新对话的第一条消息”是例外：会话还不存在，由普通会话 feature 处理，和现在一样。

### 6.4 `session-base`：系统消息、暂停条、等名额

| 内容                     | 现状                                                       | 改成                                                                                                                                                                                                                                                 |
| ------------------------ | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 对话记录里的系统消息     | `kind` 为 `delegation` 的用户消息不显示                    | 不变。由它开出的那一轮没有用户气泡                                                                                                                                                                                                                   |
| 排队列表里的系统消息     | 显示为只读的一行                                           | 不显示。在 `views/queue/conversation-queue.tsx` 渲染列表时按记录的 `item.kind` 过滤掉 `delegation`；`conversation-queue-item.tsx` 里处理只读项的分支随之不再用到，删除。拖动重排时照 daemon 子方案 5.2，把系统消息按原来的相对位置放回完整的 ID 列表 |
| 排队数量                 | 列表的长度                                                 | 用“全部减去系统消息”。用户看到的数字和列表一致                                                                                                                                                                                                       |
| 排队区显示不显示         | 队列暂停，或者 `submissionIds` 不为空                      | 队列暂停，或者有看得见的记录，或者满足下面“等名额”的条件。只有系统消息、又不在等名额时（例如主会话正在跑，唤醒在后面等）不显示                                                                                                                       |
| 暂停条（F3）             | 暂停时总是显示，列表为空时显示“队列已暂停，暂无待发送消息” | 不变。队列暂停而里面只有系统消息时，过滤后列表为空，照现有样子显示暂停条、“继续”和这句空列表的提示                                                                                                                                                   |
| 等名额的提示（F4）       | 没有                                                       | 会话空闲、队列没暂停、队列里有记录（包括只有系统消息）时，排队区显示一行“同时运行的会话已满，有空位后开始”。这个状态由现有字段算出，不需要 daemon 多给标志                                                                                           |
| 委派条目的插槽           | 传 `onOpenConversation`                                    | `SessionSlotProps` 增加 `onOpenDelegation?: (taskId: string) => void`。`onOpenConversation` 保留给会话引用用                                                                                                                                         |
| 授权记录上的附注         | 没有                                                       | `SessionSlots` 增加 `interactionNote`：收 `sessionKey` 和交互 ID，渲染在一条已处理的授权记录下面。`DelegationTaskView` 用它显示“按授权放行”（7.2）                                                                                                   |
| `isHiddenDelegationCall` | 隐藏 `batonai_delegation` 的工具调用，失败的显示           | 不变                                                                                                                                                                                                                                                 |

### 6.5 `features/agent-conversation`

| 改动   | 内容                                                                                                                                                                                                                                                                                                                                                              |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 登记   | 启动时 `registerOwner('agentconversation', { source: owner => conversationSessionSource(owner.id, …), slots, drafts })`                                                                                                                                                                                                                                           |
| 插槽   | 记录区的 `delegation` 插槽换成 `@batonai/delegation-base/views` 的 `DelegationEntry`                                                                                                                                                                                                                                                                              |
| 列表   | `conversation-list-model.ts`（`isWorking`，`list-manager.ts` 经它间接用到）、`conversation-list-row.tsx` 里用 `runningDelegations` 的地方，改为向 `IDelegationBaseService.summary` 取。排除子对话的条件从 `parentConversationId` 改成 `parentSessionId`（父会话是智能体会话时子对话没有 `parentConversationId`）；`project-picker-items.ts` 里同样的判断一起改    |
| 提示条 | `conversation-delegation-status.tsx` 换成 `DelegationRunningBar`，只显示“后台子任务运行中（N 个）”，去掉“停止子任务”按钮（总览 F6）。本 feature 的 `stopBackgroundTasks` 保留，daemon 那边它只停 provider 的后台任务了：`conversation-running-tasks.tsx` 照旧调用它；`conversation-list-row.tsx` 的“停止后台任务”现在连子任务一起停，改完只停 provider 的后台任务 |
| 输入框 | `IComposerService` 只留 6.3 表格右列的内容，通过 `SessionComposerOptions` 的 `extend`、`canSend`、`restore` 接到公共部分上。`extend` 里顺带把 `takeMentions` 的结果放进 `mentions`                                                                                                                                                                                |
| 删除   | `ConversationDelegationEntry`、`delegationStatus`、`DelegationStatus`、`IConversationModel.delegationSources`、`childByTitle`、`delegationTitles`、没有调用方的 `view` 文案                                                                                                                                                                                       |

`IAgentConversationService` 对外的输入框方法（现在是一组转调 `IComposerService` 的方法）里，公共的那些删除，视图直接用 `SessionComposer`。

### 6.6 `features/agent`：智能体聊天（E25）

`IAgentService` 增加（feature 对外仍然只有这一个服务）：

```ts
// 示意
/** 某个智能体的对话列表（只含用户自己发起的）。 */
chats(agentId: string): IAgentChatListModel;
/** 打开一个对话：建立 session-base 实例，返回持有。 */
openChat(agentId: string, sessionId: string): IDisposable;
/** 新对话：发第一条消息时才创建会话。 */
startChat(agentId: string, cwd: string, item: SubmitItem): Promise<string | undefined>;
renameChat(agentId: string, sessionId: string, title: string): void;
archiveChat(agentId: string, sessionId: string, archived: boolean): void;
deleteChat(agentId: string, sessionId: string): void;
```

- 数据来源 `agentSessionSource(agentId, sessionId, data)` 实现 `ISessionSource` 的全部分组（发送、停止、队列），只带上 ID 转调 `IAgentSessionDataService`，不保存状态、不转换数据。
- 实例的 key 是 `` `agent-session:${sessionId}` ``。
- 向 `delegation-base` 登记：`registerOwner('agent', { source: owner => agentSessionSource(owner.agentId, owner.id, …), slots, drafts })`。`'agent'` 是智能体模块在 `agentrun` 里的归属方类型。
- 输入框用 `SessionComposer`。智能体的模型和权限来自智能体定义，输入框里不提供选择，所以不登记 `composerControls`。

## 7. 视图和流程

### 7.1 卡片（F1）

`DelegationEntry` 是 `session-base` 的 `delegation` 插槽组件。它收到 `sessionKey` 和 `itemId`，用 `taskOf` 得到子任务 ID，`hold` 它，然后按 `task(taskId)` 渲染。

| 状态                                              | 卡片上显示                                 | 操作                                                                     |
| ------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------ |
| 还没取到                                          | 标题（来自条目）和加载中                   | 无                                                                       |
| `queued`                                          | 排队中                                     | 进入                                                                     |
| `running`                                         | 进行中                                     | 进入                                                                     |
| `waiting_approval`                                | 等你确认，以及要执行的命令或要改的文件     | 允许一次、这个子任务里同类都允许、本会话所有子任务同类都允许、拒绝；进入 |
| `waiting_answer`                                  | 等你回答，问题和选项，主会话转交时附的说明 | 在卡片上回答；进入                                                       |
| `waiting_parent`                                  | 等主会话回答，问题和选项                   | 用户可以抢先回答；进入                                                   |
| `completed`、`failed`、`interrupted`、`cancelled` | 结果                                       | 进入                                                                     |

卡片下面保留一行预览（总览 R8）：`task.lastMessagePreview`，任务这一轮里最后一条有文字的消息。现在这一行取自子对话的摘要，会带上用户自己和 worker 后续对话的内容；改成只跟任务这一轮走，智能体子任务也有。`task.grantUses` 大于 0 时卡片多一行“按授权放行 N 次”（总览 R9）。

同一个子任务在主会话里可能有多条委派条目（主会话每给它发一次消息就多一条，见 daemon 子方案 9.2）。它们都按同一个子任务 ID 取状态，所以显示相同的内容。第一条之外的用紧凑的样式：一行，标题加状态，点了进入同一个子任务。

卡片上的回答区域用 `packages/ui` 里现有的提问和授权的展示组件（`session-base` 的提问授权视图也是用它们），数据来自 `task.interaction`。

操作进行中时按钮置灰；失败时在卡片上显示一行错误，可以重试。

**停止（总览 R10、F6）。** 停止主会话的一轮不影响子任务，卡片继续显示进行中。主会话的队列随这次停止暂停，子任务结束后的唤醒留在队列里，排队区照 6.4 显示暂停条和“继续”。主会话这边没有停子任务的入口：输入框上方的提示条没有“停止子任务”，卡片上也没有停止。要停一个子任务，点卡片进入子任务会话，在里面停：正在跑的用输入框的停止，还在排队的在排队列表里移除那条消息。两种情况主会话都会被唤醒，知道它被中断了（daemon 子方案 9.7）。

### 7.2 子任务会话的视图（E26）

`DelegationTaskView` 收到子任务 ID，调用 `openTask` 得到 `sessionKey`，然后摆放 `session-base` 的记录区、提问授权、队列、输入框。插槽用子会话所属的 feature 登记的那一套。

- 页面由 `apps/desktop` 登记：`/delegations/:taskId`。标题取子任务的标题，返回按钮回到主会话的页面：`task.parent.kind` 为 `agentconversation` 时去 `/conversations/:id`，为 `agent` 时去 `/agents/:agentId/chats/:id`（`agentId` 来自 `task.parent.agentId`）。
- 不管子任务派给了原生 provider 还是智能体，都是这一个视图。
- 用户在这里可以直接和 worker 说话，回答它的提问和授权。这些走 `session-base` 的操作，也就是子会话自己的接口。
- 按授权自动放行的授权记录下面显示“按授权放行”（`interactionNote` 插槽，数据来自 `grantUse`）。用户自己点的不显示。
- 子任务会话的队列被暂停时照常显示暂停条和“继续”。主会话再给它发消息时 daemon 会顺带恢复（daemon 子方案 9.2），界面不用做什么。
- 这个视图里不提供删除和归档：子任务会话只随主会话删除。

和现在相比的变化：现在点卡片进入的是完整的对话页面，带工作区面板、分叉、旁支。新的视图没有这些。见 §11。

### 7.3 会话列表上的标记（F2）

| 标记             | 来源                                                                          | 显示                                                                                                       |
| ---------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| 运行中的子任务数 | `summary(parent).running`                                                     | 和后台任务数合在一起，位置不变。也算进列表分组的“进行中”（`isWorking`），替代现在的 `runningDelegations`   |
| 等你确认         | `summary(parent).waiting > 0`（子任务在等用户授权或回答；等主会话回答的不算） | 列表行上一个标记。它和这个对话自己的“有待处理的提问授权”用同一种样式，用户不需要区分是主会话还是子任务在等 |

智能体的对话列表用同样的两个标记。

### 7.4 智能体聊天页面

| 位置         | 内容                                                                                                                                                                 |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 智能体详情页 | 增加“对话”区域：这个智能体的对话列表，按最近更新排序，可以改名、归档、删除。“发起对话”按钮启用（由 app 传入 `onStartConversation`）                                  |
| 新对话面板   | 选工作目录，写第一条消息。发出时创建会话，然后进入聊天页面                                                                                                           |
| 聊天页面     | `/agents/:agentId/chats/:sessionId`。头部是智能体的头像和名字、对话标题；主体是 `session-base` 的记录区、提问授权、队列、输入框；输入框上方有 `DelegationRunningBar` |

页面登记在 `apps/desktop/src/renderer/ui-configuration/registrations/agent/`，和现有的智能体页面放在一起。

### 7.5 @ 选 worker（E28）

1. 在可以派子任务的主会话里（普通会话的主对话、智能体聊天），输入 @ 打开引用菜单。菜单里多一个分类“派给”，选项来自 `IDelegationBaseService.targets`：智能体和原生 provider。
2. 选中后，文字里插入 `@名字`，同时 `addMention(composerKey, target)`。
3. 发送时，`takeMentions(composerKey, text)` 返回文字里仍然出现的那些对象，放进 `SubmitItem.mentions`。
4. daemon 在这条消息发出时，把“提到了谁、类型和 ID”写进只给模型的内容。模型按 ID 调用 `delegation_create`。

用户不用 @、直接写名字也可以，这时模型用 `delegation_targets` 工具自己找。

子任务会话的视图里不提供这个分类：子任务不能再派子任务。

## 8. 容易混淆的几条规则

| 问题                                            | 规则                                                                                                                                 |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| 卡片的状态从哪来                                | 只从 `delegation-base`。主会话记录里条目的 `status` 不用                                                                             |
| 卡片上回答和进入子任务后回答有什么不同          | 卡片上走委派的接口；子任务会话里走子会话自己的接口。结果一样，先到的生效                                                             |
| 谁打开子任务的 `session-base` 实例              | `delegation-base`。key 是 `delegation:<子任务 ID>`，不和对话页面的 `conversation:<对话 ID>` 共用                                     |
| feature 的视图能不能用 `delegation-base` 的服务 | 不能。和 `session-base` 一样，feature 的视图只引用 `@batonai/delegation-base/views`；feature 的服务可以依赖 `IDelegationBaseService` |
| `delegation-base` 能不能直接调数据服务          | 可以调 `IDelegationDataService`。子任务的数据只有一个来源，和调用方无关。会话的读写仍然只经过登记进来的 `ISessionSource`             |
| 插槽里能不能传业务数据                          | 不能。插槽只收 `sessionKey` 和位置 ID，自己取服务（§7.12 现有规则）                                                                  |

## 9. 要改的规则、检查和文档

| 位置                              | 改什么                                                                                                                                                                                                                                                                                                                                                                                                     |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/architecture.md` §7.10      | 依赖链加上 `delegation-base`，写明它依赖什么、公开什么、谁可以引用                                                                                                                                                                                                                                                                                                                                         |
| `docs/architecture.md` §7.12      | 会话视图和插槽：输入框的插槽和处理函数；`delegation-base` 的视图                                                                                                                                                                                                                                                                                                                                           |
| `AGENTS.md`                       | 前端分层从六层改成七层；模块索引里增加三个服务（`make gen-index`）                                                                                                                                                                                                                                                                                                                                         |
| `scripts/arch/frontend-rules.mjs` | 新规则：`delegation-base` 的层放在 `session-base` 和 feature 之间（`commonLayers`、依赖表里加一层）；它对 `@batonai/data-service` 只能引用数据类型和 `IDelegationDataService`（照 TS-SESSION-01 的写法）；它的服务可以引用 `@batonai/session-base`，它的视图可以引用 `@batonai/session-base/views`（`DelegationTaskView` 要摆放会话视图）；feature 的视图只能引用它的 `/views`；`/register` 只由 apps 引用 |
| `design.md`                       | 共享组合里卡片的新状态和卡片内回答；智能体聊天页面复用对话页面的组合                                                                                                                                                                                                                                                                                                                                       |
| `packages/ui` 的 Storybook        | 卡片各状态的示例；紧凑样式；等名额的提示                                                                                                                                                                                                                                                                                                                                                                   |

改完运行 `pnpm test:boundaries`。

## 10. 实施步骤和验证

步骤见总览 §8。前端涉及 1d、2、3、4。

| 步骤 | 内容                                                                                                                                                                                                  | 验证                                                                                                                                                                                                                                       |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1d   | 输入框的公共部分挪进 `session-base`，普通会话 feature 改用它。行为不变                                                                                                                                | 现有输入框的测试全部通过；无界面启动测试；草稿、附件、编辑排队消息、新对话的第一条消息各手动走一遍                                                                                                                                         |
| 2    | `delegation-data`、`delegation-base`（状态、卡片、列表标记、提示条、子任务会话视图）、`agent-session-data`、智能体会话的数据来源；排队列表隐藏系统消息；删掉旧的卡片代码。和 daemon 阶段 2 同一次合并 | 服务和模型的测试：推送更新状态、汇总重算、重连后重读、`openTask` 按类型取数据来源。`verify-ui`：卡片各状态的截图。派给 provider 和智能体各走一遍；停止主会话的一轮后卡片仍是进行中；进入子任务会话停掉任务后，卡片变成已中断、主会话被唤醒 |
| 3    | 卡片上的回答和授权；列表的“等你确认”                                                                                                                                                                  | 模型的测试；`verify-ui`；worker 提问和授权各走一遍；按授权放行后卡片显示次数、子任务会话里的记录有标注                                                                                                                                     |
| 4    | 智能体的对话列表、新对话面板、聊天页面；@ 的“派给”分类和 `mentions`                                                                                                                                   | 模型的测试；智能体聊天里派一个子任务，走完唤醒                                                                                                                                                                                             |

每一步改完 TS 后运行 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm test:boundaries`。

## 11. 实施时要确认的事

| 事项                             | 说明                                                                                                                                                                             |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 子任务会话的视图比现在少的东西   | 现在子对话是完整的对话页面，有工作区面板、分叉、旁支。新视图只有记录区、提问授权、队列、输入框。文件改动的展示靠 feature 登记的 `fileChanges` 插槽保留。确认去掉的这几样可以接受 |
| 输入框的草稿                     | 6.3。智能体聊天和子任务会话视图的草稿存在哪里：新建数据服务，还是不保存                                                                                                          |
| 新对话面板的目录选择             | 7.4。现有的目录选择器在普通会话 feature 的视图里（`views/project-picker/`），feature 之间不能引用视图。要么下沉到 `packages/ui`，要么智能体 feature 自己写一个                   |
| 等名额的提示会不会误报           | 6.4。归档的对话也满足“空闲、没暂停、有记录”，但它是只读的，不显示排队区；归档智能体的会话同理（回调返回“先不发”）。确认没有别的情况                                              |
| `delegation-base` 这一层的脚手架 | `pnpm new:feature` 生成的是 feature。`session-base` 当时怎么建的，照着建                                                                                                         |

review 时已核对、不再需要确认的：暂停条在没有可见项时照常显示（6.4）；智能体会话的推送主题和载荷（6.1，缺 `from_seq`、`to_seq`，由 daemon 补）。
