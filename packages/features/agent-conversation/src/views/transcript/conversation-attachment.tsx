import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, TruncatedText } from '@batonai/ui/components';
import { FileText } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';
import { ConversationImage } from './conversation-image';

interface Props {
  readonly conversationId: string;
  readonly fileId: string;
  readonly name: string;
  readonly mimeType?: string;
}

export const ConversationAttachment = observer(function ConversationAttachment({
  conversationId,
  fileId,
  name,
  mimeType,
}: Props) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const open = usePersistCallback(() => service.openAttachment(conversationId, fileId, name));
  if (mimeType?.startsWith('image/')) {
    return <ConversationImage conversationId={conversationId} fileId={fileId} label={name} />;
  }
  return (
    <Button
      variant="ghost"
      size="sm"
      aria-label={t('previewAttachmentAria', { name })}
      onClick={open}
    >
      <FileText aria-hidden="true" />
      <div className="min-w-0 max-w-48">
        <TruncatedText text={name} focusable={false} />
      </div>
    </Button>
  );
});
