import { toast } from '@batonai/ui/components';
import type { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';

export async function archiveWithFeedback(
  service: IAgentConversationService,
  conversationId: string,
  archived: boolean,
): Promise<void> {
  const error = await service.archive(conversationId, archived);
  if (error) {
    toast.error(archived ? '无法归档对话' : '无法取消归档', { description: error.message });
    return;
  }
  toast.success(archived ? '已归档对话' : '已取消归档', {
    id: `conversation-archive:${conversationId}`,
    action: {
      label: '撤销',
      onClick: async () => {
        const error = await service.archive(conversationId, !archived);
        if (error) {
          toast.error('无法撤销', { description: error.message });
        }
      },
    },
  });
}
