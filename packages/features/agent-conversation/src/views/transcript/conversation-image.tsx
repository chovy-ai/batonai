import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, Image, Spinner } from '@batonai/ui/components';
import { CircleAlert, Eye, RotateCcw } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type SyntheticEvent, useMemo, useState } from 'react';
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
  const [dimensions, setDimensions] = useState<{ url: string; width: number; height: number }>();
  const loaded = usePersistCallback((event: SyntheticEvent<HTMLImageElement>) => {
    const node = event.currentTarget;
    setDimensions({ url: node.src, width: node.naturalWidth, height: node.naturalHeight });
  });
  const metadata =
    image?.status === 'ready' && dimensions?.url === image.url
      ? [
          image.mimeType?.split('/').at(-1)?.split('+')[0]?.toUpperCase(),
          `${dimensions.width}×${dimensions.height}`,
        ]
          .filter(Boolean)
          .join(' · ')
      : undefined;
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
    <div
      ref={mount}
      data-slot="conversation-image"
      className="baton-conversation min-w-0 max-w-full"
    >
      {image?.status === 'ready' ? (
        <div className="grid w-68 max-w-full gap-2.5 rounded-(--baton-radius-media) bg-code px-3 pt-3 pb-2.5 ring-shadow-divider">
          <Image
            alt={label}
            src={image.url}
            loading="lazy"
            onLoad={loaded}
            draggable={false}
            className="block h-19 w-full rounded-(--baton-radius-thumbnail) object-cover"
          />
          {conversationId && (
            <span className="flex w-full min-w-0 items-center gap-2 [&_button]:h-5 [&_button]:gap-1.5 [&_button]:px-0 [&_button]:text-stream-action [&_button]:text-subtle-foreground">
              <Button
                variant="ghost"
                size="xs"
                aria-label={t('previewAttachmentAria', { name: label })}
                onClick={open}
              >
                <Eye size={14} />
                <span className="-translate-y-px">{t('viewImage')}</span>
              </Button>
              {metadata && (
                <span
                  data-slot="conversation-image-metadata"
                  className="ms-auto font-mono text-stream-timestamp text-faint-foreground"
                >
                  {metadata}
                </span>
              )}
            </span>
          )}
        </div>
      ) : image?.status === 'error' ? (
        <div className="grid min-h-16.5 content-center gap-1.5 rounded-lg bg-destructive-muted px-3.5 py-2 text-stream-action text-destructive ring-shadow-danger">
          <span role="alert" className="flex items-center gap-2 font-medium leading-4.5">
            <CircleAlert size={14} aria-hidden="true" />
            {image.error.message}
          </span>
          <span className="flex [&_button]:h-6.5 [&_button]:gap-1.5 [&_button]:px-2.5 [&_button]:text-caption">
            <Button size="xs" variant="outline" onClick={retry}>
              <RotateCcw size={13} className="size-3.25" />
              <span className="stream-control-baseline font-semibold">{t('retryPreview')}</span>
            </Button>
          </span>
        </div>
      ) : (
        <span
          role="status"
          className="inline-flex min-h-13.5 w-full items-center gap-2 rounded-lg bg-sidebar px-3.5 text-label text-muted-foreground ring-shadow-divider"
        >
          <span className="text-info-foreground [&_svg]:size-3.5">
            <Spinner size="sm" />
          </span>
          {t('loadingImage')}
        </span>
      )}
    </div>
  );
});
