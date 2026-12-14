# 二-0 D4：Service 接口设计

> 日期：2026-12-12
> 正式 `*.interface.ts` 文件在二-1 停放旧包之后落入对应包目录。所有领域类型直接复用 `@batonai/data-service`，不定义 view-model，不出现 T3 词汇（`thread`、`run`、`environment`、`checkpoint`、`projection`）。

## 1. `IShellService`（`apps/desktop/src/renderer/shell/shell.interface.ts`）

- **职责**：拥有应用外框状态（侧栏开关与宽度、右侧面板开关/当前 Tab/宽度/最大化、命令面板空壳开合、当前活动路径与历史导航）。
- **Model（`ShellModel`）**：
  - `sidebarOpen: boolean`
  - `sidebarWidth: number`（默认 `256`，最小 `208`）
  - `rightPanelOpen: boolean`
  - `rightPanelTab: RightPanelTab`（`'subtasks' | 'diff' | 'files' | 'preview' | 'terminal'`）
  - `rightPanelWidth: number`（默认 `540`，最小 `360`）
  - `rightPanelMaximized: boolean`
  - `detailsPanelOpen: boolean`
  - `commandPaletteOpen: boolean`
  - `daemonState: 'connecting' | 'connected' | 'reconnecting' | 'disconnected'`
- **方法**：`toggleSidebar()`, `setSidebarOpen(open)`, `setSidebarWidth(width)`, `openRightPanel(tab?)`, `closeRightPanel()`, `setRightPanelTab(tab)`, `setRightPanelWidth(width)`, `toggleRightPanelMaximized()`, `toggleDetailsPanel()`, `setCommandPaletteOpen(open)`。

## 2. `IConversationListService`（`packages/features/conversation-list/src/conversation-list/conversation-list.interface.ts`）

- **职责**：拥有侧栏全部状态（项目列表、对话摘要分区、草稿、搜索筛选、行命令）。
- **Model（`ConversationListModel`）**：
  - `loading: boolean`
  - `error?: string`
  - `projects: readonly FolderProject[]`
  - `conversations: readonly ConversationSummary[]`
  - `drafts: readonly ConversationDraftItem[]`
  - `selectedProjectId?: string`
  - `searchQuery: string`
  - `activeConversationId?: string`
  - `activeDraftId?: string`
  - 派生 getter：`pinnedConversations`、`activeByProject`、`runningConversations`、`archivedConversations`、`filteredConversations`。
- **方法**：`refresh()`, `selectProjectFilter(projectId?)`, `setSearchQuery(query)`, `addProject()`, `createDraft(projectId?)`, `removeDraft(draftId)`, `rename(conversationId, title)`, `archive(conversationId)`, `restore(conversationId)`, `pin(conversationId, pinned)`, `remove(conversationId)`, `markCompletionRead(conversationId)`。
- **对应 data-service**：`IAgentConversationDataService.listConversations` / `subscribeConversations` / `addFolderProject` / `updateConversation` / `deleteConversation` / `markCompletionRead` + `IHostFileService.pickDirectory`。

## 3. `ISessionBaseService`（`packages/session-base/src/session-base/session-base.interface.ts`）

- **职责**：管理多个独立会话实例（每个由注册的 `SessionSource` 提供数据与事件流），提供时间线行投影、分页、回合导航、Composer 草稿/附件/引用、队列命令与待处理交互响应。
- **Session Model（`SessionModel`）**：
  - `key: string`、`loading: boolean`、`error?: string`
  - `turns: readonly TurnContent[]`、`hasOlderTurns: boolean`、`loadingOlder: boolean`
  - `queue: Queue`、`submissions: readonly Submission[]`
  - `activeTurnId?: string`、`isRunning: boolean`、`pendingInteractions: readonly Interaction[]`
  - `draftText: string`、`attachments: readonly FileRef[]`、`paths: readonly PathRef[]`、`editingSubmissionId?: string`
  - `findQuery: string`、`findOpen: boolean`
  - 派生 getter：`timelineEntries`（扁平化行列表：用户消息、助手正文、工作组/工具、推理、子智能体、压缩、错误、待审批/待回答）、`canSend: boolean`。
- **方法**：`open(key, source)`, `destroy(key)`, `session(key)`, `retry(key)`, `loadOlder(key)`, `readTurnNavigation(key, query)`, `setDraftText(key, text)`, `addAttachment(key, file)`, `removeAttachment(key, fileId)`, `addPath(key, pathRef)`, `removePath(key, path)`, `send(key, overrides?)`, `steer(key)`, `interrupt(key)`, `answer(key, interactionId, answer)`, `updateQueue(key, action)`, `startEditSubmission(key, submissionId)`, `cancelEditSubmission(key)`, `setFindOpen(key, open)`, `setFindQuery(key, query)`。

## 4. `IConversationService`（`packages/features/conversation/src/conversation/conversation.interface.ts`）

- **职责**：管理当前活动对话或草稿页面状态，为 `ISessionBaseService` 提供会话源，承载 Provider/模型/推理强度/服务层级/权限模式选择、详情面板（工作目录、用量、资源与改动、子任务）以及分叉/压缩命令。
- **Model（`ConversationModel`）**：
  - `mode: 'empty' | 'draft' | 'conversation'`
  - `conversationId?: string`、`draftId?: string`
  - `summary?: ConversationSummary`
  - `settings: Settings`
  - `provider: Provider`、`cwd: string`
  - `providers: readonly ProviderRuntime[]`、`models: readonly ProviderModel[]`
  - `usage?: ConversationUsage`、`resources: readonly ConversationResource[]`、`subtasks: readonly DelegationTask[]`
  - `workspaceEntries: readonly WorkspaceEntry[]`、`skills: readonly SkillSummary[]`
- **方法**：`openConversation(id)`, `openDraft(draftId, project?)`, `submitDraft(text, files, paths)`, `setProvider(provider)`, `setModel(model)`, `setReasoningEffort(effort)`, `setServiceTier(tier)`, `setPermissionMode(mode)`, `rename(title)`, `fork(turnId?)`, `compact()`, `refreshUsage(force?)`, `refreshResources()`, `refreshSubtasks()`, `listWorkspaceDirectory(path)`, `answerSubtaskApproval(...)`, `answerSubtaskQuestion(...)`。

## 5. 能力追溯与状态归属

- 方案 §6.7 所有「做实」行均已覆盖至上述四个服务。
- 持久化状态：`sidebarOpen`/`sidebarWidth`/`rightPanelOpen`/`rightPanelWidth`/`rightPanelTab` 经 `IConversationPresentationDataService` / `IAppStorageService` 持久化；草稿经 `IConversationDraftDataService` / `ISessionDraftDataService` 持久化。
