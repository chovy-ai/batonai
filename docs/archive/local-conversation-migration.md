# 桌面本机会话迁移方案

在 `agent-conversation` feature 交付完整的本机会话页面。以截图红框的布局和 `chovy-ai/multica` 远端 `main` 的 `6503e9f55` 为交互参照。先在 `packages/ui` 落地可复用组件，再接入当前 daemon 契约。缺少契约的能力以本文的缺口表跟踪，待真实接通后验收。[源版本](https://github.com/chovy-ai/multica/commit/6503e9f55ef77889cfd8d793db17115035480835) · [BatonAI 会话架构](architecture.md#99-agent-对话的前端2026-11-21-确认)

## 实施基线

实施工作树基于 BatonAI `origin/main` 的 `74443db`，使用 `ProviderService` 探测本地 Provider 和模型目录。`AgentConversationService` 的 proto 与事件契约沿用阶段 16 之前的形状。daemon 由 `platform/agentrun` 持有运行会话、轮次、消息、事件和交互，`biz/agentconversation` 持有对话、提交队列、标题、列表与推送。renderer 和桌面路由使用公开的 `conversationId`，底层 `session_id` 与 provider 运行句柄由 daemon 管理。后续分叉的历史复制归 `agentrun`，Side 的业务关系和提交队列归 `biz/agentconversation`。新增会话能力通过公开 RPC 和类型化 data-service 接入。[阶段 16 架构](architecture.md#9324-session-基础能力platformagentrun2026-11-21-确认) · [会话 proto](../proto/batonai/daemon/v1/agent_conversation.proto)

迁移 `0004` 会重建旧版对话表并重置列表游标。开发和验收使用隔离 daemon 数据目录。需验证旧开发库迁移的场景使用副本，并覆盖已保存标签引用旧会话 ID 时可返回列表的空态。[阶段 16 数据库迁移](../daemon/internal/platform/store/migrations/0004_agent_session.sql)

## 页面范围

| 区域         | 目标行为                                                                                                                   |
| ------------ | -------------------------------------------------------------------------------------------------------------------------- |
| 左侧本机会话 | 搜索、新建、更多操作、会话摘要、目录分组、折叠与加载更多。普通点击在当前标签打开会话，显式「在新标签打开」走桌面标签管理。 |
| 详情页头     | 标题、工作目录、设置和右侧工作区开关。                                                                                     |
| 对话记录     | 用户消息、助手回复、工具结果、工作过程、授权、提问与失败提示。支持历史加载、折叠、回合定位和回到底部。                     |
| 底部输入区   | 固定在内容列底部，支持草稿、附件、引用、权限、Provider、模型、发送、停止和队列交互。首发成功后原标签转为正式会话。         |
| 右侧工作区   | 默认收起，通过页头打开。文件、Diff、预览和子会话按对应能力接入。回合定位属于对话记录区。                                   |

红框整体对应 `ConversationPage`。桌面应用外框提供全局导航和应用标签。界面使用 BatonAI 的共享样式、控件、图标及语义 token。会话跨设备、跨工作区与任务入口的依赖参见现有范围约定。[源页面及列表](https://github.com/chovy-ai/multica/blob/6503e9f55ef77889cfd8d793db17115035480835/apps/desktop/src/renderer/src/pages/local-conversation-flow.tsx) · [源右侧工作区](https://github.com/chovy-ai/multica/blob/6503e9f55ef77889cfd8d793db17115035480835/apps/desktop/src/renderer/src/pages/local-side-workspace.tsx) · [BatonAI 共享组合](../design.md#共享组合) · [前端范围约定](architecture.md#9916-chovy-multica-有这里不迁的)

本机红框范围按源端的可操作行为验收。共享 UI 用 Storybook 示例覆盖交互，桌面功能以真实契约为准。跨设备、跨工作区和云端任务关系按现有架构决策处理。[能力缺口](#需要登记的能力缺口)

## 源端概念和落地位置

| 源端概念                          | BatonAI 落点                                                                                                            |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Local Conversation 页面和会话导航 | `ConversationPage` 与桌面会话注册，应用级路由由 `UiConfigurationService` 管理。                                         |
| 本地会话客户端和推送状态          | `IAgentConversationService` 及列表、对话、操作 manager。沿用 BatonAI 的 `AgentConversationService` RPC、已有事件和 ID。 |
| Prompt、消息、回合目录            | `ComposerService`、`ConversationTranscript` 与共享回合定位。定位覆盖已加载回合。                                        |
| Side Workspace                    | `DetailLayout` 的资源面板，由 `ConversationSidePanel` 渲染当前记录所含附件和 Diff。                                     |
| 源端 UI 组件和样式                | 使用 `@batonai/ui` 的共享组合、公共图标、语义 token。样式由 desktop renderer 入口统一引入。                             |

## 目录与职责

### 共享 UI

桌面与 feature 使用 `@batonai/ui` 的公开入口。通用组件用 props 表达数据、状态和动作。现有分栏、详情布局、搜索、记录和输入组件先组合使用。列表双行布局等缺口在共享 UI 中补齐，并配套 Storybook 和组件测试。[组件公开入口](../packages/ui/src/components.ts) · [输入区方案](message-composer-plan.md)

会话图片使用公开的 `Image`。Markdown 链接沿用共享记录组件的链接策略。Side 展示已加载的附件与文件改动，普通附件显示文件名。`ConversationMarkdown` 保留现有 URL 校验、HTML 与 Markdown 图片限制，工作区文件和资源引用由 feature 分派到 Side 或桌面导航。现有 `fileUrl()` 生成带访问键的 daemon HTTPS 地址，生产 renderer 的 `img-src` 目前只允许同源和 `data:`。首批图片由 `file-data` 提供按文件 ID 的受控读取，infra 增加可取消的认证二进制读取，沿用 daemon 文件路径、访问键、CORS 和 TLS。`file-data` 校验类型和大小后返回 Blob，feature 管理短期对象 URL 并通过对外服务提供渲染值。桌面 CSP 的图片来源补 `blob:`，资源移除或最后一个消费者释放时回收 URL。验收使用生产 `app://batonai` 环境的真实历史图片和附件，PDF 与网页预览另走各自的宿主能力。[共享组件规范](../design.md) · [文件路径实现](../packages/data-service/src/file-data/impl/file-data-service.ts) · [生产 renderer CSP](../apps/desktop/src/renderer/index.html)

Storybook 整页示例使用 `packages/ui` 的共享组件和受控样例数据。生产 feature 和桌面注册方的组装由 Electron 验收，共享组件行为由 UI 单测和浏览器用例覆盖。目录迁到 `conversation-transcript/` 时一起更新公开导出、组件测试和示例引用。[共享 UI 设计](../design.md#共享组合) · [组件边界检查](../scripts/arch/frontend-rules.mjs)

```text
packages/ui/
├── src/
│   ├── components.ts
│   ├── icons.ts
│   ├── styles.css
│   └── components/
│       ├── resizable/                         # 列表分栏
│       ├── detail-layout/                     # 页头和可展开侧栏
│       ├── command-dialog/                    # 搜索弹窗
│       ├── image/                             # 共享图片
│       ├── link/                              # 共享链接
│       ├── conversation-list-item/            # 可复用双行列表项
│       ├── conversation-split-layout/         # 可调分栏与窄屏切换
│       ├── agent-conversation/
│       │   └── conversation-layout.tsx        # 记录滚动和输入区停靠
│       ├── conversation-transcript/
│       │   ├── conversation-viewport.tsx      # 虚拟滚动与位置恢复
│       │   ├── conversation-turn-navigator.tsx
│       │   ├── conversation-message.tsx
│       │   ├── conversation-markdown.tsx
│       │   ├── conversation-work-toggle.tsx
│       │   └── conversation-tool-group.tsx
│       ├── message-composer/                   # 通用输入区外壳
│       └── conversation-composer/              # 附件、候选、选择器与用量
└── stories/
    ├── local-conversation.stories.tsx          # 整页布局与交互示例
    ├── message-composer.stories.tsx
    └── conversation/
```

### 会话 feature

`ConversationPage` 根据当前路由组合左栏和详情，并显示空态、正式会话或新建草稿。业务组件按 ID 使用 `IAgentConversationService` 读取只读 model。`ListManager` 管列表同步，`ConversationManager` 管会话快照与补读，`ConversationCommandManager` 管提交及命令，内部 `IComposerService` 管草稿、设置和附件。回合通过 `project-turn-rows.ts` 投影给 `ConversationTranscript`。[服务契约](../packages/features/agent-conversation/src/agent-conversation/agent-conversation.interface.ts) · [源会话客户端](https://github.com/chovy-ai/multica/tree/6503e9f55ef77889cfd8d793db17115035480835/packages/conversation-client)

```text
packages/features/agent-conversation/src/
├── index.ts                                   # 服务公开入口
├── register.ts                                # 服务和模块 Job 登记
├── agent-conversation/
│   ├── agent-conversation.interface.ts
│   └── impl/
│       ├── agent-conversation-service.ts
│       ├── start-conversation-list-job.ts
│       ├── load-agent-catalog-job.ts
│       ├── list-manager.ts
│       ├── conversation-manager.ts
│       ├── conversation-command-manager.ts
│       ├── retention-manager.ts
│       ├── new-conversation-manager.ts
│       ├── agent-catalog-manager.ts
│       ├── conversation-image-manager.ts
│       ├── apply-event.ts
│       ├── project-turn-rows.ts
│       └── *-model.ts、*.test.ts
├── composer/
│   ├── composer.interface.ts
│   └── impl/
│       ├── composer-service.ts
│       ├── composer-model.ts
│       └── composer-service.test.ts
├── common/
├── test-support/
└── views/
    ├── index.ts                                # 页面公开入口
    ├── conversation-page.tsx                   # 左栏与详情的页面布局
    ├── conversation-view-state.ts              # 标签内显示状态
    ├── conversation-presentation.ts            # 会话展示文案
    ├── list/
    │   ├── conversation-list.tsx
    │   ├── conversation-list-group.tsx
    │   └── conversation-list-row.tsx
    ├── detail/
    │   ├── conversation-detail.tsx
    │   └── new-conversation-panel.tsx
    ├── transcript/
    │   ├── conversation-transcript.tsx
    │   ├── conversation-turn-panel.tsx
    │   ├── conversation-image.tsx
    │   ├── conversation-tool-entry.tsx
    │   └── conversation-pending-messages.tsx
    ├── composer/
    │   ├── agent-message-composer.tsx
    │   ├── conversation-composer-options.ts
    │   └── conversation-queue.tsx
    ├── interaction/
    │   ├── conversation-interaction.tsx
    │   ├── conversation-questions.tsx
    │   └── conversation-question-field.tsx
    └── side/
        └── conversation-side-panel.tsx
```

### 桌面注册与路由

`ui-configuration` 为每个应用标签持有一个 React Router。`/conversations`、`/conversations/:conversationId` 和 `/conversations/new/:draftKey` 通过同一个 `conversation-route.tsx` 提供给 feature。路由注册方负责会话持有、标签标题和草稿路由的替换。标签恢复由 `ui-configuration` 执行。已保存的标签作用域和草稿路由在 renderer 重启后继续使用原草稿键。[当前桌面注册](../apps/desktop/src/renderer/ui-configuration/registrations/agent-conversation/register.ts) · [标签路由实现](../apps/desktop/src/renderer/ui-configuration/impl/tab-router.ts)

| 路由                             | 页面选择             | 生命周期                                                                 |
| -------------------------------- | -------------------- | ------------------------------------------------------------------------ |
| `/conversations`                 | 会话列表和未选中空态 | 保存和恢复。                                                             |
| `/conversations/:conversationId` | 正式会话详情         | 当前路由持有该会话，切到后台标签继续持有。离开路由或关闭标签时释放。     |
| `/conversations/new/:draftKey`   | 新建草稿             | 草稿输入归 feature，后台切换和应用重启后恢复。显式关闭标签释放对应草稿。 |

适配器把路由参数映射为页面选择值，提供在当前标签选择、打开新标签和打开草稿的导航回调。普通选择更新当前路由，显式新标签操作复用已有目标标签。详情只在列表删除记录或 `StatusCode.conversationNotFound`（`201001`）确认后进入可返回列表的空态。连接和校验失败继续显示可重试详情，鉴权失败按连接恢复流程处理。[页面注册契约](../apps/desktop/src/renderer/ui-configuration/ui-configuration.interface.ts) · [状态码](status-codes.md)

草稿归属与当前路由持有分开。通用标签服务提供按 `tabId` 注册资源并在标签关闭时释放的契约。桌面对话注册方在创建草稿标签时绑定 `tabId` 与 `draftKey`，在标签结束时通知 feature，feature 只管理 `draftKey`、草稿和命令。离开草稿路由时保留草稿。关闭标签释放 UI 持有，已发出的命令继续结算，明确丢弃用在未发送的草稿。创建成功事件按 `draftKey` 找到所属标签。目标仍在草稿路由时原位替换，即使已有同一正式会话的其他标签。标签已切走时维持当前页面。已消费草稿的历史项指向正式会话，已丢弃草稿的历史项回到列表，保存标签时保留对话草稿路由和稳定标签标识。[当前路由持有](../apps/desktop/src/renderer/ui-configuration/impl/tab-router.ts) · [当前标签替换](../apps/desktop/src/renderer/ui-configuration/impl/ui-configuration-service.ts) · [当前草稿释放](../packages/features/agent-conversation/src/agent-conversation/impl/new-conversation-manager.ts)

切换应用标签会卸载当前 `RouterProvider`。注册方提供不透明的页面作用域给 feature。分组展开、归档筛选和分栏宽度按标签作用域保存，滚动位置与 Side 开关再按 `conversationId` 隔离。搜索词保留在本轮打开的搜索面板内。页面卸载时解绑本轮视图资源，重新挂载时恢复该作用域的展示状态。桌面标签实际关闭后再回收该作用域，视图局部状态用于本次挂载内的交互。[当前页面容器](../apps/desktop/src/renderer/ui-configuration/views/page-container.tsx)

```text
apps/desktop/src/renderer/
├── src.ts                                     # 实例化并启动 AppStartup
├── services.ts                                # 桌面服务和模块贡献的组合根
├── app.tsx                                    # 应用外框
├── startup/
│   ├── index.ts
│   ├── startup-view.ts
│   ├── render-app.tsx
│   ├── startup-error.tsx
│   └── impl/
│       ├── app-startup.ts
│       ├── app-startup-jobs.ts
│       ├── app-startup.test.ts
│       └── jobs/
│           ├── initialize-ui-configuration-job.ts
│           ├── restore-tabs-job.ts
│           ├── bind-native-navigation-job.ts
│           └── app-render-job.ts
└── ui-configuration/
    ├── ui-configuration.interface.ts
    ├── impl/
    │   ├── ui-configuration-service.ts
    │   ├── tab-router.ts
    │   └── tab-storage.ts
    ├── views/
    │   ├── page-container.tsx
    │   └── registered-page.tsx
    └── registrations/
        └── agent-conversation/
            ├── register.ts
            ├── conversation-routes.ts
            ├── conversation-route.tsx
            └── conversation-navigation-job.ts
```

## 启动编排

`AppStartup` 创建服务容器，向 `LifecycleService` 登记 `services.ts` 汇总的 Job，注入主界面渲染回调并调用 `boot()`。`LifecycleService` 推进阶段并公布状态。`JobScheduler` 创建和执行 Job、等待当前阶段需要等待的操作、记录失败与耗时、释放 Job。**每个 Job 只触发一个动作**，具体逻辑通过服务或渲染适配器执行。[启动架构](architecture.md#711-渲染进程的启动流程lifecycle--job2026-11-18-确认) · [当前 AppStartup](../apps/desktop/src/renderer/startup/impl/app-startup.ts)

| 阶段       | Job                            | 单一职责                                                                    |
| ---------- | ------------------------------ | --------------------------------------------------------------------------- |
| `Starting` | `InitializeUiConfigurationJob` | 调用 `UiConfigurationService.initialize()`，建立注册页面和路由。            |
| `Ready`    | `RestoreTabsJob`               | 调用 `UiConfigurationService.restoreTabs()`，恢复已保存的标签。             |
| `Ready`    | `BindNativeNavigationJob`      | 绑定桌面导航事件，把目标路径交给 `UiConfigurationService`，释放时取消绑定。 |
| `Ready`    | `StartConversationListJob`     | 由 feature 登记，启动会话列表订阅及首次读取。                               |
| `Ready`    | `LoadAgentCatalogJob`          | 由 feature 登记，启动 Provider 列表读取。                                   |
| `Ready`    | `ConversationNavigationJob`    | 由桌面会话注册方登记，收到首次创建事件后将原草稿路由替换为正式会话路由。    |
| `Render`   | `AppRenderJob`                 | 调用传入的 `render()`，发出主 `App` 的 React 挂载请求。                     |

同阶段 Job 可并发，依赖由阶段顺序或服务契约保证。preload 可能在绑定时同步回放路径，`UiConfigurationService` 负责先确保标签已恢复，再打开目标路径。会话列表和 Provider 的读取在 `Ready` 启动，进度和可重试错误写入各自 model，主界面在 `Render` 挂载。[preload 回放](../apps/desktop/src/preload/index.ts) · [当前 feature 启动](../packages/features/agent-conversation/src/agent-conversation/impl/agent-conversation-service.ts)

`services.ts` 组合 infra、应用和 feature 的登记。静态 Job 由所属包或桌面注册方管理。`AppRenderJob` 由 `AppStartup` 注入本轮容器的渲染回调，无界面启动测试使用同一套编排。配置注册失败进入启动失败状态，列表、模型目录和内容读取的错误归各自模型并提供重试。重试启动时解绑旧渲染和事件订阅，再登记新容器。[启动编排实现](../apps/desktop/src/renderer/startup/impl/app-startup.ts)

infra transport 在 `Starting` 完成必需的初始化，stream 连接由 `Ready` 发起。列表等待订阅确认的逻辑在 `ListManager`。拆分后的列表和 Provider Job 分别调用 `IAgentConversationService` 的类型化启动方法，内部 manager 的创建和释放归 feature。验证 transport 已就绪而 stream 连接延迟时仍请求挂载主界面，启动重试时旧 Job 和监听全部释放。[infra Job 登记](../packages/infra/src/register.ts) · [列表 Job](../packages/features/agent-conversation/src/agent-conversation/impl/start-conversation-list-job.ts) · [Provider Job](../packages/features/agent-conversation/src/agent-conversation/impl/load-agent-catalog-job.ts)

## 渲染进程领域模型

`tabId` 标识桌面标签，`conversationId` 标识 daemon 已创建的会话，`draftKey` 标识 renderer 中的新建草稿。标签通过路由参数引用会话或草稿。`ConversationPage` 从 `IAgentConversationService` 读取只读模型，业务写入由所属 service 或 manager 执行。[标签契约](../apps/desktop/src/renderer/ui-configuration/ui-configuration.interface.ts) · [会话模型契约](../packages/features/agent-conversation/src/agent-conversation/agent-conversation.interface.ts) · [输入模型契约](../packages/features/agent-conversation/src/composer/composer.interface.ts)

| 状态归属                                                     | 标识或作用域                   | 持有的状态与更新方                                                                                                                      |
| ------------------------------------------------------------ | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| `UIConfigurationModel`、`TabRouter`                          | `tabId`                        | `UiConfigurationService` 管导航、活动标签与标签恢复。各 `TabRouter` 持有当前路径、前进后退历史和路由的持有句柄。                        |
| `ConversationListModel`                                      | `conversationId`、`listSeq`    | `ListManager` 合并标题、目录、归档、运行状态、最近消息和删除记录。左栏、详情页头和标签标题共用摘要。                                    |
| `ConversationModel`                                          | `conversationId`、`seq`        | `ConversationManager` 按会话同步回合、消息、工具条目、交互、提交及队列。`ConversationCommandManager` 管发送中记录、操作错误和响应对账。 |
| `TurnModel`、`MessageModel`、`ItemModel`、`InteractionModel` | 回合或各条目的 ID              | `TurnModel.rows` 通过 `projectTurnRows` 派生对话记录行。流式内容追加到条目的 `text` 或 `output`，界面按 ID 观察对应条目。               |
| `NewConversationModel`                                       | `draftKey`                     | `NewConversationManager` 管新建时选中的 Provider、目录、创建进度及错误。                                                                |
| `ComposerModel`                                              | `draftKey` 或 `conversationId` | 内部 `ComposerService` 管文本、附件状态和进度、路径引用、当前设置与尚待生效的 `dirty` 覆盖。                                            |
| `AgentCatalogModel`                                          | Provider                       | `AgentCatalogManager` 管 Provider 可用性、模型目录及各自的加载状态。                                                                    |
| 页面交互状态                                                 | 当前标签或会话页面             | 搜索词、分组折叠、分栏宽度、滚动锚点、Side 开合与选中项由视图持有，需要跨挂载恢复的布局偏好由页面按相应作用域保存。                     |

### 关键状态流

1. **打开、切换和关闭。** 会话路由通过 `open(conversationId)` 获取持有句柄。同一会话共用一个 `ConversationManager`，后台标签保留各自的句柄。最后一个句柄释放时停止订阅，内容进入 LRU。重新打开先校准权威快照。[持有实现](../packages/features/agent-conversation/src/agent-conversation/impl/retention-manager.ts)
2. **草稿首发。** 提交意图产生时捕获 Provider、目录、设置、文本和附件快照。`CreateConversation` 确认后立即记录 `conversationId`，持有会话并依据明确的初始同步结果决定是否继续。以该 ID 继续同步和首条提交，导航替换根据原草稿的当前路由执行。保留正式会话输入区已有的输入和附件。[草稿首发实现](../packages/features/agent-conversation/src/agent-conversation/impl/new-conversation-manager.ts) · [当前输入迁移](../packages/features/agent-conversation/src/composer/impl/composer-service.ts)
3. **快照、推送和历史。** 先订阅再读取快照。按 `seq` 合并实时事件，发现缺口时补读并归并暂存事件。历史分页合并旧回合并保留实时游标。正式消息匹配 `messageId` 或 `submissionId` 后清除对应本地发送状态，排队受理则交由队列展示。[同步设计](architecture.md#999-同步一个对话) · [事件合并实现](../packages/features/agent-conversation/src/agent-conversation/impl/apply-event.ts)

### 发送与恢复状态

| 场景               | 状态变化及界面反馈                                                                                                                                                                                  |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 新建未提交         | 允许编辑文本、附件、Provider 和目录。开始首发时捕获本次配置和发送内容，并锁定同一草稿的创建。创建明确失败后恢复编辑。                                                                               |
| 创建已成功         | 固定正式 `conversationId`。订阅未确认、首个快照失败或初始同步仍未就绪时保留首发快照，用户只重试该 ID 的同步。可提交时使用冻结的内容。正式会话已有输入或上传时保留它们，首条发送和导航回调各自结算。 |
| 请求明确失败       | 保留对应提交内容与错误，用户重试明确失败的步骤。                                                                                                                                                    |
| 请求结果未知       | 创建与普通提交保留原始内容和 `client_request_id`，可用原请求核对并继续。引导仍显示待确认，等待运行时提供同等查证能力。                                                                              |
| 推送先到或队列更新 | 以 `client_request_id`、`messageId`、`submissionId` 对账并归并已提交消息。队列以 `revision` 合并。引导遇 `agentNoRunningTurn` 时按现有契约转为普通提交。                                            |

命令执行期间持有短期操作资源。页面切换或 LRU 淘汰按命令生命周期处理，已发出的命令结算后释放操作持有。命令层在当前 renderer 内保留需要用户处理的已确认失败或结果未知记录，对话重新打开时可以查看。记录的保存独立于会话订阅持有，结果确认并被处理后清理记录。首批输入与发送恢复以当前 renderer 生命周期为界，草稿跨重启持久化按业务 data-service 和 infra 存储边界另列交付，应用持久化负责标签历史和展示偏好。[现有持有实现](../packages/features/agent-conversation/src/agent-conversation/impl/retention-manager.ts) · [前端分层](architecture.md#710-前端分层infradata-servicefeatures2026-11-18-确认)

快照、补读和实时事件由同一个 `ConversationManager` 合并。异步结果先校验持有代次，再判断写入时的实体新旧。历史请求晚到时保留已完成轮次和已解决交互，缺少足够版本信息时重读权威记录。队列版本冲突时刷新，按当前 `submissionId`、队列和操作意图复核。移除目标已不存在视为完成，重排或立即发送的目标已变时提示用户重新确认。[当前命令管理](../packages/features/agent-conversation/src/agent-conversation/impl/conversation-command-manager.ts) · [当前同步实现](../packages/features/agent-conversation/src/agent-conversation/impl/conversation-manager.ts)

### 进阶能力的模型归属

| 能力                     | renderer 扩展                                                                      | 契约前提                                                                           |
| ------------------------ | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| 提交恢复与队列           | 命令层记录稳定的请求标识、受理核对状态和队列操作目标。                             | daemon 对创建和提交提供原请求去重，队列修改带权威版本。                            |
| 交互回复恢复             | 按 `interactionId` 追踪回复中、结果未知和已解决，收到事件或补读后确认结果。        | `AnswerInteraction` 及对应交互事件或快照，补齐超时后查证与重试语义。               |
| 后台完成与已读           | 列表展示未读，视口将焦点窗口内可见的具体回复交给服务确认。                         | 摘要保留完成和已读位置，`MarkCompletionRead` 校验回合 ID 与完成序号并单调推进。    |
| 回合导航、分叉和编辑重试 | 会话导航保存目录和定位窗口。分叉及编辑重试由命令管理追踪来源回合、操作进度和结果。 | 回合目录及定位查询、分叉和编辑重试操作，以及历史修订和恢复语义。                   |
| Side 与资源              | 按会话还原开关和目录位置，打开真实子目录、文本和图片，展示记录里的附件与 Diff。    | 已验证按会话恢复的独立目录、文件、网页、旁支和变更标签，以及历史资源的分页和修订。 |

## 数据接入与 daemon 缺口

会话请求归 `agent-conversation-data`，Provider 和模型归 `agent-data`，附件归 `file-data`。data-service 承接 Connect 请求、事件校验及字段映射。列表、历史、同步、发送、已支持的交互与队列操作遵循现有请求字段、状态枚举、错误码、鉴权、事件序号和队列版本契约。[会话数据服务](../packages/data-service/src/agent-conversation-data/agent-conversation-data.interface.ts) · [会话 proto](../proto/batonai/daemon/v1/agent_conversation.proto) · [Agent proto](../proto/batonai/daemon/v1/agent.proto) · [文件 proto](../proto/batonai/daemon/v1/file.proto)

运行类错误使用 `agentrun` 的 `202` 段。引导返回 `agentNoRunningTurn`（`202011`）时改走普通提交。并发上限与中断分别跟随 `202012`、`202013`。daemon 重启以 `202014` 标记中断回合和暂停的非空队列，普通 `queuePaused` 对应 `201040`。状态展示读取 `StatusCode` 与正式回合、队列状态。[状态码](status-codes.md) · [引导回退实现](../packages/features/agent-conversation/src/agent-conversation/impl/conversation-command-manager.ts)

`detached` 可能只更新数据库中的交互，事件序号也可能保持原值。缓存会话重新打开或活动会话重新连上 stream 时，调度一次权威校准。校准读取会话快照，并向 daemon 补查已经加载、仍显示待处理交互的旧回合。校准期间暂存同会话推送，按快照游标和实体状态合并，保留本地草稿和命令状态。单连接内的普通事件缺口仍用 `ListEvents` 补读。`onResync` 只标记并调度校准，立即返回，让 transport 继续 `Resume`。当前 Electron 遇 daemon 意外退出会关闭应用，真实桌面验收覆盖整应用重启，缓存 renderer 重连通过可控连接测试验证。[daemon 恢复实现](../daemon/internal/platform/agentrun/agentrunimpl/session-callback.go) · [重启事件样例](../daemon/cmd/daemon/testdata/recovery-pushes.jsonl) · [主进程退出行为](../apps/desktop/src/main/index.ts) · [stream 恢复](../packages/infra/src/daemon-stream/impl/connection-manager.ts)

### 可用现有契约交付的行为

| 场景             | renderer 模型和验收                                                                                                                                                                                                                                               |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 会话列表         | 真实摘要、标题和最近消息搜索、归档、重命名、删除及目录选择。分组的「加载更多」展开已读取摘要，由页面保留展开数量。摘要按 `listSeq` 合并，迟到摘要不能找回已删除的会话。                                                                                           |
| 草稿与首发       | `NewConversationModel` 管目录和创建，`ComposerModel` 按草稿或会话 ID 管输入。核对切换 Provider 保留文本和目录、首条消息应用所选权限、创建失败保留草稿、重复点击仅发起一次创建。源端按作用域保存会话草稿，目标当前以内存保存，持久恢复需要补齐 renderer 存储策略。 |
| 设置偏好         | 源端持久保存全局执行权限，并按目标保存模型、推理强度和服务档位偏好。BatonAI 现有模型区分会话已确认设置和输入区的 `dirty` 覆盖。迁移时明确默认值、已保存会话设置和本次覆盖的优先级，验证切换 Provider、权限写入失败回滚、排队与引导时保留尚未生效的设置。          |
| 输入和附件       | 现有文件上传、导入、上传取消和路径引用可接通。输入法、粘贴/拖拽、长文本转附件和选择器焦点可用共享 UI 验收。引用候选的交互由共享 UI 提供，真实候选由所属数据服务提供。                                                                                             |
| 同步和历史       | `ConversationManager` 先订阅再取快照，按 `seq` 应用增量和补读。验证迟到与重复事件、历史分页与流式事件重叠、切换返回、最后一个持有释放，以及已加载回合定位。滚动锚点与跟随底部由 `ConversationTranscript` 组合共享组件实现。                                       |
| 发送、停止与交互 | 当前实现已有 `Submit`、`Steer`、`InterruptTurn` 和 `AnswerInteraction`。验收推送先于响应、打断早于回合事件、Detached 交互、提问和授权。普通发送进入提交队列，运行时显示独立的引导与停止操作。实时授权卡显示在输入区上方，提问和 detached 交互留在所属回合。       |

[源列表分页](https://github.com/chovy-ai/multica/blob/6503e9f55ef77889cfd8d793db17115035480835/apps/desktop/src/renderer/src/platform/local-conversation-pages.ts) · [源草稿验收](https://github.com/chovy-ai/multica/blob/6503e9f55ef77889cfd8d793db17115035480835/e2e/local-conversation-drafts.spec.ts) · [当前命令管理](../packages/features/agent-conversation/src/agent-conversation/impl/conversation-command-manager.ts)

### 需要登记的能力缺口

本表记录方案制定时的基线。每项交付后的行为与屏幕状态见[源端页面状态核对](#源端页面状态核对)和[后续桌面复测](#后续桌面复测)。

| 源端能力                       | 工作树中的契约差距                                                                                                                                                            | 接通后的验收                                                                                                               |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 首发、提交和结果恢复           | `CreateConversation`、`Submit` 接收稳定的 `client_request_id`。相同请求只创建或提交一次。迟到的成功事件使用同一标识归并记录。跨应用重启的在途草稿恢复、引导请求查证仍待补。   | daemon 已受理但响应丢失时，用原标识核对。已移除的提交和已删除的会话保持生命周期终态。                                      |
| 队列操作                       | `UpdateQueue` 已接恢复、移除、暂停、重排和立即发送。编辑先确认移出，再恢复输入及设置。停止时的队列保持和送往 Side 待补。                                                      | 立即发送绑定观察到的运行回合，当前回合结束后发指定项，已暂停队列的其余项继续等待。                                         |
| 回复授权或提问后结果未知       | `AnswerInteraction` 已有，renderer 当前以 `answering` 和错误表示发送过程。源端还区分响应失败与结果未知，在会话事件显示交互已解决时归并。                                      | 等待回答、结果未知和已解决可区分，过期交互和重复响应得到明确处理。                                                         |
| 目录项目、置顶和自动标题       | 默认项目、添加项目文件夹、按目录归组、置顶和按最近发出的回合排序已接。项目关联和模型生成标题待补。                                                                            | 空项目、置顶及已有会话排序跨重启一致。                                                                                     |
| 后台完成与已读                 | `MarkCompletionRead` 持久化用户实际看到的完成事件。已有历史在迁移时以最后成功完成标为已读。                                                                                   | 在后台完成时显示未读。焦点窗口内看到对应回复时推进已读，迟到回执保留更新一轮的未读。                                       |
| 跨历史窗口的回合定位           | `GetTurnNavigation` 分开返回目录条目与可选正文，支持按回合定位与向前后翻页。                                                                                                  | 25 回合孤立会话验收覆盖目录分页、定位未加载回合、双向窗口及回到最新。                                                      |
| 分叉、编辑后重试、子会话和压缩 | 当前重发复用可重试提交或失败回合的内容。`agentrun` 的 session 已有来源 ID 字段，分叉复制历史前缀仍需公开能力。Side 业务关系、编辑重试的历史修订与恢复、压缩操作仍需对应契约。 | 能验证分叉的前缀范围、父子关系、编辑重试失败后恢复和压缩后的会话状态。                                                     |
| Provider 能力、用量和引用      | 已有 Provider、模型目录和单轮 token 用量。上下文窗口、账户额度及相应运行能力需要核对返回契约。工作区引用候选缺目录与文件查询，任务、成员和智能体引用另有工作区依赖。          | Codex 与 Claude 的操作项符合实际能力，真实用量和引用能对应返回数据。                                                       |
| 资源与右侧工作区               | 附件和部分文件变更可显示。资源清单及修订、工作区文件读取、Diff 详情、子会话、受限预览待补。源端还向 daemon 上报 Side 可见性、打开标签和修订。                                 | 页内标签开关与还原使用 renderer 布局，资源与 Diff 依赖真实数据。若纳入源端 Side 工具交互，只对当前已打开的标签同步和操作。 |
| 历史导入                       | 缺源会话发现、按 Provider 分页、批次导入、取消及单项结果契约。                                                                                                                | 预览、选择、取消和部分失败有真实反馈，导入成功项在列表出现。                                                               |

新对话底部的快捷模板只预填草稿。「任务拆解」暂按源端无工作区时的行为填入纯文本 `@任务管理`。要生成原版的工作区应用引用，需要工作区应用 ID 和对应的引用协议。

完整对等还涉及三项范围决策。源端按用户、工作区和设备隔离服务及草稿，远端设备有持久快照缓存，数据库代际切换会让对应缓存失效。提交去重、设备与工作区范围、数据库代际分别受 BatonAI 当前架构约定约束。需要纳入时先确认目标行为，再登记相应协议和测试。[BatonAI 范围约定](architecture.md#9916-chovy-multica-有这里不迁的) · [源作用域服务](https://github.com/chovy-ai/multica/blob/6503e9f55ef77889cfd8d793db17115035480835/packages/conversation-client/services/conversation-service-manager.ts)

新 `main` 的助理、智能体和任意 session 续聊属于后续方向。当前会话页遵循现有 `AgentConversationService`，待这些能力有正式契约再评估目录和接入边界。[助理与智能体方向](architecture.md#9325-以后的设想助理和智能体2026-11-21只定方向)

缺口项可先用 Storybook 验收共享交互。桌面端逐项按已有 RPC、Provider 或桌面宿主提供的能力启用。创建与普通提交的稳定标识随操作结果原子记录。后续持久化草稿时继续复用同一标识。以上状态以 `codex/frontend-ui-shell` 工作树的契约为准。[协议分期](architecture.md#9321-会话协议2026-11-20-确认) · [源提交恢复](https://github.com/chovy-ai/multica/blob/6503e9f55ef77889cfd8d793db17115035480835/packages/conversation-client/services/prompt-service.ts) · [源回合导航](https://github.com/chovy-ai/multica/blob/6503e9f55ef77889cfd8d793db17115035480835/packages/conversation-client/services/conversation-navigation.ts) · [源 Side 状态](https://github.com/chovy-ai/multica/blob/6503e9f55ef77889cfd8d793db17115035480835/server/internal/localconversation/service/side_workspace.go)

## 交付与验收

1. **共享组件优先。** 在 Storybook 核对红框布局、双行摘要、折叠工作过程、回合定位、输入区停靠和右侧面板。覆盖窄宽度、键盘、长记录、空态和失败。
2. **启动与主流程。** 无界面测试验证拆分后的 Job 登记、提前到达的桌面路径、恢复后的路由和失败重试。隔离 Electron 和真实 daemon 验证会话切换、草稿保留、首条消息采用所选权限、消息流、授权提问、加载历史和断线补读。迁移期间如需回退，由注册方挂载原页面，页面共用现有会话服务及 ID。
3. **余下交互。** 按缺口表接真实契约，验证队列、引用、右侧工作区及用户主动导入。交付时按场景记录 Storybook 验收、桌面验收及待联调结果。[源端端到端用例](https://github.com/chovy-ai/multica/tree/6503e9f55ef77889cfd8d793db17115035480835/e2e)

### 交付依赖

| 工作项                 | 验收要求                                                                                         | 依赖                                    |
| ---------------------- | ------------------------------------------------------------------------------------------------ | --------------------------------------- |
| 共享 UI 和对话记录命名 | Storybook 用受控数据呈现红框布局，覆盖搜索、键盘、缩放、历史加载和附件交互。                     | 共享 UI 公开组件。                      |
| 启动与路由             | 无界面启动测试验证阶段、Job 持有与释放、同步回放的桌面路径和重试。                               | 本地路由及启动契约。                    |
| 本机会话主流程         | 隔离 Electron 中用真实 daemon 验收列表、草稿、流式、授权、附件和恢复。前端服务测试覆盖中间状态。 | 现有 RPC 和事件，重启校准通过恢复测试。 |
| 高级能力               | 每项对照缺口表落地契约、状态、界面操作和集成用例。缺契约的交互可在 Storybook 查看。              | 对应 daemon 或桌面宿主能力。            |

### 并发与恢复验收

以隔离 daemon 和 Electron profile 验证整应用重启。运行回合显示中断，非空队列显示暂停，待处理交互读到 `detached`，列表摘要体现同一次恢复的结果。保留 renderer 的重连由连接夹具验证。对 `0004` 使用开发库副本检查失效标签可返回列表，以及新建和发送可用。[隔离验证约定](architecture.md#97-面向-agent-的验证能力2026-11-19-确认)

| 重点用例                                                   | 通过标准                                                                                                             |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| 草稿路由离开再后退，或正式会话已在另一标签打开             | 草稿内容保留。首发原位转换后两个标签共享会话模型，正式 composer 中的输入和上传保留。丢弃或消费后的历史项有确定落点。 |
| 创建已返回 ID，订阅未确认或快照出错                        | 重试使用原会话 ID，首条发送捕获的内容和后续编辑独立结算。                                                            |
| 在途提交后关闭标签，再超过 LRU 容量                        | 操作按自身生命周期结算。重新打开能以正式状态或待确认记录解释结果。                                                   |
| 重连后 `seq` 未变化，旧回合交互在 daemon 已变为 `detached` | 权威校准覆盖旧回合。交互恢复期间若收到已解决事件，迟到旧页和快照保留较新的终态。                                     |
| 队列预览后另一标签已删除目标，或旧响应比新事件更晚到达     | 当前意图按最新目标校验。新的 `revision` 和顺序保留。                                                                 |
| 生产 renderer 打开历史图片，关掉页面后恢复                 | 认证读取得到真实像素，对象 URL 按持有释放，加载和失败状态正常。                                                      |

| 触发条件                                          | 通过标准                                                                     | 验证层级                           |
| ------------------------------------------------- | ---------------------------------------------------------------------------- | ---------------------------------- |
| 同一会话在两个标签被持有，关闭其中一个            | 另一个标签继续接收流式更新。最后一个句柄释放后停止该会话订阅。               | feature 服务测试、桌面验收         |
| 首发期间切到其他标签，创建成功或明确失败          | 成功时只替换对应草稿标签，当前活动标签保持选中。失败时能返回原草稿继续编辑。 | feature 服务测试、桌面验收         |
| 发送推送先于请求响应，或补读收到重复事件          | 正式消息只展示一次，本地发送状态按正式标识清除。                             | feature 服务测试                   |
| daemon 已经受理，网络中断导致 renderer 收不到响应 | 恢复后用原操作标识核对，已受理时保持单次提交。                               | daemon 回执测试、隔离桌面联调      |
| 两处同时更新队列，或后台刚完成新回合              | 队列操作校验观察到的版本。已读只推进到用户实际看到的结果。                   | daemon 回归、隔离桌面联调          |
| 历史分页、切换资源标签与流式输出同时发生          | 记录视口保持用户选择的锚点，Side 只展示对应会话的当前资源和标签。            | Storybook 交互预验收、真实契约联调 |

实施验收运行 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm test:boundaries`。共享 UI 增加 `pnpm test:browser`。桌面和隔离 daemon 通过桌面构建及 `make build-daemon build-devtools` 后验证。涉及 Go 或 proto 的后续交付按仓库对应检查执行。[自动化验证约定](../AGENTS.md) · [隔离工具](architecture.md#97-面向-agent-的验证能力2026-11-19-确认)

### 实施验证

| 检查                                                               | 结果                                                                                                                            |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm test:boundaries` | 通过。回归用例覆盖草稿历史替换、复用创建 ID、待确认提交在 LRU 淘汰后的恢复，以及游标未变时重读旧回合的 detached 交互。          |
| 桌面构建、Storybook 构建、会话相关浏览器检查                       | 通过。7 条浏览器用例覆盖宽窄布局、输入区贴底、会话切换、回合定位和长记录。                                                      |
| 隔离 Electron + daemon + Provider 夹具                             | 使用 `app://batonai` 通过列表和快照、路由切换后找回草稿、首次发送、流式回复、带认证的图片解码、搜索、授权拒绝回执与输入区贴底。 |
| 完整浏览器套件                                                     | 现有浮层测试中，丢弃确认的 Escape 焦点恢复和滚出视口的浮层关闭曾失败。Escape 用例在 `5c152fa` 基线复现。                        |
| 仍待联调                                                           | 旧数据库副本迁移和真机长会话重启场景。需要新增契约的功能按缺口表验收。                                                          |

### 源端页面状态核对

Chovy Multica 远端 `main` 已核对为 `6503e9f55`。以下记录已跑通的用户动作及其下一屏状态，组件与主题沿用 BatonAI。前文的能力缺口表记录方案制定时的基线。

| 页面状态         | 操作与可见结果                                                                                                    | 进展                                                                                       |
| ---------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| 初入与新建       | 打开首页可直接在默认目录输入，目录行新建使用该项目。支持切换 Provider、模型、推理强度和权限。                     | 已接默认目录、空项目及项目内新建。Codex 和 Claude 各自记住权限，已验证切换和重启。         |
| 列表与搜索       | 每个项目初始显示 8 条，再按 8 条展开。定位后页项目时额外显示选中会话，保留前面已展开的页数。                      | 已接实时摘要、置顶、按最近发出的回合排序、列表搜索和未读提示。                             |
| 菜单与提交失败   | 右键和更多按钮提供同一组会话操作。复制所选会话 ID。重命名失败时保留弹窗和编辑值，重试成功后关闭。                 | 已接。原标签和草稿仍可继续编辑。已验证项目从列表移除和恢复、会话分叉及导入时指定本地项目。 |
| 阅读与引用       | 在单条消息内选中文字，浮层提供复制和加入输入框。预览可展开、收起和移除。下一次发送把引用与原输入一同交给 daemon。 | 已接同会话引用、消息复制和选区旁支。旁支继承权限，历史截断在所选回合。                     |
| 运行与队列       | 运行期间可继续排队。支持折叠、暂停、恢复、取消、拖动或键盘重排、移回编辑和立即发送。                              | 已接 `Submit`、`UpdateQueue` 和原子转旁支。主动停止保留队列暂停，空队列也遵循这一状态。    |
| 历史与回合       | 旧记录可以分页或从回合目录定位，正文窗口可向前后扩展并回到最新。                                                  | 已验证 25 回合定位、原生分叉、压缩、Codex 和 Claude 历史导入及继续运行。                   |
| Side 与资源      | 按会话还原开关和目录位置，打开真实子目录、文本和图片，展示记录里的附件与 Diff。                                   | 已验证按会话恢复的独立目录、文件、网页、旁支和变更标签，以及历史资源的分页和修订。         |
| 切换、重连和重启 | 同一标签可恢复草稿。首次创建或普通提交响应丢失时，用相同请求标识重试。                                            | 已验证现有及新建草稿、首发和普通提交的跨重启恢复，以及显式模型和推理强度的记忆。           |

[源列表交互用例](https://github.com/chovy-ai/multica/blob/6503e9f55ef77889cfd8d793db17115035480835/apps/desktop/src/renderer/src/pages/local-conversation-flow.test.tsx) · [源队列与引用用例](https://github.com/chovy-ai/multica/blob/6503e9f55ef77889cfd8d793db17115035480835/e2e/local-conversation-queue.spec.ts) · [源 Side 用例](https://github.com/chovy-ai/multica/blob/6503e9f55ef77889cfd8d793db17115035480835/apps/desktop/src/renderer/src/pages/local-side-workspace.test.tsx)

本轮隔离 Electron 验收通过目录内新建、右键复制会话 ID、跨行重命名失败重试、保留本标签草稿、选区引用、带引用内容排队及写入真实 daemon 的历史记录。Provider 使用本地夹具，重命名失败通过本地 RPC 响应注入。队列出现时测量其与输入框的间距，同时断言授权按钮完整可见。Storybook 浏览器用例覆盖 390px 下的引用预览、展开、移除和编辑焦点恢复。

| 初始状态   | 隔离桌面证据                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 对话入口   | [重命名重试](../apps/desktop/out/local-conversation-frames/01-rename-retry.png) · [欢迎页转入正式会话](../apps/desktop/out/local-conversation-frames/14-welcome-to-session.png) · [目录内新建草稿](../apps/desktop/out/local-conversation-frames/15-draft-with-project.png)                                                                                                                                     |
| 引用和队列 | [选中消息](../apps/desktop/out/local-conversation-frames/02-select-transcript.png) · [引用进入草稿](../apps/desktop/out/local-conversation-frames/03-draft-quote.png) · [带引用排队](../apps/desktop/out/local-conversation-frames/04-queued-quote.png) · [暂停](../apps/desktop/out/local-conversation-frames/06-paused-queue.png) · [恢复](../apps/desktop/out/local-conversation-frames/09-resume-queue.png) |

隔离桌面实例使用真实 daemon、临时用户目录和本地 Provider 夹具，已验证右键置顶后重启并取消、拖拽和键盘重排、移回编辑并保留当前草稿、恢复后先执行指定顺序、后台完成和可见回复的已读确认、首页默认目录及空项目跨重启恢复。测试提交了首次创建请求，再向 Electron 注入响应丢失，继续操作后得到同一个会话和一条消息。旧数据库副本验证了请求回执迁移前的会话可继续读取，旧回复按最新完成位置标为已读。

| 执行帧                             | 截图                                                                                                                                                                                                                                                                         |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 置顶重排、暂停后键盘重排、移回编辑 | [置顶](../apps/desktop/out/local-conversation-frames/05-pinned-order.png) · [重排](../apps/desktop/out/local-conversation-frames/07-reordered-queue.png) · [重新编辑](../apps/desktop/out/local-conversation-frames/08-queued-message-edited.png)                            |
| 后台完成与看过回复                 | [未读](../apps/desktop/out/local-conversation-frames/10-unread-background-result.png) · [已读](../apps/desktop/out/local-conversation-frames/11-read-visible-result.png)                                                                                                     |
| 默认目录、空项目、首发结果待确认   | [欢迎页](../apps/desktop/out/local-conversation-frames/12-welcome-default-project.png) · [空项目](../apps/desktop/out/local-conversation-frames/13-empty-registered-project.png) · [首发恢复](../apps/desktop/out/local-conversation-frames/16-first-submit-recovery.png)    |
| 暂停及运行期间立即发送             | [指定项执行，其他消息仍暂停](../apps/desktop/out/local-conversation-frames/17-send-queued-now.png)                                                                                                                                                                           |
| 长历史定位                         | [目录](../apps/desktop/out/local-conversation-frames/18-long-conversation-directory.png) · [定位第 1 回合](../apps/desktop/out/local-conversation-frames/19-located-first-turn.png) · [回到最新](../apps/desktop/out/local-conversation-frames/20-return-to-latest-turn.png) |
| Side 工作目录                      | [真实目录](../apps/desktop/out/local-conversation-frames/21-side-file-directory.png) · [文本预览](../apps/desktop/out/local-conversation-frames/22-side-text-preview.png) · [图片预览](../apps/desktop/out/local-conversation-frames/23-side-image-preview.png)              |

| Side 选区、独立执行、队列原子转移 | [选区](../apps/desktop/out/local-conversation-frames/24-side-with-selected-quote.png) · [独立执行](../apps/desktop/out/local-conversation-frames/25-side-independent-turn.png) · [队列转移](../apps/desktop/out/local-conversation-frames/26-queued-message-moved-to-side.png) |
| Provider 权限范围和重启 | [Codex 权限](../apps/desktop/out/local-conversation-frames/27-codex-permission-saved.png) · [Claude 独立偏好](../apps/desktop/out/local-conversation-frames/28-independent-claude-permission.png) · [重启恢复](../apps/desktop/out/local-conversation-frames/29-permission-restored-after-restart.png) |
| 新建、已有草稿和在途提交重启 | [新建草稿](../apps/desktop/out/local-conversation-frames/30-new-draft-restored-after-restart.png) · [首次创建结果待确认](../apps/desktop/out/local-conversation-frames/31-first-request-recovered-after-restart.png) · [已有会话多行草稿](../apps/desktop/out/local-conversation-frames/32-multiline-existing-draft-restored.png) · [普通提交待确认](../apps/desktop/out/local-conversation-frames/33-existing-outbox-after-restart.png) |

桌面草稿按会话或草稿键写入当前 Electron profile，开发使用独立 profile。文字、引用、已准备好的附件及路径、待用的输入设置一并保存。开始发送时，同一条记录用持久的待确认命令接替编辑内容。测试将真实请求先交给 daemon，再丢弃 renderer 收到的响应。重启后手动核对并继续会复用原请求 ID，普通提交只有原始提交记录，首发也只创建一条会话。隐藏或离开标签会保留草稿，显式丢弃或关闭标签会清理。上传还未完成的原始文件由当前 renderer 持有，重启后重新选择。运行中引导当前回合仍使用 `Steer`，待确认时不自动重发。

| 执行帧                   | 隔离桌面证据                                                                                                                                                                                                                                                                                                                     |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 在指定回合分叉并继续     | [入口](../apps/desktop/out/local-conversation-frames/34-fork-control-beside-copy.png) · [只复制历史前缀](../apps/desktop/out/local-conversation-frames/35-fork-copies-only-selected-prefix.png) · [重启后从独立原生会话继续](../apps/desktop/out/local-conversation-frames/36-fork-continues-in-native-branch-after-restart.png) |
| 停止与原生压缩           | [空队列暂停](../apps/desktop/out/local-conversation-frames/37-stop-holds-empty-queue.png) · [历史中的压缩事件](../apps/desktop/out/local-conversation-frames/38-native-compaction-in-history.png)                                                                                                                                |
| 历史资源                 | [加载较早文件修订并查看对应 Diff](../apps/desktop/out/local-conversation-frames/39-paged-resource-and-earlier-diff.png)                                                                                                                                                                                                          |
| 两种 Provider 的历史导入 | [导入选择](../apps/desktop/out/local-conversation-frames/40-native-history-import-picker.png) · [Codex 导入记录](../apps/desktop/out/local-conversation-frames/41-codex-imported-history.png) · [Claude 导入副本继续运行](../apps/desktop/out/local-conversation-frames/42-claude-imported-copy-continues.png)                   |
| 项目移除和模型恢复       | [保留当前草稿](../apps/desktop/out/local-conversation-frames/43-hidden-project-keeps-open-draft.png) · [重启后恢复项目和模型](../apps/desktop/out/local-conversation-frames/44-project-and-model-restored-after-restart.png)                                                                                                     |
| Side 按会话保存          | [旁支草稿与文件标签](../apps/desktop/out/local-conversation-frames/45-side-tabs-preserved-around-changes.png) · [重启恢复文件与布局](../apps/desktop/out/local-conversation-frames/46-side-layout-and-file-restored.png)                                                                                                         |
| HTML 和网页              | [HTML 文件与行号](../apps/desktop/out/local-conversation-frames/47-authorized-html-and-line-reference.png) · [原生网页内容](../apps/desktop/out/local-conversation-frames/48-native-web-view.png) · [会话切换后恢复网页标签](../apps/desktop/out/local-conversation-frames/49-side-web-tab-restored.png)                         |

文件预览读取受会话工作目录约束，daemon 可识别目录的真实路径后再通过已打开的根目录读取。隔离 Electron 用例验证了编码文件名、行号、目录外文件、远程 `file:` 地址，以及 HTML 交互与宿主进程隔离。独立网页视图由桌面主进程持有。弹窗遮盖时移出可见区域，切换会话、重启和关闭时释放对应原生视图。网页与应用使用独立会话分区。

源桌面运行时的 `turn.editRetry` 和 `turn.recoverEditRetry` 返回 `unsupported`。本次已接失败提交重试、结果待确认恢复和排队项编辑，源端这两项未开放的历史改写操作不计入已交付能力。[源运行时](https://github.com/chovy-ai/multica/blob/6503e9f55ef77889cfd8d793db17115035480835/packages/tutti-agent-gui-host/src/runtime/create-multica-agent-gui-runtime.ts)

| 执行帧                | 隔离桌面证据                                                                                                                                                                                                                                                                                                                             |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 重名会话引用          | [按目录区分候选](../apps/desktop/out/local-conversation-frames/50-conversation-reference-matches.png) · [保留可编辑的引用标签](../apps/desktop/out/local-conversation-frames/51-reference-visible-in-the-draft.png) · [重启并排队后送达](../apps/desktop/out/local-conversation-frames/52-selected-conversation-reference-delivered.png) |
| 实际工作目录变更      | [独立变更面板显示前后 Diff](../apps/desktop/out/local-conversation-frames/53-observed-worktree-patch.png)                                                                                                                                                                                                                                |
| Provider 上下文与额度 | [Codex](../apps/desktop/out/local-conversation-frames/54-codex-context-and-quota.png) · [Claude Code](../apps/desktop/out/local-conversation-frames/55-claude-context-and-quota.png)                                                                                                                                                     |

`@` 菜单复用共享输入组件。选中的会话 ID 随草稿和排队项保存，daemon 将最近保存的消息作为有界引用，单独提供给当前 Provider 请求。隔离夹具验证重名会话只发送所选记录。源端通过其自有 MCP 工具分页读取较早的上下文。BatonAI 保留此前确认的 MCP 边界，会话引用通过本地 daemon 打包最近的已保存记录。

工作目录变更使用每回合的前后观测。Git 工作树遵循其忽略规则，同时跳过已知凭据文件、链接和构建目录。变更列表区分 Provider 上报与回合期间观测，后者表示文件在这段时间发生变化。隔离夹具验证新增、修改、删除及重复上报去除。

用量通过 Codex 的 `account/rateLimits/read` 与 Claude Code 的只读 `get_usage` 提供。上下文保留 CLI 实际报告的 token 数和已知上限。数据库新增三列保存每轮上下文。额度以本地 CLI 的窗口为准，真实协议夹具验证两个 Provider 独立显示与缓存。

### 后续桌面复测

| 场景                 | 已验证状态                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 原生打开文件与文件夹 | 选择结果异步返回时保留原会话归属，重启后复用记录。目录按需读取，展开 Side 后输入框和当前位置仍有效。[独立文件](../apps/desktop/out/local-conversation-frames/56-late-native-file-on-owning-conversation.png) · [目录预览](../apps/desktop/out/local-conversation-frames/57-native-folder-lazy-preview.png) · [重启恢复](../apps/desktop/out/local-conversation-frames/58-native-file-access-restored-after-restart.png) · [展开](../apps/desktop/out/local-conversation-frames/59-expanded-side-work-area.png)                         |
| 欢迎页 Side          | 创建旁支期间丢弃响应并重启，复用已提交的主会话及旁支标识。两份未发送草稿分别保留。[结果待确认](../apps/desktop/out/local-conversation-frames/60-welcome-side-creation-outcome-unknown.png) · [独立草稿](../apps/desktop/out/local-conversation-frames/61-welcome-side-preserves-both-drafts.png)                                                                                                                                                                                                                                       |
| Claude 后台任务      | 后台任务在前台回合结束后仍显示。定向停止后台任务时，新的前台回合继续运行。[后台仍在运行](../apps/desktop/out/local-conversation-frames/62-background-task-outlives-foreground-turn.png) · [定向停止](../apps/desktop/out/local-conversation-frames/63-background-stop-keeps-foreground-running.png)                                                                                                                                                                                                                                    |
| 附件和文档           | HTML 可在隔离视图中执行页面自身交互，窗口外导航、网络请求及桌面桥接均受限制。文本附件的下载字节与上传一致。PDF 使用 Electron 阅读器，图片复制验证到交给剪贴板 API 的 PNG 字节。[HTML](../apps/desktop/out/local-conversation-frames/64-local-html-interaction.png) · [文本附件](../apps/desktop/out/local-conversation-frames/65-text-attachment-preview.png) · [PDF](../apps/desktop/out/local-conversation-frames/66-native-pdf-attachment.png) · [图片](../apps/desktop/out/local-conversation-frames/67-image-attachment-copy.png) |
| 对话文件定位         | 先查工作目录及已授权的明确路径。短路径可依据对话中出现的完整引用定位并高亮目标行。存在多个候选时提示用户。同一会话可复用单文件授权，相邻文件继续受限。[行号](../apps/desktop/out/local-conversation-frames/68-file-hint-line-location.png) · [单文件授权](../apps/desktop/out/local-conversation-frames/69-file-link-reuses-exact-grant.png)                                                                                                                                                                                           |
| 自动标题             | 首轮后在空闲时单独运行一次 Provider，成功后更新标题且保留原排序。用户先重命名时保留人工标题，运行失败时保留首条消息摘要。[自动和人工标题](../apps/desktop/out/local-conversation-frames/70-provider-generated-and-manual-titles.png)                                                                                                                                                                                                                                                                                                   |

`101b20a` 在第 5、6 号迁移加入托管会话目录和智能体定义。对话迁移从第 7 号继续。启动会先判断已有 schema，随后在同一数据库事务内补齐被早期预览版本占用的迁移并记录版本。测试覆盖 main 的三个版本和两个预览时期，包含重复启动。[迁移识别](../daemon/internal/platform/store/storeimpl/migrations.go) · [升级测试](../daemon/internal/platform/store/storeimpl/migrations_test.go)

桌面回放经隔离 Electron、真实 daemon 和本地 Codex、Claude Code 协议夹具执行。Codex 复用目录加载时准备的 app-server。Claude 通过原生 CLI 按会话启动，延迟表现取决于本机 Provider。架构范围继续使用 Provider 原生权限和提问，保留 BatonAI 的重启恢复、视觉与应用启动编排。[已确认的行为差异](architecture.md#9322-会话模块2026-11-21-确认)

| 追加验收        | 隔离桌面证据                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 粘贴长文本      | 超过 1,000 行时折叠为文本附件。重启后和上传失败后均可展开，附件字节保留末行。[折叠](../apps/desktop/out/local-conversation-frames/71-large-short-lines-folded.png) · [上传失败](../apps/desktop/out/local-conversation-frames/72-large-paste-upload-error-recoverable.png) · [完整送达](../apps/desktop/out/local-conversation-frames/73-entire-large-paste-sent-and-previewed.png)                                                                             |
| 资源浮层与 Diff | 打开浮层不改变正文宽度，窄栏支持统一 Diff，展开后支持并排。文件选择支持键盘，折叠恢复后保留草稿。扫描未覆盖的文件无可用变更时，差异页提示记录不完整，快捷浮层保留空态。[窄栏](../apps/desktop/out/local-conversation-frames/74-narrow-diff-file-picker-closed.png) · [并排](../apps/desktop/out/local-conversation-frames/75-expanded-split-diff.png) · [部分覆盖](../apps/desktop/out/local-conversation-frames/76-empty-incomplete-workspace-observation.png) |
| 额度不可用      | 保留已经记录的会话上下文，单独提示账户额度读取失败。[用量](../apps/desktop/out/local-conversation-frames/77-context-usage-with-account-unavailable.png)                                                                                                                                                                                                                                                                                                         |
| 图片大图        | 图片可展开，按 Escape 回到原触发按钮。会话预览禁用浏览器原生图片拖拽。[大图](../apps/desktop/out/local-conversation-frames/78-image-enlarged.png)                                                                                                                                                                                                                                                                                                               |

| 工作区大文本 | 工作区中的文本文件预览最多读取 1 MiB，在 UTF-8 字符边界截断。通过同层项目候选定位时提示重名冲突。[大文件](../apps/desktop/out/local-conversation-frames/79-bounded-workspace-text-preview.png) |
| 旧版数据库 | 从真实隔离验收数据库的 v17 副本启动，先建立备份，再补齐托管目录和智能体定义。原会话、历史和附件引用可以读取。[升级后的旧会话](../apps/desktop/out/local-conversation-frames/80-existing-preview-database-after-upgrade.png) |
| Claude 分叉与压缩 | 原生协议夹具确认 `--resume-session-at` 使用选中回合的助手 UUID，分叉后继续使用新 Provider 会话。压缩回合写入原生边界事件。[分叉与压缩](../apps/desktop/out/local-conversation-frames/81-claude-fork-and-native-compaction.png) |

验收命令在目标工作树执行。

```bash
make build-daemon build-devtools
GOFLAGS=-p=1 make check
pnpm format
pnpm lint
pnpm typecheck
pnpm test
pnpm test:boundaries
pnpm breaking:proto
pnpm --filter @batonai/desktop build
CI=1 pnpm --filter @batonai/ui exec vitest run --config vitest.browser.config.ts
CI=1 pnpm --filter @batonai/ui exec playwright test --workers=1 --retries=1
```

最终工作树检查通过，Storybook 浏览器用例 37 项通过，Playwright 63 项通过。本文链接 81 张隔离桌面截图。
