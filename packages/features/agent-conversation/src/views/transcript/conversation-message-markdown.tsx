import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { ConversationMarkdown, toast } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';

interface Props {
  readonly conversationId: string;
  readonly text: string;
}

export const ConversationMessageMarkdown = observer(function ConversationMessageMarkdown({
  conversationId,
  text,
}: Props) {
  const service = useService(IAgentConversationService);
  const openPath = usePersistCallback(async (path: string) => {
    const failure = await service.openTranscriptResource(conversationId, path);
    if (failure) {
      toast.error('无法访问此文件', {
        id: 'transcript-file-access',
        description: failure.message,
      });
    }
  });
  return <ConversationMarkdown text={text} onOpenResource={openPath} />;
});
