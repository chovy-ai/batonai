# 二-0 D3：落位汇总与拆分说明

> 共覆盖 `MANIFEST.tsv` 中全部 **801** 个源文件（合计 **203,416** 行）。
> 其中 `drop` 共 **111** 个文件、**20,763** 行，占清单总行数的 **10.2%**。

## 1. 按层汇总

| layer               | 文件数 |   行数 |
| ------------------- | -----: | -----: |
| `ui`                |    401 | 66,645 |
| `session-base`      |    196 | 76,604 |
| `conversation-list` |     29 | 13,776 |
| `conversation`      |     32 | 14,566 |
| `shell`             |     32 | 11,062 |
| `data-service`      |      0 |      0 |
| `drop`              |    111 | 20,763 |

## 2. 按波次汇总

| wave   | 文件数 |   行数 |
| ------ | -----: | -----: |
| `2-1`  |     60 |  8,802 |
| `2-2`  |    245 | 38,379 |
| `2-3a` |     47 | 18,008 |
| `2-3b` |    110 | 38,517 |
| `2-3c` |    102 | 31,688 |
| `2-4a` |     83 | 20,577 |
| `2-4b` |     31 |  7,946 |
| `2-4c` |     13 |  5,211 |
| `2-4d` |     36 |  8,843 |
| `2-5`  |     41 | 15,837 |
| `2-6`  |     33 |  9,608 |

## 3. 新包二级目录结构

```text
apps/desktop/src/renderer/shell/
  shell.interface.ts
  impl/                  shell-service.ts, shell-model.ts, shell-layout-storage.ts
  views/                 app-shell.tsx, workspace-topbar.tsx, right-panel-host.tsx, command-palette-shell.tsx

packages/ui/src/
  tokens.css, styles.css, components.ts, icons.ts, index.ts
  components/            43 C1 controls + workspace-layout/, conversation-sidebar/, timeline/, markdown/, message/, work-activity/, composer/, model-picker/, interaction/, conversation-details/
  hooks/, lib/, i18n/, theme/, fonts/, icons/

packages/session-base/src/
  session-base/          session-base.interface.ts, impl/ (session-base-service, session-manager, session-model, timeline-projection, composer-state, queue-actions)
  views/                 session-timeline.tsx, session-composer.tsx, message rows, work rows, queued-runs, pending-interactions

packages/features/conversation-list/src/
  conversation-list/     conversation-list.interface.ts, impl/ (conversation-list-service, conversation-list-model, row-status)
  views/                 conversation-sidebar.tsx, project-group-section.tsx, conversation-row.tsx, sidebar-footer.tsx

packages/features/conversation/src/
  conversation/          conversation.interface.ts, impl/ (conversation-service, conversation-model, conversation-session-source)
  views/                 conversation-page.tsx, conversation-header.tsx, model-picker-bar.tsx, conversation-details-panel.tsx
```

## 4. 五个最大文件的拆分说明

### `ChatComposer.tsx`（5008 行 → `session-base` + `packages/ui/src/components/composer`）

- 编辑器容器与停靠布局 → `packages/ui/src/components/composer/composer-shell.tsx`
- Tiptap 编辑器与 inline token 扩展 → `packages/ui/src/components/composer/composer-editor.tsx`
- 附件与粘贴折叠条 → `packages/ui/src/components/composer/composer-attachments.tsx`
- `@` 提及与 `/` 技能弹出菜单 → `packages/ui/src/components/composer/composer-trigger-menu.tsx`
- 上下文条（工作目录）与操作工具栏 → `packages/session-base/src/views/session-composer.tsx`

### `composerDraftStore.ts`（5122 行 → `packages/session-base/src/session-base/impl/`）

- 草稿正文、附件、引用、编辑态与历史召回 → `composer-draft-model.ts`（MobX model）
- 持久化桥接 → 复用 `@batonai/data-service` 的 `IConversationDraftDataService` / `ISessionDraftDataService`
- 丢弃 T3 独有的 terminal context、PR draft、handoff 与 environment 绑定字段

