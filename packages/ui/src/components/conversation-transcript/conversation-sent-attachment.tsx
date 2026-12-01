import { type MouseEvent, memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { cn } from '../../lib/cn';
import { ConversationSentAttachmentContent } from './conversation-sent-attachment-content';

export interface ConversationSentAttachmentProps {
  readonly name: string;
  readonly kind: 'pasted' | 'image' | 'video' | 'file';
  readonly previewUrl?: string;
  readonly posterUrl?: string;
  readonly previewText?: string;
  readonly meta?: string;
  readonly charCount?: number;
  readonly duration?: string;
  readonly pendingLabel?: string;
  readonly error?: string;
  readonly onOpen: (trigger: HTMLButtonElement) => void;
  readonly onRetryPreview?: () => void;
}

/** Sent attachments retain their own preview above the bubble; ordinary files remain inline. */
export const ConversationSentAttachment = memo(function ConversationSentAttachment(
  props: ConversationSentAttachmentProps,
) {
  const { name, kind, previewUrl, posterUrl, error, pendingLabel, onOpen, onRetryPreview } = props;
  const t = useTranslator(uiMessages);
  const [failedUrl, setFailedUrl] = useState<string>();
  const url = previewUrl ?? posterUrl;
  const decodeFailed = Boolean(url && failedUrl === url);
  const failure = error ?? (decodeFailed ? t('attachmentPreviewUnavailable') : undefined);
  const stateLabel = failure ? t('attachmentPreviewUnavailable') : pendingLabel;
  const fail = usePersistCallback(() => setFailedUrl(url));
  const open = usePersistCallback(({ currentTarget }: MouseEvent<HTMLButtonElement>) => {
    if (decodeFailed && onRetryPreview) {
      setFailedUrl(undefined);
      onRetryPreview();
    } else {
      onOpen(currentTarget);
    }
  });
  return (
    <button
      type="button"
      data-slot="conversation-sent-attachment"
      data-kind={kind}
      aria-label={stateLabel ? [name, stateLabel].join(': ') : undefined}
      aria-description={error}
      onClick={open}
      className={cn(
        'baton-conversation relative shrink-0 overflow-hidden text-start font-normal ring-shadow-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        kind === 'file'
          ? 'inline-flex h-6 w-[calc-size(max-content,round(nearest,size,1px))] max-w-full items-center gap-1.25 rounded-(--baton-radius-inline-reference) bg-background px-2 font-mono text-stream-timestamp font-semibold text-subtle-foreground'
          : 'h-18 rounded-(--baton-radius-panel-compact)',
        kind === 'pasted' &&
          'grid w-49 content-start bg-attachment px-3 pt-2 text-stream-timestamp',
        kind === 'image' && 'w-21.5 bg-code',
        kind === 'video' && 'w-23.5 bg-code-header',
      )}
    >
      {kind !== 'file' && <span className="sr-only">{name}</span>}
      <ConversationSentAttachmentContent {...props} error={failure} onPreviewError={fail} />
    </button>
  );
});
