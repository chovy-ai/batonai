import { memo, useMemo, useState } from 'react';
import { ChevronRight } from '../../icons';
import { cn } from '../../lib/cn';
import { Collapsible } from '../collapsible/collapsible';
import { CollapsiblePanel } from '../collapsible/collapsible-panel';
import { CollapsibleTrigger } from '../collapsible/collapsible-trigger';
import type { PullRequestReviewThreadView } from '../pull-request/pull-request-review-thread-card';
import type { InlineReviewThreadCardLabels } from './inline-review-thread-card';
import { OrphanReviewThreadGroups } from './orphan-review-thread-groups';

export interface OrphanReviewThreadsProps {
  readonly scopeKey?: string;
  readonly threads: readonly PullRequestReviewThreadView[];
  readonly headingLabel: string;
  readonly countAriaLabel: (count: number) => string;
  readonly lineLabel: (line: number) => string;
  readonly busy?: boolean;
  readonly locale?: string;
  readonly defaultOpen?: boolean;
  readonly cardLabels: InlineReviewThreadCardLabels;
  readonly onReply: (nativeRef: string, body: string) => Promise<boolean> | boolean;
  readonly onToggleResolved: (nativeRef: string, resolved: boolean) => Promise<boolean> | boolean;
}

export const OrphanReviewThreads = memo(function OrphanReviewThreads({
  scopeKey = 'default',
  threads,
  headingLabel,
  countAriaLabel,
  lineLabel,
  busy = false,
  locale = 'en-US',
  defaultOpen = false,
  cardLabels,
  onReply,
  onToggleResolved,
}: OrphanReviewThreadsProps) {
  const [open, setOpen] = useState(defaultOpen);

  const groupedByFile = useMemo(() => {
    const map = new Map<string, PullRequestReviewThreadView[]>();
    for (const thread of threads) {
      const path = thread.path || '(general)';
      const list = map.get(path);
      if (list) {
        list.push(thread);
      } else {
        map.set(path, [thread]);
      }
    }
    return [...map.entries()];
  }, [threads]);

  if (threads.length === 0) {
    return null;
  }

  return (
    <div className="shrink-0 border-b border-border/60 bg-background">
      <Collapsible open={open} onOpenChange={setOpen}>
        <h2>
          <CollapsibleTrigger className="flex w-full cursor-pointer items-center gap-1.5 px-4 py-2 text-start text-xs text-muted-foreground hover:text-foreground">
            <span>{headingLabel}</span>
            <ChevronRight
              aria-hidden
              className={cn('size-3.5 transition-transform', open && 'rotate-90')}
            />
            <span aria-hidden className="tabular-nums">
              {threads.length}
            </span>
            <span className="sr-only">{countAriaLabel(threads.length)}</span>
          </CollapsibleTrigger>
        </h2>
        <CollapsiblePanel>
          <div className="max-h-64 overflow-auto">
            <OrphanReviewThreadGroups
              scopeKey={scopeKey}
              groupedByFile={groupedByFile}
              lineLabel={lineLabel}
              busy={busy}
              locale={locale}
              cardLabels={cardLabels}
              onReply={onReply}
              onToggleResolved={onToggleResolved}
            />
          </div>
        </CollapsiblePanel>
      </Collapsible>
    </div>
  );
});
