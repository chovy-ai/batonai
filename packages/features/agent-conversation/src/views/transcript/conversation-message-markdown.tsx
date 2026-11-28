import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { ConversationMarkdown, toast } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';

interface Props {
  readonly conversationId: string;
  readonly text: string;
  readonly streaming?: boolean;
}

export const ConversationMessageMarkdown = observer(function ConversationMessageMarkdown({
  conversationId,
  text,
  streaming,
}: Props) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const openPath = usePersistCallback(async (path: string) => {
    const failure = await service.openTranscriptResource(conversationId, path);
    if (failure) {
      toast.error(t('cannotAccessFile'), {
        id: 'transcript-file-access',
        description: failure.message,
      });
    }
  });
  return <ConversationMarkdown text={text} streaming={streaming} onOpenResource={openPath} />;
});
