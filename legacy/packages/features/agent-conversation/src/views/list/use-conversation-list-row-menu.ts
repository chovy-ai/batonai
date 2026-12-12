import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { type MenuEntry, toast } from '@batonai/ui/components';
import { useMemo } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';
import { archiveWithFeedback } from './conversation-archive-feedback';

export function useConversationListRowMenu({
  conversationId,
  pinned,
  archived,
  background,
  copy,
  openInTab,
  startRename,
  askRemove,
  onChangeSelectedArchive,
}: {
  conversationId: string;
  pinned: boolean;
  archived: boolean;
  background: number;
  copy: () => void;
  openInTab?: () => void;
  startRename: () => void;
  askRemove: () => void;
  onChangeSelectedArchive: (archived: boolean) => void;
}) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const togglePin = usePersistCallback(() => service.pin(conversationId, !pinned));
  const archive = usePersistCallback(() => archiveWithFeedback(service, conversationId, !archived));
  const archiveSelection = usePersistCallback(() => onChangeSelectedArchive(!archived));
  const stopBackground = usePersistCallback(async () => {
    const error = await service.stopBackgroundTasks(conversationId);
    if (error) {
      toast.error(t('stopBackgroundFailed'), { description: error.message });
    }
  });

  const items = useMemo<readonly MenuEntry[]>(
    () => [
      ...(openInTab ? [{ id: 'open-tab', label: t('openInNewTab'), onSelect: openInTab }] : []),
      { id: 'pin', label: pinned ? t('unpin') : t('pinConversation'), onSelect: togglePin },
      { id: 'rename', label: t('rename'), onSelect: startRename },
      { id: 'copy', label: t('copyConversationId'), onSelect: copy },
      {
        id: 'archive',
        label: archived ? t('restoreToActiveList') : t('archive'),
        onSelect: archive,
      },
      ...(background > 0
        ? [{ id: 'stop-background', label: t('stopBackgroundTask'), onSelect: stopBackground }]
        : []),
      {
        id: 'remove',
        label: t('deleteConversation'),
        variant: 'destructive',
        onSelect: askRemove,
      },
    ],
    [archived, background, openInTab, pinned, copy, askRemove, startRename, t],
  );
  const selectionItems = useMemo<readonly MenuEntry[]>(
    () => [
      {
        id: 'archive-selection',
        label: t(archived ? 'restoreSelection' : 'archiveSelection'),
        onSelect: archiveSelection,
      },
    ],
    [archived, t],
  );
  return { items, selectionItems, archive, togglePin };
}
