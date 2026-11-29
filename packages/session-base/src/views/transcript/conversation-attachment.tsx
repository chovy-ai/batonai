import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, TruncatedText } from '@batonai/ui/components';
import { FileText } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { ISessionBaseService } from '../../session-base/session-base.interface';
import { conversationMessages } from '../i18n';
import { ConversationImage } from './conversation-image';

interface Props {
  readonly sessionKey: string;
  readonly fileId: string;
  readonly name: string;
  readonly mimeType?: string;
}

export const ConversationAttachment = observer(function ConversationAttachment({
  sessionKey,
  fileId,
  name,
  mimeType,
}: Props) {
  const t = useTranslator(conversationMessages);
  const service = useService(ISessionBaseService);
  const open = usePersistCallback(() => service.openAttachment(sessionKey, fileId, name));
  if (mimeType?.startsWith('image/')) {
    return <ConversationImage sessionKey={sessionKey} fileId={fileId} label={name} />;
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
