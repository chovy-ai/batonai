import { memo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { CircleAlert, FileText, ImagePlus, LoaderCircle } from '../../icons';
import { formatCharCount } from '../conversation-composer/composer-attachment-utils';
import { Image } from '../image/image';
import type { ConversationSentAttachmentProps } from './conversation-sent-attachment';
import { ConversationSentVideo } from './conversation-sent-video';

export const ConversationSentAttachmentContent = memo(function ConversationSentAttachmentContent(
  props: ConversationSentAttachmentProps & { readonly onPreviewError: () => void },
) {
  const { name, kind, previewText, previewUrl, meta, error, pendingLabel, onPreviewError } = props;
  const t = useTranslator(uiMessages);
  if (kind === 'file') {
    return (
      <>
        <FileText size={12} aria-hidden="true" className="shrink-0 text-muted-foreground" />
        <span className="truncate">{name}</span>
      </>
    );
  }
  const stateLabel = error ?? pendingLabel;
  if (stateLabel) {
    return (
      <span className="flex size-full flex-col items-center justify-center gap-1 px-2 text-center text-caption text-muted-foreground">
        {error ? (
          <CircleAlert size={14} aria-hidden="true" />
        ) : (
          <LoaderCircle size={14} aria-hidden="true" />
        )}
        {error && <span>{t('attachmentPreviewUnavailable')}</span>}
      </span>
    );
  }
  if (kind === 'pasted') {
    return (
      <>
        <span className="-translate-y-[0.1px] line-clamp-1 font-mono leading-4 text-subtle-foreground">
          {previewText?.split('\n')[0] || name}
        </span>
        <span className="mt-0.25 question-key-baseline line-clamp-1 font-mono text-micro leading-4 text-muted-foreground">
          {previewText?.split('\n')[1]}
        </span>
        <span className="mt-[3.5px] flex h-4.75 items-center justify-between gap-2 font-mono text-micro">
          <span className="flex h-full w-13.5 items-center justify-center rounded-sm bg-secondary text-muted-foreground font-semibold">
            PASTED
          </span>
          <span className="text-faint-foreground">
            {meta ?? (props.charCount === undefined ? undefined : formatCharCount(props.charCount))}
          </span>
        </span>
      </>
    );
  }
  if (kind === 'image') {
    return previewUrl ? (
      <Image
        src={previewUrl}
        alt=""
        draggable={false}
        onError={onPreviewError}
        className="size-full object-cover"
      />
    ) : (
      <span className="flex size-full items-center justify-center text-muted-foreground">
        <ImagePlus size={18} aria-hidden="true" />
      </span>
    );
  }
  return (
    <ConversationSentVideo
      previewUrl={previewUrl}
      posterUrl={props.posterUrl}
      duration={props.duration}
      onError={onPreviewError}
    />
  );
});
