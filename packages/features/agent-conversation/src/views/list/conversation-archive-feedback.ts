import { toast } from '@batonai/ui/components';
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
