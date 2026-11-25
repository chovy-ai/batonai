import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, Image, Spinner } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';

interface ConversationImageProps {
  readonly fileId: string;
  readonly label: string;
  readonly conversationId?: string;
}

export const ConversationImage = observer(function ConversationImage({
  fileId,
  label,
  conversationId,
}: ConversationImageProps) {
  const t = useTranslator(conversationMessages);
  const conversations = useService(IAgentConversationService);
  const image = conversations.image(fileId);
  const mount = useMemo(
    () => (node: HTMLDivElement | null) => {
      if (node) {
        const hold = conversations.holdImage(fileId);
        return () => hold.dispose();
      }
    },
    [conversations, fileId],
  );
  const retry = usePersistCallback(() => conversations.retryImage(fileId));
  const open = usePersistCallback(() => {
    if (conversationId) {
      conversations.openAttachment(conversationId, fileId, label);
    }
  });
  return (
    <div ref={mount} className="min-w-0 max-w-full">
      {image?.status === 'ready' ? (
        <div className="grid justify-items-start gap-1">
          <Image
            alt={label}
            src={image.url}
            loading="lazy"
            draggable={false}
            className="block max-h-72 max-w-full rounded-lg object-contain"
          />
          {conversationId && (
            <Button
              variant="ghost"
              size="xs"
              aria-label={t('previewAttachmentAria', { name: label })}
              onClick={open}
            >
              {t('viewImage')}
            </Button>
          )}
        </div>
      ) : image?.status === 'error' ? (
        <div className="flex flex-wrap items-center gap-2 text-caption text-muted-foreground">
          <span role="alert">{image.error.message}</span>
          <Button size="xs" variant="ghost" onClick={retry}>
            {t('retryPreview')}
          </Button>
        </div>
      ) : (
        <span
          role="status"
          className="inline-flex items-center gap-2 text-caption text-muted-foreground"
        >
          <Spinner size="sm" />
          {t('loadingImage')}
        </span>
      )}
    </div>
  );
});
