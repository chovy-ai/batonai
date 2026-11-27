import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, Image, Spinner } from '@batonai/ui/components';
import { CircleAlert, Eye, RotateCcw } from '@batonai/ui/icons';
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
    <div ref={mount} className="baton-conversation min-w-0 max-w-full">
      {image?.status === 'ready' ? (
        <div className="grid w-62.5 max-w-full justify-items-start gap-2.5 rounded-(--baton-radius-media) bg-code px-3 pt-3 pb-2 ring-shadow-divider">
          <Image
            alt={label}
            src={image.url}
            loading="lazy"
            draggable={false}
            className="block h-17 w-full rounded-(--baton-radius-thumbnail) object-cover"
          />
          {conversationId && (
            <span className="flex [&_button]:h-4 [&_button]:gap-1.25 [&_button]:px-0 [&_button]:text-stream-detail [&_button]:text-subtle-foreground">
              <Button
                variant="ghost"
                size="xs"
                aria-label={t('previewAttachmentAria', { name: label })}
                onClick={open}
              >
                <Eye size={12} />
                {t('viewImage')}
              </Button>
            </span>
          )}
        </div>
      ) : image?.status === 'error' ? (
        <div className="grid min-h-14 content-center gap-0.5 rounded-lg bg-destructive-muted px-3.5 py-2 text-stream-detail text-destructive ring-shadow-danger">
          <span role="alert" className="flex items-center gap-1.75 font-medium leading-4.5">
            <CircleAlert size={13} aria-hidden="true" />
            {image.error.message}
          </span>
          <span className="flex ps-5 [&_button]:h-4 [&_button]:px-0 [&_button]:text-micro">
            <Button size="xs" variant="ghost" onClick={retry}>
              <RotateCcw size={11} />
              <span className="font-semibold">{t('retryPreview')}</span>
            </Button>
          </span>
        </div>
      ) : (
        <span
          role="status"
          className="inline-flex min-h-12.5 w-full items-center gap-2 rounded-lg bg-sidebar px-3.5 text-caption text-muted-foreground ring-shadow-divider"
        >
          <Spinner size="sm" />
          {t('loadingImage')}
        </span>
      )}
    </div>
  );
});