### `ChatView.tsx`（4816 行 → `features/conversation/src/views/` + `apps/desktop/src/renderer/shell/`）

- 顶部面包屑与面板开关 → `packages/features/conversation/src/views/conversation-header.tsx`
- 主画布骨架（横幅 + 时间线 + 停靠/居中 Composer + 内嵌详情面板）→ `packages/features/conversation/src/views/conversation-page.tsx`
- 右侧面板宿主与 Tab 框 → `apps/desktop/src/renderer/shell/views/right-panel-host.tsx`

### `Sidebar.tsx`（4175 行 → `features/conversation-list` + `packages/ui/src/components/conversation-sidebar`）

- 列表分区推导（草稿、置顶、按项目分组的进行中、底部运行中/已归档折叠架）→ `conversation-list-model.ts`
- 侧栏头部（品牌位、前后导航、项目筛选、搜索、新建对话）→ `sidebar-header.tsx`
- 项目分组与会话行渲染 → `project-group-section.tsx`、`conversation-row.tsx`
- 底部本地服务连接状态 → `sidebar-footer.tsx`（移除 T3 更新/PR/Issue/用量入口）

### `MessagesTimeline.logic.ts`（3278 行 → `packages/session-base/src/session-base/impl/timeline-projection.ts`）

- 基于 BatonAI `TurnContent` + `Item` + `Interaction` 重新推导扁平时间线行投影（用户消息、助手正文、工作组、推理、工具、子智能体、压缩、错误、待审批行）
- 滚动跟随与回合导航小地图 → `timeline-follow.ts` 与 `turn-navigator.tsx`

## 5. `split > 1` 文件列表

