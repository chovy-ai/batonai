import { memo, useEffect, useMemo } from 'react';
import { cn } from '../../lib/cn';
import { MarkdownBlock } from './markdown-block';
import { collectDuplicateBasenames } from './markdown-file-link-utils';
import {
  markStreamingShown,
  shownStreamingIds,
  splitMarkdownBlocks,
} from './markdown-stream-blocks';

export interface MarkdownContentProps {
  readonly text: string;
  readonly inline?: boolean;
  readonly streaming?: boolean;
  readonly streamingId?: string;
  readonly allowRawHtml?: boolean;
  readonly headingLevelOffset?: number;
  readonly cwd?: string;
  readonly copyLabel?: string;
  readonly copiedLabel?: string;
  readonly wrapLabel?: string;
  readonly onOpenLink?: (href: string, isFile: boolean) => void;
  readonly onPreviewImage?: (src: string, alt?: string) => void;
  readonly onRunShellCommand?: (command: string) => void;
  readonly onToggleTask?: (taskIndex: number, checked: boolean) => void;
  readonly enableGithubEmoji?: boolean;
  readonly resolveWorkspaceImage?: (src: string) => Promise<string | undefined>;
  readonly className?: string;
}

export const MarkdownContent = memo(function MarkdownContent({
  text,
  inline = false,
  streaming = false,
  streamingId,
  allowRawHtml = true,
  headingLevelOffset = 0,
  cwd,
  copyLabel,
  copiedLabel,
  wrapLabel,
  onOpenLink,
  onPreviewImage,
  onRunShellCommand,
  onToggleTask,
  enableGithubEmoji = false,
  resolveWorkspaceImage,
  className,
}: MarkdownContentProps) {
  const alreadyShown = Boolean(streamingId && shownStreamingIds.has(streamingId));
  const animateStreaming = streaming && !alreadyShown;

  useEffect(() => {
    if (!streaming && streamingId) {
      markStreamingShown(streamingId);
    }
  }, [streaming, streamingId]);

  const blocks = useMemo(() => (streaming ? splitMarkdownBlocks(text) : [text]), [streaming, text]);

  const duplicateBasenames = useMemo(() => collectDuplicateBasenames(text), [text]);

  if (inline) {
    return (
      <span
        data-slot="markdown-content"
        className={cn('chat-markdown-inline inline min-w-0 [&_p]:inline [&_p]:m-0', className)}
      >
        <MarkdownBlock
          text={text}
          streaming={false}
          allowRawHtml={false}
          headingLevelOffset={headingLevelOffset}
          cwd={cwd}
          duplicateBasenames={duplicateBasenames}
          onOpenLink={onOpenLink}
          enableGithubEmoji={enableGithubEmoji}
        />
      </span>
    );
  }

  return (
    <div
      data-slot="markdown-content"
      data-streaming={animateStreaming ? 'true' : undefined}
      className={cn('chat-markdown min-w-0 text-sm leading-relaxed text-foreground/90', className)}
    >
      {blocks.map((block, index) => (
        <MarkdownBlock
          key={streaming ? `stream-block-${index}` : 'static-block'}
          text={block}
          streaming={streaming && index === blocks.length - 1}
          allowRawHtml={allowRawHtml}
          headingLevelOffset={headingLevelOffset}
          cwd={cwd}
          duplicateBasenames={duplicateBasenames}
          copyLabel={copyLabel}
          copiedLabel={copiedLabel}
          wrapLabel={wrapLabel}
          onOpenLink={onOpenLink}
          onPreviewImage={onPreviewImage}
          onRunShellCommand={onRunShellCommand}
          onToggleTask={onToggleTask}
          enableGithubEmoji={enableGithubEmoji}
          resolveWorkspaceImage={resolveWorkspaceImage}
        />
      ))}
    </div>
  );
});
