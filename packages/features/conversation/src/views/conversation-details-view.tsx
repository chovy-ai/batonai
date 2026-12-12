import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  ConversationDetailsPanel,
  type DetailsResourceItem,
  type DetailsUsageSummary,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { IConversationService } from '../conversation/conversation.interface';
import { conversationMessages } from './conversation-i18n';

export interface ConversationDetailsViewProps {
  readonly onOpenSubtasks: () => void;
}

export const ConversationDetailsView = observer(function ConversationDetailsView({
  onOpenSubtasks,
}: ConversationDetailsViewProps) {
  const conversation = useService(IConversationService);
  const t = useTranslator(conversationMessages);
  const { model } = conversation;

  const labels = useMemo(
    () => ({
      title: t('detailsTitle'),
      workingDirectory: t('workingDirectory'),
      subtasks: t('subtasks'),
      openSubtasks: t('openSubtasks'),
      usage: t('usage'),
      refreshUsage: t('refreshUsage'),
      resources: t('resources'),
      noResources: t('noResources'),
    }),
    [t],
  );

  const handleRefreshUsage = usePersistCallback(() => {
    void conversation.refreshUsage(true);
  });

  const usage: DetailsUsageSummary | undefined = model.usage
    ? {
        usedTokens: model.usage.context?.usedTokens ?? 0,
        limitTokens: model.usage.context?.limitTokens,
        windows: model.usage.windows.map((win) => ({
          id: win.id,
          label: win.label,
          usedPercent: win.usedPercent,
        })),
      }
    : undefined;

  const resources: readonly DetailsResourceItem[] = model.resources.map((entry) =>
    entry.kind === 'change'
      ? {
          id: `change:${entry.seq}:${entry.change.index}`,
          kind: 'change',
          label: entry.change.path,
          badge: entry.change.kind,
        }
      : {
          id: `file:${entry.seq}:${entry.file.fileId}`,
          kind: 'file',
          label: entry.file.name,
        },
  );

  return (
    <ConversationDetailsPanel
      cwd={model.cwd}
      subtaskCount={model.subtasks.length}
      waitingSubtaskCount={model.waitingSubtasks.length}
      usage={usage}
      resources={resources}
      labels={labels}
      onOpenSubtasks={onOpenSubtasks}
      onRefreshUsage={handleRefreshUsage}
    />
  );
});
