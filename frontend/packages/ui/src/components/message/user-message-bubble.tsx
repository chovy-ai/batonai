import { memo, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Redo2 } from '../../icons';
import { cn } from '../../lib/cn';
import type { AssistantCitation } from '../citation/assistant-citation-types';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import type { ImageLightboxItem } from './image-lightbox';
import {
  type UserMessageBubbleProps as BaseUserMessageBubbleProps,
  type UserMessageAttachment,
  UserMessageAttachments,
  type UserMessagePathRef,
} from './user-message-attachments';
import { UserMessageBody } from './user-message-body';
import { computeUserBubbleLayout, splitUserAttachments } from './user-message-bubble-helpers';
import { UserMessageFileCards } from './user-message-file-cards';
import { UserMessageFooter } from './user-message-footer';
import { UserMessageMedia } from './user-message-media';
import { UserMessageReplySection } from './user-message-reply-section';

export interface UserMessageBubbleProps extends BaseUserMessageBubbleProps {
  readonly resolveWorkspaceImage?: (src: string) => Promise<string | undefined>;
  readonly onPreviewGallery?: (images: readonly ImageLightboxItem[], index: number) => void;
}

export type { UserMessageAttachment, UserMessagePathRef };

const EMPTY_ATTACHMENTS: readonly UserMessageAttachment[] = [];
const EMPTY_PATHS: readonly UserMessagePathRef[] = [];
const EMPTY_CITATIONS: readonly AssistantCitation[] = [];

export const UserMessageBubble = memo(function UserMessageBubble({
  text,
  attachments = EMPTY_ATTACHMENTS,
  paths = EMPTY_PATHS,
  citations = EMPTY_CITATIONS,
  replyRecord,
  cwd,
  steered = false,
  continuesSteer = false,
  steeredLabel = 'Steer',
  steeredTooltip = 'Sent while the assistant was running to steer the current turn',
  groupedWithPrevious = false,
  groupedWithNext = false,
  copyLabel = 'Copy',
  copiedLabel = 'Copied',
  expandLabel = 'Show full message',
  collapseLabel = 'Show less',
  timestamp,
  fullTimestamp,
  highlighted = false,
  onOpenLink,
  onPreviewImage,
  onPreviewGallery,
  onOpenFile,
  onDownloadFile,
  onJumpToCitation,
  onCopy,
  resolveWorkspaceImage,
}: UserMessageBubbleProps) {
  const [copied, setCopied] = useState(false);
  const trimmed = text.trim();
  const { images: imageItems, files: nonImageFiles } = useMemo(
    () => splitUserAttachments(attachments),
    [attachments],
  );
  const handleCopy = usePersistCallback(() => {
    if (onCopy) {
      onCopy(trimmed);
    } else {
      void navigator.clipboard?.writeText(trimmed);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  });
  const handlePreviewMedia = usePersistCallback((src: string, alt?: string, index: number = 0) => {
    if (onPreviewGallery && imageItems.length > 0) {
      const items = imageItems.map((img) => ({ src: img.url, alt: img.name, name: img.name }));
      onPreviewGallery(items, index);
      return;
    }
    onPreviewImage?.(src, alt, index);
  });

  const layout = computeUserBubbleLayout({
    trimmed,
    imageCount: imageItems.length,
    fileCount: nonImageFiles.length,
    replyRecord,
    citations,
    paths,
    groupedWithPrevious,
    groupedWithNext,
  });
  const footerProps = {
    timestamp,
    fullTimestamp,
    copied,
    copyLabel,
    copiedLabel,
    showCopy: trimmed.length > 0,
    onCopy: handleCopy,
  };
  const previewHandler = onPreviewGallery || onPreviewImage ? handlePreviewMedia : undefined;

  return (
    <div
      data-slot="user-message-bubble"
      data-thread-find-text="true"
      className={cn(
        'group/user @container flex flex-col items-end gap-1',
        groupedWithNext && 'pb-0.5',
      )}
    >
      {steered && !continuesSteer ? (
        <SharedTooltipTrigger label={steeredTooltip}>
          <div
            data-user-message-intent="steer"
            className="me-1 flex items-center justify-end gap-1 text-xs leading-none text-muted-foreground"
          >
            <Redo2 className="size-3" aria-hidden />
            <span>{steeredLabel}</span>
          </div>
        </SharedTooltipTrigger>
      ) : null}
      {imageItems.length > 0 ? (
        <div className="flex max-w-[80%] justify-end">
          <UserMessageMedia
            images={imageItems}
            cornerClassName={layout.mediaCornerClass}
            onPreviewImage={previewHandler}
          />
        </div>
      ) : null}
      <UserMessageFileCards
        files={nonImageFiles}
        firstCardClassName={layout.firstFileCornerClass}
        lastCardClassName={layout.lastFileCornerClass}
        onOpenFile={onOpenFile}
        onDownloadFile={onDownloadFile}
      />
      {layout.hasBubbleContent ? (
        <div
          data-user-message-bubble=""
          className={cn(
            'relative min-w-0 max-w-[80%] rounded-2xl bg-message p-3 text-sm leading-relaxed text-message-foreground',
            layout.bubbleCornerClass,
            highlighted && 'ring-2 ring-ring',
          )}
        >
          <UserMessageReplySection
            replyRecord={replyRecord}
            citations={citations}
            hasText={trimmed.length > 0}
            onJumpToCitation={onJumpToCitation}
          />
          <UserMessageAttachments files={EMPTY_ATTACHMENTS} paths={paths} />
          <UserMessageBody
            text={trimmed}
            cwd={cwd}
            expandLabel={expandLabel}
            collapseLabel={collapseLabel}
            onOpenLink={onOpenLink}
            onPreviewImage={onPreviewImage}
            resolveWorkspaceImage={resolveWorkspaceImage}
          />
          {layout.floatActions ? (
            <UserMessageFooter
              {...footerProps}
              floating
              className="absolute end-full top-1/2 me-2 hidden w-max max-w-[calc(20cqw-0.5rem)] -translate-y-1/2 @min-[37rem]:flex"
            />
          ) : null}
        </div>
      ) : null}
      <UserMessageFooter
        {...footerProps}
        className={cn('pe-1', layout.floatActions && '@min-[37rem]:hidden')}
      />
    </div>
  );
});
