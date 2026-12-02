import { usePersistCallback } from '@batonai/ui';
import { setListArchiveWithFeedback, toast } from '@batonai/ui/components';
import type { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';

export async function archiveWithFeedback(
  service: IAgentConversationService,
  conversationId: string,
  archived: boolean,
): Promise<void> {
  const error = await service.archive(conversationId, archived);
  if (error) {
    toast.error(conversationMessages.t(archived ? 'archiveFailed' : 'unarchiveFailed'), {
      description: error.message,
    });
    return;
  }
  toast.success(conversationMessages.t(archived ? 'archivedSuccess' : 'unarchivedSuccess'), {
    id: `conversation-archive:${conversationId}`,
    action: {
      label: conversationMessages.t('undo'),
      onClick: async () => {
        const error = await service.archive(conversationId, !archived);
        if (error) {
          toast.error(conversationMessages.t('undoFailed'), { description: error.message });
        }
      },
    },
  });
}

export function useConversationArchiveSelection(
  service: IAgentConversationService,
  selected: ReadonlySet<string>,
  clear: () => void,
) {
  const { summaries } = service.list;
  const active: string[] = [];
  const archived: string[] = [];
  for (const id of selected) {
    const row = summaries.get(id);
    if (row) {
      (row.archived ? archived : active).push(id);
    }
  }
  const changeArchive = usePersistCallback((archive: boolean) => {
    clear();
    void setListArchiveWithFeedback(
      'conversation-list-archive',
      archive ? active : archived,
      archive,
      async (id, next) => (await service.archive(id, next))?.message,
    );
  });
  return { changeArchive, canArchive: active.length > 0, canRestore: archived.length > 0 };
}