| 文件                                                              | layer               | target                                                                     | split | 说明                                                 |
| ----------------------------------------------------------------- | ------------------- | -------------------------------------------------------------------------- | ----: | ---------------------------------------------------- |
| `apps/web/src/components/AddProjectToMachineDialog.tsx`           | `conversation-list` | `packages/features/conversation-list/src/views`                            |     4 | Conversation list feature                            |
| `apps/web/src/components/AppSidebarLayout.tsx`                    | `shell`             | `apps/desktop/src/renderer/shell`                                          |     3 | Desktop shell                                        |
| `apps/web/src/components/ChatMarkdown.tsx`                        | `session-base`      | `packages/session-base/src/views`                                          |    14 | Message row container                                |
| `apps/web/src/components/ChatView.logic.ts`                       | `conversation`      | `packages/features/conversation/src/views;packages/session-base/src/views` |     5 | Decomposed into ChatView container and session views |
| `apps/web/src/components/ChatView.tsx`                            | `conversation`      | `packages/features/conversation/src/views;packages/session-base/src/views` |    27 | Decomposed into ChatView container and session views |
| `apps/web/src/components/ComposerPromptEditorTiptap.tsx`          | `session-base`      | `packages/session-base/src/views`                                          |    15 | Composer state & view                                |
| `apps/web/src/components/HistorySwipeNavigation.tsx`              | `ui`                | `packages/ui/src/components/workspace-layout`                              |     2 | Shell presentation                                   |
| `apps/web/src/components/Icons.tsx`                               | `ui`                | `packages/ui/src/lib`                                                      |     4 | Shared UI utility                                    |
| `apps/web/src/components/JetBrainsIcons.tsx`                      | `ui`                | `packages/ui/src/lib`                                                      |     4 | Shared UI utility                                    |
| `apps/web/src/components/ProjectCloneToastCoordinator.tsx`        | `ui`                | `packages/ui/src/lib`                                                      |     2 | Shared UI utility                                    |
| `apps/web/src/components/ProjectFavicon.tsx`                      | `conversation-list` | `packages/features/conversation-list/src/views`                            |     2 | Conversation list feature                            |
| `apps/web/src/components/RightPanelTabs.tsx`                      | `shell`             | `apps/desktop/src/renderer/shell`                                          |    12 | Desktop shell                                        |
| `apps/web/src/components/Sidebar.logic.ts`                        | `conversation-list` | `packages/features/conversation-list/src/conversation-list/impl`           |     4 | Conversation list feature                            |
| `apps/web/src/components/Sidebar.tsx`                             | `conversation-list` | `packages/features/conversation-list/src/views`                            |    24 | Conversation list feature                            |
| `apps/web/src/components/SidebarStageBackdrop.tsx`                | `conversation-list` | `packages/features/conversation-list/src/views`                            |     3 | Conversation list feature                            |
| `apps/web/src/components/ThreadNotificationCoordinator.tsx`       | `ui`                | `packages/ui/src/lib`                                                      |     4 | Shared UI utility                                    |
| `apps/web/src/components/ThreadRouteView.tsx`                     | `shell`             | `apps/desktop/src/renderer/shell`                                          |     2 | Desktop shell                                        |
| `apps/web/src/components/ThreadStatusIndicators.tsx`              | `ui`                | `packages/ui/src/components/conversation-sidebar`                          |     9 | Sidebar presentation                                 |
| `apps/web/src/components/VirtualizedComboboxList.tsx`             | `ui`                | `packages/ui/src/lib`                                                      |     2 | Shared UI utility                                    |
| `apps/web/src/components/chat/AssistantCitationChip.tsx`          | `session-base`      | `packages/session-base/src/views`                                          |     3 | Message row container                                |
| `apps/web/src/components/chat/AssistantCitationCommentEditor.tsx` | `ui`                | `packages/ui/src/components/message`                                       |     2 | Message & Markdown presentation                      |
| `apps/web/src/components/chat/AssistantCitationSource.tsx`        | `ui`                | `packages/ui/src/components/message`                                       |     3 | Message & Markdown presentation                      |
| `apps/web/src/components/chat/AssistantSelectionToolbar.tsx`      | `session-base`      | `packages/session-base/src/views`                                          |     2 | Message row container                                |
| `apps/web/src/components/chat/BackgroundWorkDetails.tsx`          | `ui`                | `packages/ui/src/components/work-activity`                                 |     2 | Tool & work activity presentation                    |
| `apps/web/src/components/chat/ChatCanvas.tsx`                     | `shell`             | `apps/desktop/src/renderer/shell`                                          |     2 | Desktop shell                                        |
| `apps/web/src/components/chat/ChatComposer.tsx`                   | `session-base`      | `packages/session-base/src/views`                                          |    28 | Composer state & view                                |
| `apps/web/src/components/chat/ChatHeader.tsx`                     | `shell`             | `apps/desktop/src/renderer/shell`                                          |     3 | Desktop shell                                        |
| `apps/web/src/components/chat/ChatMarkdownMedia.tsx`              | `ui`                | `packages/ui/src/components/markdown`                                      |     4 | Message & Markdown presentation                      |
| `apps/web/src/components/chat/ChatOverlayHosts.tsx`               | `shell`             | `apps/desktop/src/renderer/shell`                                          |     2 | Desktop shell                                        |
| `apps/web/src/components/chat/ComposerAttachmentStrip.tsx`        | `ui`                | `packages/ui/src/components/composer`                                      |     5 | Composer presentation & Tiptap editor                |
| `apps/web/src/components/chat/ComposerBanner.tsx`                 | `ui`                | `packages/ui/src/components/composer`                                      |     2 | Composer presentation & Tiptap editor                |
| `apps/web/src/components/chat/ComposerBannerStack.tsx`            | `ui`                | `packages/ui/src/components/composer`                                      |     2 | Composer presentation & Tiptap editor                |
| `apps/web/src/components/chat/ComposerCommandMenu.tsx`            | `ui`                | `packages/ui/src/components/composer`                                      |     3 | Composer presentation & Tiptap editor                |
| `apps/web/src/components/chat/ComposerControlsBar.tsx`            | `ui`                | `packages/ui/src/components/composer`                                      |     2 | Composer presentation & Tiptap editor                |
| `apps/web/src/components/chat/ComposerFooterControls.tsx`         | `ui`                | `packages/ui/src/components/composer`                                      |     2 | Composer presentation & Tiptap editor                |
| `apps/web/src/components/chat/ComposerModelEffort.tsx`            | `ui`                | `packages/ui/src/components/model-picker`                                  |     5 | Model & effort picker presentation                   |
| `apps/web/src/components/chat/ComposerPendingUserInputPanel.tsx`  | `ui`                | `packages/ui/src/components/interaction`                                   |     3 | Approval & question cards                            |
| `apps/web/src/components/chat/ComposerPrimaryActions.tsx`         | `ui`                | `packages/ui/src/components/composer`                                      |     4 | Send & queue controls                                |
| `apps/web/src/components/chat/ComposerStashMenu.tsx`              | `ui`                | `packages/ui/src/components/composer`                                      |     3 | Composer presentation & Tiptap editor                |
| `apps/web/src/components/chat/DraftHeroHeadline.tsx`              | `shell`             | `apps/desktop/src/renderer/shell`                                          |     3 | Desktop shell                                        |
| `apps/web/src/components/chat/ExpandedImageDialog.tsx`            | `session-base`      | `packages/session-base/src/views`                                          |     3 | Message row container                                |
| `apps/web/src/components/chat/ExpandedImagePreview.tsx`           | `ui`                | `packages/ui/src/components/message`                                       |     2 | Message & Markdown presentation                      |
| `apps/web/src/components/chat/ImageAnnotationOverlay.tsx`         | `ui`                | `packages/ui/src/components/message`                                       |     4 | Message & Markdown presentation                      |
| `apps/web/src/components/chat/MarkdownCodeBlock.tsx`              | `ui`                | `packages/ui/src/components/markdown`                                      |     3 | Message & Markdown presentation                      |
| `apps/web/src/components/chat/MarkdownFileLink.tsx`               | `ui`                | `packages/ui/src/components/markdown`                                      |     3 | Message & Markdown presentation                      |
| `apps/web/src/components/chat/MermaidDiagram.tsx`                 | `ui`                | `packages/ui/src/components/message`                                       |     2 | Message & Markdown presentation                      |
| `apps/web/src/components/chat/MessagesTimeline.logic.ts`          | `session-base`      | `packages/session-base/src/session-base/impl`                              |     9 | Timeline runtime & view                              |
| `apps/web/src/components/chat/MessagesTimeline.tsx`               | `session-base`      | `packages/session-base/src/views`                                          |    13 | Timeline runtime & view                              |
| `apps/web/src/components/chat/ModelPickerContent.tsx`             | `conversation`      | `packages/features/conversation/src/views`                                 |     8 | Model & permission mode feature                      |
| `apps/web/src/components/chat/ModelPickerSidebar.tsx`             | `ui`                | `packages/ui/src/components/model-picker`                                  |     2 | Model & effort picker presentation                   |
| `apps/web/src/components/chat/OpenInPicker.tsx`                   | `shell`             | `apps/desktop/src/renderer/shell`                                          |     2 | Desktop shell                                        |
| `apps/web/src/components/chat/PanelLayoutControls.tsx`            | `ui`                | `packages/ui/src/components/workspace-layout`                              |     2 | Shell presentation                                   |
| `apps/web/src/components/chat/ProviderInstanceIcon.tsx`           | `ui`                | `packages/ui/src/components/model-picker`                                  |     2 | Model & effort picker presentation                   |
| `apps/web/src/components/chat/ProviderModelPicker.tsx`            | `conversation`      | `packages/features/conversation/src/views`                                 |     3 | Model & permission mode feature                      |
| `apps/web/src/components/chat/ProviderStatusBanner.tsx`           | `conversation`      | `packages/features/conversation/src/views`                                 |     2 | Model & permission mode feature                      |
| `apps/web/src/components/chat/QueuedRunsControl.tsx`              | `ui`                | `packages/ui/src/components/composer`                                      |     4 | Send & queue controls                                |
| `apps/web/src/components/chat/RightPanelSurfaceContent.tsx`       | `ui`                | `packages/ui/src/components/workspace-layout`                              |     2 | Shell presentation                                   |
| `apps/web/src/components/chat/SnapShotAttachmentDetails.tsx`      | `ui`                | `packages/ui/src/components/message`                                       |     2 | Message & Markdown presentation                      |
| `apps/web/src/components/chat/SubagentTooltipContent.tsx`         | `ui`                | `packages/ui/src/components/work-activity`                                 |     2 | Tool & work activity presentation                    |
| `apps/web/src/components/chat/ThreadActivityBanners.tsx`          | `ui`                | `packages/ui/src/components/workspace-layout`                              |     3 | Shell presentation                                   |
| `apps/web/src/components/chat/ThreadDetailsBlocks.tsx`            | `ui`                | `packages/ui/src/components/conversation-details`                          |     2 | Details panel presentation                           |
| `apps/web/src/components/chat/ThreadDetailsCard.tsx`              | `ui`                | `packages/ui/src/components/conversation-details`                          |     2 | Details panel presentation                           |
| `apps/web/src/components/chat/ThreadDetailsMachineLoad.tsx`       | `conversation`      | `packages/features/conversation/src/views`                                 |     2 | Conversation details panel                           |
| `apps/web/src/components/chat/ThreadDetailsPanel.tsx`             | `ui`                | `packages/ui/src/components/conversation-details`                          |     3 | Details panel presentation                           |
| `apps/web/src/components/chat/ThreadDetailsUsage.tsx`             | `ui`                | `packages/ui/src/components/conversation-details`                          |     3 | Details panel presentation                           |
| `apps/web/src/components/chat/ThreadRelationshipsControl.tsx`     | `conversation`      | `packages/features/conversation/src/views`                                 |     8 | Conversation details panel                           |
| `apps/web/src/components/chat/ThreadSubagentsPanel.tsx`           | `session-base`      | `packages/session-base/src/views`                                          |     6 | Tool & subagent container                            |
| `apps/web/src/components/chat/TimelineAssistantRows.tsx`          | `ui`                | `packages/ui/src/components/message`                                       |     3 | Message & Markdown presentation                      |
| `apps/web/src/components/chat/TimelineMinimap.tsx`                | `ui`                | `packages/ui/src/components/timeline`                                      |     2 | Timeline presentation                                |
| `apps/web/src/components/chat/TimelineToolActivityIcon.tsx`       | `ui`                | `packages/ui/src/components/work-activity`                                 |     2 | Tool & work activity presentation                    |
| `apps/web/src/components/chat/TimelineUserMessageRow.tsx`         | `ui`                | `packages/ui/src/components/message`                                       |     8 | Message & Markdown presentation                      |
| `apps/web/src/components/chat/TimelineV2EventRow.tsx`             | `session-base`      | `packages/session-base/src/views`                                          |     2 | Tool & subagent container                            |
| `apps/web/src/components/chat/TimelineWorkEntryRow.tsx`           | `session-base`      | `packages/session-base/src/views`                                          |     6 | Tool & subagent container                            |
| `apps/web/src/components/chat/TimelineWorkGroupRows.tsx`          | `ui`                | `packages/ui/src/components/work-activity`                                 |     5 | Tool & work activity presentation                    |
| `apps/web/src/components/chat/TraitsPicker.tsx`                   | `ui`                | `packages/ui/src/components/model-picker`                                  |     4 | Model & effort picker presentation                   |
| `apps/web/src/components/chat/UserMessageContextChips.tsx`        | `session-base`      | `packages/session-base/src/views`                                          |     4 | Composer state & view                                |
| `apps/web/src/components/chat/V2ItemInspector.tsx`                | `ui`                | `packages/ui/src/components/work-activity`                                 |     4 | Tool & work activity presentation                    |
| `apps/web/src/components/chat/V2LifecycleRow.tsx`                 | `session-base`      | `packages/session-base/src/views`                                          |     5 | Tool & subagent container                            |
| `apps/web/src/components/chat/ZoomableImage.tsx`                  | `ui`                | `packages/ui/src/components/message`                                       |     2 | Message & Markdown presentation                      |
| `apps/web/src/components/chat/tablePng.ts`                        | `ui`                | `packages/ui/src/components/message`                                       |     2 | Message & Markdown presentation                      |
| `apps/web/src/components/chat/useComposerAttachmentIntake.ts`     | `session-base`      | `packages/session-base/src/session-base/impl`                              |     2 | Composer state & view                                |
| `apps/web/src/components/chat/useComposerSend.ts`                 | `session-base`      | `packages/session-base/src/session-base/impl`                              |     6 | Send, stop & queue logic                             |
| `apps/web/src/components/chat/useComposerStash.ts`                | `session-base`      | `packages/session-base/src/session-base/impl`                              |     3 | Composer state & view                                |
| `apps/web/src/components/chat/useDraftEnvironmentRouting.ts`      | `shell`             | `apps/desktop/src/renderer/shell`                                          |     2 | Desktop shell                                        |
| `apps/web/src/components/chat/usePendingThreadRequests.ts`        | `session-base`      | `packages/session-base/src/session-base/impl`                              |     2 | Pending interaction runtime & view                   |
| `apps/web/src/components/chat/useQueuedRunEdit.ts`                | `session-base`      | `packages/session-base/src/session-base/impl`                              |     2 | Send, stop & queue logic                             |
| `apps/web/src/components/chat/useSystemComposerBanners.tsx`       | `session-base`      | `packages/session-base/src/views`                                          |     2 | Composer state & view                                |
| `apps/web/src/components/chat/useThreadLifecycle.tsx`             | `shell`             | `apps/desktop/src/renderer/shell`                                          |     5 | Desktop shell                                        |
| `apps/web/src/components/composerContextPresentation.tsx`         | `session-base`      | `packages/session-base/src/views`                                          |     4 | Composer state & view                                |
| `apps/web/src/components/contextChipParts.tsx`                    | `ui`                | `packages/ui/src/components/composer`                                      |     2 | Composer presentation & Tiptap editor                |
| `apps/web/src/components/media/MediaActions.tsx`                  | `ui`                | `packages/ui/src/components/message`                                       |     2 | Message & Markdown presentation                      |
| `apps/web/src/components/media/MediaVideoPlayer.tsx`              | `ui`                | `packages/ui/src/components/message`                                       |     2 | Message & Markdown presentation                      |
| `apps/web/src/components/promptLinks/HostedPromptLinkLanding.tsx` | `session-base`      | `packages/session-base/src/views`                                          |     2 | Message row container                                |
| `apps/web/src/components/sidebar/SidebarChrome.tsx`               | `conversation-list` | `packages/features/conversation-list/src/views`                            |     2 | Conversation list feature                            |
| `apps/web/src/components/sidebar/SidebarDraftBlock.tsx`           | `conversation-list` | `packages/features/conversation-list/src/views`                            |     3 | Conversation list feature                            |
| `apps/web/src/components/sidebar/SidebarHostPressureWarning.tsx`  | `conversation-list` | `packages/features/conversation-list/src/views`                            |     2 | Conversation list feature                            |
| `apps/web/src/components/sidebar/SidebarProjectScopeMenu.tsx`     | `ui`                | `packages/ui/src/components/conversation-sidebar`                          |     3 | Sidebar presentation                                 |
| `apps/web/src/components/sidebar/SidebarThreadGroup.tsx`          | `ui`                | `packages/ui/src/components/conversation-sidebar`                          |     3 | Sidebar presentation                                 |
| `apps/web/src/components/sidebar/SidebarThreadRow.tsx`            | `conversation-list` | `packages/features/conversation-list/src/views`                            |    14 | Conversation list feature                            |
| `apps/web/src/components/threadActionMenu.logic.ts`               | `conversation-list` | `packages/features/conversation-list/src/conversation-list/impl`           |     2 | Conversation list feature                            |
| `apps/web/src/components/ui/autocomplete.tsx`                     | `ui`                | `;packages/ui/src/components/autocomplete`                                 |     2 | C1 base control                                      |
| `apps/web/src/components/ui/combobox.tsx`                         | `ui`                | `;packages/ui/src/components/combobox`                                     |     2 | C1 base control                                      |
| `apps/web/src/components/ui/command.tsx`                          | `ui`                | `;packages/ui/src/components/command`                                      |     2 | C1 base control                                      |
| `apps/web/src/components/ui/dialog.tsx`                           | `ui`                | `;packages/ui/src/components/dialog`                                       |     2 | C1 base control                                      |
| `apps/web/src/components/ui/menu.tsx`                             | `ui`                | `;packages/ui/src/components/menu`                                         |     3 | C1 base control                                      |
| `apps/web/src/components/ui/select.tsx`                           | `ui`                | `;packages/ui/src/components/select`                                       |     2 | C1 base control                                      |
| `apps/web/src/components/ui/shared-tooltip.tsx`                   | `ui`                | `;packages/ui/src/components/shared-tooltip`                               |     3 | C1 base control                                      |
| `apps/web/src/components/ui/sidebar.tsx`                          | `ui`                | `;packages/ui/src/components/sidebar`                                      |     6 | C1 base control                                      |
| `apps/web/src/components/ui/toast.tsx`                            | `ui`                | `;packages/ui/src/components/toast`                                        |     5 | C1 base control                                      |
| `apps/web/src/components/ui/tooltip.tsx`                          | `ui`                | `;packages/ui/src/components/tooltip`                                      |     2 | C1 base control                                      |
| `apps/web/src/composer-markdown-source.ts`                        | `session-base`      | `packages/session-base/src/session-base/impl`                              |     2 | Composer state & view                                |
| `apps/web/src/composer-rich-text-doc.ts`                          | `session-base`      | `packages/session-base/src/session-base/impl`                              |     6 | Composer state & view                                |
| `apps/web/src/composerDraftStore.ts`                              | `session-base`      | `packages/session-base/src/session-base/impl`                              |    13 | Composer state & view                                |
| `apps/web/src/contextMenuFallback.ts`                             | `ui`                | `packages/ui/src/lib`                                                      |     2 | Shared UI utility                                    |
| `apps/web/src/hooks/useTheme.ts`                                  | `ui`                | `packages/ui/src/lib`                                                      |     2 | Shared UI utility                                    |
| `apps/web/src/hooks/useThreadActions.ts`                          | `ui`                | `packages/ui/src/lib`                                                      |     4 | Shared UI utility                                    |
| `apps/web/src/lib/composerContextRecords.ts`                      | `ui`                | `packages/ui/src/lib`                                                      |     3 | Shared UI utility                                    |
| `apps/web/src/lib/imageCompression.ts`                            | `ui`                | `packages/ui/src/lib`                                                      |     2 | Shared UI utility                                    |
| `apps/web/src/markdown-clipboard.ts`                              | `ui`                | `packages/ui/src/lib`                                                      |     4 | Shared UI utility                                    |
| `apps/web/src/markdown/wordsHast.ts`                              | `ui`                | `packages/ui/src/components/markdown`                                      |     5 | Message & Markdown presentation                      |
| `apps/web/src/rightPanelStore.ts`                                 | `shell`             | `apps/desktop/src/renderer/shell/impl`                                     |     5 | Shell state                                          |
