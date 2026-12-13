import { memo, useMemo, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { useTallEnoughToFold } from '../../hooks/use-tall-enough-to-fold';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { MarkdownContent } from '../markdown/markdown-content';
import { findRevealRef } from '../markdown/markdown-find-context';

export interface UserMessageBodyProps {
  readonly text: string;
  readonly cwd?: string;
  readonly expandLabel: string;
  readonly collapseLabel: string;
  readonly onOpenLink?: (href: string, isFile: boolean) => void;
  readonly onPreviewImage?: (src: string, alt?: string, index?: number) => void;
  readonly resolveWorkspaceImage?: (src: string) => Promise<string | undefined>;
}

const FOLD_MASK_STYLE = {
  maskImage: 'linear-gradient(to bottom, black calc(100% - 1.75rem), transparent)',
  WebkitMaskImage: 'linear-gradient(to bottom, black calc(100% - 1.75rem), transparent)',
} as const;

export const UserMessageBody = memo(function UserMessageBody({
  text,
  cwd,
  expandLabel,
  collapseLabel,
  onOpenLink,
  onPreviewImage,
  resolveWorkspaceImage,
}: UserMessageBodyProps) {
  const [expanded, setExpanded] = useState(false);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const tallEnough = useTallEnoughToFold(contentRef, 22, text.length > 0);
  const handleToggleExpand = usePersistCallback(() => setExpanded((prev) => !prev));
  const handleRevealForFind = usePersistCallback(() => setExpanded(true));
  const foldRevealRef = useMemo(() => findRevealRef(handleRevealForFind), []);
  const isFolded = tallEnough && !expanded;

  if (!text) {
    return null;
  }

  return (
    <>
      <div
        ref={foldRevealRef}
        data-thread-find-fold={isFolded ? 'true' : undefined}
        style={isFolded ? FOLD_MASK_STYLE : undefined}
        className={cn('relative', isFolded && 'max-h-44 overflow-hidden')}
      >
        <div ref={contentRef}>
          <MarkdownContent
            text={text}
            allowRawHtml={false}
            cwd={cwd}
            onOpenLink={onOpenLink}
            onPreviewImage={onPreviewImage}
            resolveWorkspaceImage={resolveWorkspaceImage}
            className="user-message-markdown text-message-foreground"
          />
        </div>
      </div>
      {tallEnough ? (
        <div className="mt-1.5 flex justify-end">
          <Button variant="ghost-muted" size="xs" onClick={handleToggleExpand}>
            {expanded ? collapseLabel : expandLabel}
          </Button>
        </div>
      ) : null}
    </>
  );
});
