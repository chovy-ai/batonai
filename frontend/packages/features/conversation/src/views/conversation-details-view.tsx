import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  ConversationDetailsPanel,
  type ConversationDetailsPanelProps,
  type DetailsResourceItem,
  type DetailsUsageSummary,
  type ParsedTodoItem,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { IConversationService } from '../conversation/contract/conversation.interface';
import { conversationMessages } from './conversation-i18n';

export interface ConversationDetailsViewProps {
  readonly mode?: ConversationDetailsPanelProps['mode'];
  readonly density?: ConversationDetailsPanelProps['density'];
  readonly open?: boolean;
  readonly popoverHandle?: ConversationDetailsPanelProps['popoverHandle'];
  readonly popoverAnchor?: ConversationDetailsPanelProps['popoverAnchor'];
  readonly relatedConversations?: ConversationDetailsPanelProps['relatedConversations'];
  readonly todos?: readonly ParsedTodoItem[];
  readonly visibleSections?: ConversationDetailsPanelProps['visibleSections'];
  readonly onOpenChange?: (open: boolean) => void;
  readonly onOpenSubtasks: () => void;
  readonly onOpenSubtask?: ConversationDetailsPanelProps['onOpenSubtask'];
  readonly onNavigateConversation?: (conversationId: string) => void;
  readonly onOpenSideChat?: (conversationId: string, title: string) => void;
  readonly onOpenInEditor?: (cwd: string) => void;
  readonly onOpenResource?: (item: DetailsResourceItem) => void;
  readonly onToggleSection?: ConversationDetailsPanelProps['onToggleSection'];
  readonly onResetSections?: ConversationDetailsPanelProps['onResetSections'];
}

export const ConversationDetailsView = observer(function ConversationDetailsView(
  props: ConversationDetailsViewProps,
) {
  const conversation = useService(IConversationService);
  const t = useTranslator(conversationMessages);
  const { model } = conversation;

  const labels = useMemo(
    () => ({
      title: t('detailsTitle'),
      workingDirectory: t('workingDirectory'),
      copyPath: t('detailsCopyPath'),
      copiedPath: t('detailsCopiedPath'),
      openInEditor: t('detailsOpenInEditor'),
      relationships: t('detailsRelationships'),
      sideChats: t('detailsSideConversation'),
      parentConversation: t('detailsParentConversation'),
      forkConversation: t('detailsForkConversation'),
      sideConversation: t('detailsSideConversation'),
      subtasks: t('subtasks'),
      previousSubtasks: t('detailsPreviousSubtasks'),
      openSubtasks: t('openSubtasks'),
      waitingBadge: t('detailsWaitingBadge'),
      failedCount: t('detailsFailedCount'),
      tasks: t('detailsTasks'),
      tasksAllDone: t('detailsTasksAllDone'),
      context: t('detailsContext'),
      contextUsedPercent: t('detailsContextUsedPercent'),
      contextTokensDetail: t('detailsContextTokensDetail'),
      usage: t('usage'),
      usageLimits: t('detailsUsageLimits'),
      usageLeft: t('detailsUsageLeft'),
      usageResetsIn: t('detailsUsageResetsIn'),
      usageStale: t('detailsUsageStale'),
      usageUnavailable: t('detailsUsageUnavailable'),
      usageUnavailableHint: t('detailsUsageUnavailableHint'),
      refreshUsage: t('refreshUsage'),
      resources: t('resources'),
      noResources: t('noResources'),
      showMore: t('detailsShowMore'),
      showLess: t('detailsShowLess'),
      loadMore: t('detailsLoadMoreResources'),
      customizeSections: t('detailsCustomizeSections'),
    }),
    [t],
  );

  const handleRefreshUsage = usePersistCallback(() => void conversation.refreshUsage(true));
  const handleLoadMoreResources = usePersistCallback(() => void conversation.loadMoreResources());

  const usage: DetailsUsageSummary | undefined = model.usage
    ? {
        usedTokens: model.usage.context?.usedTokens ?? 0,
        limitTokens: model.usage.context?.limitTokens,
        model: model.usage.context?.model,
        plan: model.usage.plan,
        stale: model.usage.stale,
        accountUnavailable: model.usage.accountUnavailable,
        windows: model.usage.windows.map((win) => ({
          id: win.id,
          label: win.label,
          usedPercent: win.usedPercent,
          resetsAt: win.resetsAt,
        })),
      }
    : undefined;

  const subtasks = model.subtasks.map((task) => ({
    taskId: task.taskId,
    targetId: task.owner.id,
    title: task.title || task.target.name,
    targetName: task.target.name,
    status: task.status,
    waiting: task.interaction?.status === 'pending',
  }));

  const resources: readonly DetailsResourceItem[] = model.resources.map((entry) =>
    entry.kind === 'change'
      ? {
          id: `change:${entry.seq}:${entry.change.index}`,
          kind: 'change',
          label: entry.change.path,
          path: entry.change.path,
          seq: entry.seq,
          changeIndex: entry.change.index,
          badge: entry.change.kind,
        }
      : entry.kind === 'attachment'
        ? {
            id: `attachment:${entry.seq}:${entry.attachment.resourceId}`,
            kind: 'file',
            label: entry.attachment.name,
            seq: entry.seq,
          }
        : {
            id: `file:${entry.seq}:${entry.file.fileId}`,
            kind: 'file',
            label: entry.file.name,
            seq: entry.seq,
          },
  );

  return (
    <ConversationDetailsPanel
      cwd={model.cwd}
      mode={props.mode}
      density={props.density}
      open={props.open}
      popoverHandle={props.popoverHandle}
      popoverAnchor={props.popoverAnchor}
      onOpenChange={props.onOpenChange}
      subtaskCount={model.subtasks.length}
      waitingSubtaskCount={model.waitingSubtasks.length}
      subtasks={subtasks}
      relatedConversations={props.relatedConversations}
      todos={props.todos}
      usage={usage}
      resources={resources}
      hasMoreResources={Boolean(model.resourcesNextBefore)}
      visibleSections={props.visibleSections}
      labels={labels}
      onOpenSubtasks={props.onOpenSubtasks}
      onOpenSubtask={props.onOpenSubtask}
      onNavigateConversation={props.onNavigateConversation}
      onOpenSideChat={props.onOpenSideChat}
      onOpenInEditor={props.onOpenInEditor}
      onOpenResource={props.onOpenResource}
      onLoadMoreResources={handleLoadMoreResources}
      onRefreshUsage={handleRefreshUsage}
      onToggleSection={props.onToggleSection}
      onResetSections={props.onResetSections}
    />
  );
});
