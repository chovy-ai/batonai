import { memo } from 'react';
import type { PullRequestReviewThreadView } from '../pull-request/pull-request-review-thread-card';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { TooltipPath } from '../tooltip/tooltip-path';
import {
  InlineReviewThreadCard,
  type InlineReviewThreadCardLabels,
} from './inline-review-thread-card';

export interface OrphanReviewThreadGroupsProps {
  readonly scopeKey: string;
  readonly groupedByFile: readonly (readonly [string, readonly PullRequestReviewThreadView[]])[];
  readonly lineLabel: (line: number) => string;
  readonly busy: boolean;
  readonly locale: string;
  readonly cardLabels: InlineReviewThreadCardLabels;
  readonly onReply: (nativeRef: string, body: string) => Promise<boolean> | boolean;
  readonly onToggleResolved: (nativeRef: string, resolved: boolean) => Promise<boolean> | boolean;
}

export const OrphanReviewThreadGroups = memo(function OrphanReviewThreadGroups({
  scopeKey,
  groupedByFile,
  lineLabel,
  busy,
  locale,
  cardLabels,
  onReply,
  onToggleResolved,
}: OrphanReviewThreadGroupsProps) {
  return (
    <div className="space-y-2 px-1 pb-2">
      {groupedByFile.map(([path, fileThreads]) => (
        <div key={path}>
          <SharedTooltipTrigger
            label={<TooltipPath>{path}</TooltipPath>}
            render={<p className="truncate px-3 font-mono text-xs text-muted-foreground">{path}</p>}
          />
          <div className="mt-1 space-y-2">
            {fileThreads.map((thread) => (
              <div key={thread.nativeRef}>
                {thread.line > 0 ? (
                  <p className="px-3 text-xs text-muted-foreground">{lineLabel(thread.line)}</p>
                ) : null}
                <InlineReviewThreadCard
                  scopeKey={scopeKey}
                  reviewThread={thread}
                  busy={busy}
                  locale={locale}
                  labels={cardLabels}
                  onReply={onReply}
                  onToggleResolved={onToggleResolved}
                />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
});
