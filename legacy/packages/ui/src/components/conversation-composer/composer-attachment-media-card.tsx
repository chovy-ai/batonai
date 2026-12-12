import { type MouseEvent, memo } from 'react';
import { ImagePlus, Play } from '../../icons';
import { Image } from '../image/image';
import { AttachmentDismissButton } from './composer-attachment-dismiss-button';
import { isVideoStreamUrl } from './composer-attachment-utils';
import type { ComposerAttachment } from './conversation-composer-types';

export interface ComposerAttachmentMediaCardProps {
  readonly item: ComposerAttachment;
  readonly kind: 'image' | 'video';
  readonly readOnly: boolean;
  readonly onRemove?: (event: MouseEvent<HTMLButtonElement>) => void;
}

export const ComposerAttachmentMediaCard = memo(function ComposerAttachmentMediaCard({
  item,
  kind,
  readOnly,
  onRemove,
}: ComposerAttachmentMediaCardProps) {
  if (kind === 'image') {
    return (
      <div
        data-slot="composer-attachment-image"
        className="relative size-(--baton-height-attachment-card) overflow-hidden rounded-(--baton-radius-sheet) bg-attachment forced-colors:border forced-colors:border-border"
      >
        {item.previewUrl ? (
          <Image src={item.previewUrl} alt={item.name} className="size-full object-cover" />
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-1 px-1.5 text-muted-foreground">
            <ImagePlus size={18} aria-hidden="true" />
            <span className="max-w-full truncate text-micro">{item.name}</span>
          </div>
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-(--baton-radius-sheet) ring-shadow-control"
        />
        {onRemove && !readOnly && (
          <AttachmentDismissButton
            id={item.id}
            name={item.name}
            variant="media"
            onRemove={onRemove}
          />
        )}
      </div>
    );
  }

  const hasPreview = Boolean(item.previewUrl);
  const streamVideo = hasPreview && item.previewUrl ? isVideoStreamUrl(item.previewUrl) : false;

  return (
    <div
      data-slot="composer-attachment-video"
      className="relative h-(--baton-height-attachment-card) w-(--baton-width-video-card) overflow-hidden rounded-(--baton-radius-sheet) bg-attachment forced-colors:border forced-colors:border-border"
    >
      {item.previewUrl ? (
        streamVideo ? (
          <video
            src={item.previewUrl}
            muted
            playsInline
            preload="metadata"
            aria-label={item.name}
            className="size-full object-cover"
          />
        ) : (
          <Image src={item.previewUrl} alt={item.name} className="size-full object-cover" />
        )
      ) : (
        <div className="flex size-full items-center justify-center bg-secondary text-muted-foreground">
          <span className="sr-only">{item.name}</span>
        </div>
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-media-scrim via-transparent to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-(--baton-radius-sheet) ring-shadow-control"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-[calc(50%-2px)] left-1/2 flex size-6.5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full ring-shadow-composer-video-play forced-colors:border forced-colors:border-media-frosted bg-media-badge text-media-badge-foreground backdrop-blur-xs"
      >
        <Play size={12} weight="fill" className="ml-0.5" />
      </span>
      {item.duration && (
        <span className="pointer-events-none absolute bottom-1.5 left-1.5 inline-flex h-4 w-9.5 items-center justify-center rounded-(--baton-radius-project-compact) bg-media-badge font-mono text-micro leading-none font-semibold text-media-badge-foreground tabular-nums">
          {item.duration}
        </span>
      )}
      {onRemove && !readOnly && (
        <AttachmentDismissButton
          id={item.id}
          name={item.name}
          variant="media"
          onRemove={onRemove}
        />
      )}
    </div>
  );
});
