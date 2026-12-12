import { memo } from 'react';
import { cn } from '../../lib/cn';
import { MarkdownContent } from '../markdown/markdown-content';

export interface PullRequestMarkdownProps {
  readonly text: string;
  readonly onOpenLink?: (href: string, isFile: boolean) => void;
  readonly onPreviewImage?: (src: string, alt?: string) => void;
  readonly onToggleTask?: (taskIndex: number, checked: boolean) => void;
  readonly className?: string;
}

export const PullRequestMarkdown = memo(function PullRequestMarkdown({
  text,
  onOpenLink,
  onPreviewImage,
  onToggleTask,
  className,
}: PullRequestMarkdownProps) {
  return (
    <MarkdownContent
      text={text}
      allowRawHtml
      enableGithubEmoji
      onOpenLink={onOpenLink}
      onPreviewImage={onPreviewImage}
      onToggleTask={onToggleTask}
      className={cn('text-sm leading-relaxed', className)}
    />
  );
});
