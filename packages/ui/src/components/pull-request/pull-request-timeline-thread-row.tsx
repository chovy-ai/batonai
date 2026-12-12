import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronDown, CircleCheck, FileCode2, MessageSquare } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { BoundedStateCache } from './pull-request-section-logic';
import { PullRequestTimelineConversationCard } from './pull-request-timeline-conversation-card';
import { PullRequestTimelineMarker } from './pull-request-timeline-marker';
import type {
  PullRequestTimelineLabels,
  PullRequestTimelineRowItem,
} from './pull-request-timeline-types';

const openThreadCache = new BoundedStateCache<boolean>(256);

type TimelineReviewThreadItem = Extract<
  PullRequestTimelineRowItem,
  { readonly kind: 'review_thread' }
>;

export interface PullRequestTimelineThreadRowProps {
  readonly openKey: string;
  readonly item: TimelineReviewThreadItem;
  readonly repoBaseUrl?: string;
  readonly busy?: boolean;
  readonly locale?: string;
  readonly labels: PullRequestTimelineLabels;
  readonly onToggleResolved?: (nativeRef: string, resolved: boolean) => Promise<boolean> | boolean;
  readonly onUpdateComment?: (commentId: number, body: string) => Promise<boolean> | boolean;
  readonly onOpenExternal?: (url: string) => void;
}

export const PullRequestTimelineThreadRow = memo(function PullRequestTimelineThreadRow({
  openKey,
  item,
  repoBaseUrl,
  busy = false,
  locale = 'en-US',
  labels,
  onToggleResolved,
  onUpdateComment,
  onOpenExternal,
}: PullRequestTimelineThreadRowProps) {
  const defaultExpanded = !item.isResolved;
  const [expanded, setExpanded] = useState(() => openThreadCache.get(openKey) ?? defaultExpanded);
  const [scopedKey, setScopedKey] = useState(openKey);
  if (scopedKey !== openKey) {
    setScopedKey(openKey);
    setExpanded(openThreadCache.get(openKey) ?? defaultExpanded);
  }

  const handleToggle = usePersistCallback(() => {
    const next = !expanded;
    openThreadCache.set(openKey, next);
    setExpanded(next);
  });

  const handleToggleResolve = usePersistCallback(() => {
    void onToggleResolved?.(item.nativeRef, !item.isResolved);
  });

  const replyCount = item.replies.length;
  const resolveButton = onToggleResolved ? (
    <Button
      size="xs"
      variant="ghost"
      className="shrink-0"
      disabled={busy}
      onClick={handleToggleResolve}
    >
      {item.isResolved ? labels.unresolve : labels.resolve}
    </Button>
  ) : null;

  return (
    <div className="group relative pb-5 pl-12">
      <PullRequestTimelineMarker
        actor={item.root.actor}
        icon={<MessageSquare aria-hidden className="size-3.5" />}
        muted={!expanded}
        className="top-4"
      />
      <button
        type="button"
        aria-expanded={expanded}
        onClick={handleToggle}
        className="flex w-full min-w-0 cursor-pointer items-center gap-2 px-2 py-2 text-left text-2xs text-muted-foreground hover:text-foreground"
      >
        {item.path ? (
          <>
            <FileCode2 aria-hidden className="size-3 shrink-0" />
            <span className="min-w-0 truncate font-mono">
              {item.line > 0 ? `${item.path}:${item.line}` : item.path}
            </span>
          </>
        ) : (
          <span className="min-w-0 truncate">{labels.overview}</span>
        )}
        {item.isResolved ? (
          <span className="inline-flex shrink-0 items-center gap-1 font-medium text-success-foreground">
            <CircleCheck aria-hidden className="size-3" />
            <span>{labels.resolved}</span>
          </span>
        ) : null}
        {item.isOutdated ? <span className="shrink-0 font-medium">{labels.outdated}</span> : null}
        {expanded ? null : (
          <span className="shrink-0">
            · {item.root.actor?.login ?? 'ghost'}
            {replyCount > 0 ? ` · ${labels.formatReplyCount(replyCount)}` : ''}
          </span>
        )}
        <ChevronDown
          aria-hidden
          className={cn('ml-auto size-3.5 shrink-0 transition-transform', expanded && 'rotate-180')}
        />
      </button>
      {expanded ? (
        <>
          <PullRequestTimelineConversationCard
            entry={item.root}
            repoBaseUrl={repoBaseUrl}
            showPath={false}
            resolveAction={resolveButton}
            busy={busy}
            locale={locale}
            labels={labels}
            onUpdateComment={onUpdateComment}
            onOpenExternal={onOpenExternal}
          />
          {item.replies.length > 0 ? (
            <div className="ml-2 space-y-1 border-l border-border/60 pl-3">
              {item.replies.map((reply) => (
                <PullRequestTimelineConversationCard
                  key={reply.id}
                  entry={reply}
                  repoBaseUrl={repoBaseUrl}
                  showPath={false}
                  busy={busy}
                  locale={locale}
                  labels={labels}
                  onUpdateComment={onUpdateComment}
                  onOpenExternal={onOpenExternal}
                />
              ))}
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
});
