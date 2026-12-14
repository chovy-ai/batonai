import { memo, useMemo } from 'react';
import { cn } from '../../lib/cn';
import { MarkdownContent } from '../markdown/markdown-content';
import { autolinkPullRequestReferences } from '../markdown/markdown-pr-extensions';

export interface PullRequestMarkdownProps {
  readonly text: string;
  readonly repoBaseUrl?: string;
  readonly onOpenLink?: (href: string, isFile: boolean) => void;
  readonly onPreviewImage?: (src: string, alt?: string) => void;
  readonly onToggleTask?: (taskIndex: number, checked: boolean) => void;
  readonly className?: string;
}

export const PullRequestMarkdown = memo(function PullRequestMarkdown({
  text,
  repoBaseUrl,
  onOpenLink,
  onPreviewImage,
  onToggleTask,
  className,
}: PullRequestMarkdownProps) {
  const resolvedText = useMemo(
    () => autolinkPullRequestReferences(text, repoBaseUrl),
    [repoBaseUrl, text],
  );

  return (
    <MarkdownContent
      text={resolvedText}
      allowRawHtml
      enableGithubEmoji
      onOpenLink={onOpenLink}
      onPreviewImage={onPreviewImage}
      onToggleTask={onToggleTask}
      className={cn(
        'pr-markdown text-sm leading-relaxed [&_[data-slot=markdown-details]]:border-0 [&_[data-markdown-details-summary]]:text-foreground/80 [&_[data-markdown-details-summary]>svg]:text-muted-foreground/60 [&_a[href*="/user-attachments/"]]:inline-flex [&_a[href*="/user-attachments/"]]:items-center [&_a[href*="/user-attachments/"]]:gap-1.5 [&_a[href*="/user-attachments/"]]:rounded-lg [&_a[href*="/user-attachments/"]]:border [&_a[href*="/user-attachments/"]]:border-border/60 [&_a[href*="/user-attachments/"]]:bg-muted/30 [&_a[href*="/user-attachments/"]]:px-2.5 [&_a[href*="/user-attachments/"]]:py-1 [&_a[href*="/user-attachments/"]]:no-underline [&_a[href*="/user-attachments/"]]:hover:bg-muted/60',
        className,
      )}
    />
  );
});
