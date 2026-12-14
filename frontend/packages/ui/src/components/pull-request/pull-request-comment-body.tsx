import { memo, useEffect, useId, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { PullRequestMarkdown, type PullRequestMarkdownProps } from './pull-request-markdown';
import { BoundedStateCache } from './pull-request-section-logic';

const COLLAPSE_HEIGHT_PX = 240;
const expandedCommentsCache = new BoundedStateCache<boolean>(256);

export interface PullRequestCommentBodyProps extends PullRequestMarkdownProps {
  readonly expandedKey: string;
  readonly showFullLabel?: string;
  readonly showLessLabel?: string;
}

export const PullRequestCommentBody = memo(function PullRequestCommentBody({
  className,
  expandedKey,
  showFullLabel = 'Show full comment',
  showLessLabel = 'Show less',
  ...markdownProps
}: PullRequestCommentBodyProps) {
  const [expanded, setExpandedState] = useState(
    () => expandedCommentsCache.get(expandedKey) ?? false,
  );
  const [scopedKey, setScopedKey] = useState(expandedKey);
  if (scopedKey !== expandedKey) {
    setScopedKey(expandedKey);
    setExpandedState(expandedCommentsCache.get(expandedKey) ?? false);
  }

  const [overflowing, setOverflowing] = useState(false);
  const clipRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    const node = contentRef.current;
    if (!node) {
      return;
    }
    const updateHeight = (height: number) => {
      setOverflowing(height > COLLAPSE_HEIGHT_PX);
    };
    updateHeight(node.getBoundingClientRect().height);
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        updateHeight(entry.contentRect.height);
      }
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const setExpanded = usePersistCallback((next: boolean) => {
    expandedCommentsCache.set(expandedKey, next);
    setExpandedState(next);
  });

  const handleFocusCapture = usePersistCallback(() => {
    if (!expanded && overflowing) {
      setExpanded(true);
    }
  });

  const handleToggle = usePersistCallback(() => {
    if (expanded) {
      clipRef.current?.scrollIntoView({ block: 'nearest' });
    }
    setExpanded(!expanded);
  });

  return (
    <div className={cn('min-w-0', className)}>
      <div
        ref={clipRef}
        id={id}
        className={cn('relative', !expanded && 'max-h-[240px] overflow-hidden')}
        onFocusCapture={handleFocusCapture}
      >
        <div ref={contentRef}>
          <PullRequestMarkdown {...markdownProps} />
        </div>
        {overflowing && !expanded ? (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-background to-transparent"
          />
        ) : null}
      </div>
      {overflowing ? (
        <Button
          size="xs"
          variant="ghost-muted"
          className="mt-2"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={handleToggle}
        >
          {expanded ? showLessLabel : showFullLabel}
        </Button>
      ) : null}
    </div>
  );
});
