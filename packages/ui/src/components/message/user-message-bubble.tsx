import { memo, useMemo, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { useTallEnoughToFold } from '../../hooks/use-tall-enough-to-fold';
import { ChevronDown, ChevronUp, Redo2 } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { AssistantCitationEmbed } from '../citation/assistant-citation-embed';
import type { AssistantCitation } from '../citation/assistant-citation-types';
import { ResponseReplyCard } from '../citation/response-reply-card';
import { MarkdownContent } from '../markdown/markdown-content';
import { findRevealRef } from '../markdown/markdown-find-context';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import type { ImageLightboxItem } from './image-lightbox';
import {
  type UserMessageBubbleProps as BaseUserMessageBubbleProps,
  type UserMessageAttachment,
  UserMessageAttachments,
  type UserMessagePathRef,
} from './user-message-attachments';
import { UserMessageFooter } from './user-message-footer';
import { UserMessageMedia } from './user-message-media';

export interface UserMessageBubbleProps extends BaseUserMessageBubbleProps {
  readonly resolveWorkspaceImage?: (src: string) => Promise<string | undefined>;
  readonly onPreviewGallery?: (images: readonly ImageLightboxItem[], index: number) => void;
}

export type { UserMessageAttachment, UserMessagePathRef };

const EMPTY_ATTACHMENTS: readonly UserMessageAttachment[] = [];
const EMPTY_PATHS: readonly UserMessagePathRef[] = [];
const EMPTY_CITATIONS: readonly AssistantCitation[] = [];

const FOLD_MASK_STYLE = {
  maskImage: 'linear-gradient(to bottom, black calc(100% - 1.75rem), transparent)',
  WebkitMaskImage: 'linear-gradient(to bottom, black calc(100% - 1.75rem), transparent)',
} as const;

export const UserMessageBubble = memo(function UserMessageBubble({
  text,
  attachments = EMPTY_ATTACHMENTS,
  paths = EMPTY_PATHS,
  citations = EMPTY_CITATIONS,
  replyRecord,
  cwd,
  steered = false,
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
  onJumpToCitation,
  onCopy,
  resolveWorkspaceImage,
}: UserMessageBubbleProps) {
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const tallEnough = useTallEnoughToFold(contentRef);

  const trimmed = text.trim();
  const imageItems = useMemo(
    () =>
      attachments
        .filter((f): f is UserMessageAttachment & { url: string } => Boolean(f.isImage && f.url))
        .map((f) => ({ id: f.id, name: f.name, url: f.url })),
    [attachments],
  );
  const nonImageFiles = useMemo(
    () => attachments.filter((f) => !(f.isImage && f.url)),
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
  const handleToggleExpand = usePersistCallback(() => setExpanded((prev) => !prev));
  const handleRevealForFind = usePersistCallback(() => setExpanded(true));
  const handlePreviewMedia = usePersistCallback((src: string, alt?: string, index: number = 0) => {
    if (onPreviewGallery && imageItems.length > 0) {
      const items = imageItems.map((img) => ({ src: img.url, alt: img.name, name: img.name }));
      onPreviewGallery(items, index);
      return;
    }
    onPreviewImage?.(src, alt, index);
  });
  const foldRevealRef = useMemo(() => findRevealRef(handleRevealForFind), []);
  const isFolded = tallEnough && !expanded;
  const ExpandIcon = expanded ? ChevronUp : ChevronDown;

  return (
    <div
      data-slot="user-message-bubble"
      data-thread-find-text="true"
      className={cn('group/user flex flex-col items-end gap-1', groupedWithNext && 'pb-0.5')}
    >
      <UserMessageMedia
        images={imageItems}
        onPreviewImage={onPreviewGallery || onPreviewImage ? handlePreviewMedia : undefined}
      />

      <div
        ref={foldRevealRef}
        data-thread-find-fold={isFolded ? 'true' : undefined}
        className={cn(
          'max-w-[85%] rounded-2xl bg-message px-3.5 py-2.5 text-sm leading-relaxed text-message-foreground',
          groupedWithPrevious && 'rounded-tr-md',
          groupedWithNext && 'rounded-br-md',
          highlighted && 'ring-2 ring-ring',
        )}
      >
        {steered ? (
          <div className="mb-1.5 flex items-center">
            <SharedTooltipTrigger label={steeredTooltip}>
              <span className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-background/50 px-2 py-0.5 text-2xs font-medium text-secondary-foreground">
                <Redo2 className="size-3" aria-hidden />
                <span>{steeredLabel}</span>
              </span>
            </SharedTooltipTrigger>
          </div>
        ) : null}

        {replyRecord ? (
          <ResponseReplyCard
            record={replyRecord}
            leading
            trailing={!trimmed && citations.length === 0}
            onJumpToSource={onJumpToCitation}
          />
        ) : null}

        {citations.map((citation, idx) => (
          <AssistantCitationEmbed
            key={citation.id}
            citation={citation}
            leading={idx === 0 && !replyRecord}
            trailing={idx === citations.length - 1 && !trimmed}
            onJumpToSource={onJumpToCitation}
          />
        ))}

        <UserMessageAttachments files={nonImageFiles} paths={paths} />

        {trimmed ? (
          <div
            ref={contentRef}
            style={isFolded ? FOLD_MASK_STYLE : undefined}
            className={cn(isFolded && 'max-h-44 overflow-hidden')}
          >
            <MarkdownContent
              text={trimmed}
              allowRawHtml={false}
              cwd={cwd}
              onOpenLink={onOpenLink}
              onPreviewImage={onPreviewImage}
              resolveWorkspaceImage={resolveWorkspaceImage}
              className="user-message-markdown text-message-foreground"
            />
          </div>
        ) : null}

        {tallEnough ? (
          <div className="mt-1 flex justify-end">
            <Button variant="ghost" size="xs" onClick={handleToggleExpand}>
              <ExpandIcon className="size-3.5" aria-hidden />
              <span>{expanded ? collapseLabel : expandLabel}</span>
            </Button>
          </div>
        ) : null}
      </div>

      <UserMessageFooter
        timestamp={timestamp}
        fullTimestamp={fullTimestamp}
        copied={copied}
        copyLabel={copyLabel}
        copiedLabel={copiedLabel}
        onCopy={handleCopy}
      />
    </div>
  );
});
