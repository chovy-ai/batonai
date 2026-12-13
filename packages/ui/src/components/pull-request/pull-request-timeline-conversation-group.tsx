import { memo, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronDown, MessageSquare } from '../../icons';
import { cn } from '../../lib/cn';
import { Collapsible } from '../collapsible/collapsible';
import { CollapsiblePanel } from '../collapsible/collapsible-panel';
import { CollapsibleTrigger } from '../collapsible/collapsible-trigger';
import { formatRelativeTime, type PullRequestActorView } from './pull-request-presentation';
import { BoundedStateCache } from './pull-request-section-logic';
import { PullRequestTimelineConversationCard } from './pull-request-timeline-conversation-card';
import { PullRequestTimelineMarker } from './pull-request-timeline-marker';
import type {
  PullRequestTimelineConversationEntryView,
  PullRequestTimelineLabels,
} from './pull-request-timeline-types';

const openGroupCache = new BoundedStateCache<boolean>(256);

export interface PullRequestTimelineConversationGroupProps {
  readonly openKey: string;
  readonly entries: readonly PullRequestTimelineConversationEntryView[];
  readonly repoBaseUrl?: string;
  readonly busy?: boolean;
  readonly locale?: string;
  readonly labels: PullRequestTimelineLabels;
  readonly onUpdateComment?: (commentId: number, body: string) => Promise<boolean> | boolean;
  readonly onOpenExternal?: (url: string) => void;
}

export const PullRequestTimelineConversationGroup = memo(
  function PullRequestTimelineConversationGroup({
    openKey,
    entries,
    repoBaseUrl,
    busy = false,
    locale = 'en-US',
    labels,
    onUpdateComment,
    onOpenExternal,
  }: PullRequestTimelineConversationGroupProps) {
    const [open, setOpenState] = useState(() => openGroupCache.get(openKey) ?? false);
    const [scopedKey, setScopedKey] = useState(openKey);
    if (scopedKey !== openKey) {
      setScopedKey(openKey);
      setOpenState(openGroupCache.get(openKey) ?? false);
    }

    const handleOpenChange = usePersistCallback((next: boolean) => {
      openGroupCache.set(openKey, next);
      setOpenState(next);
    });

    const uniqueActors = useMemo(() => {
      const map = new Map<string, PullRequestActorView>();
      for (const entry of entries) {
        if (entry.actor && !map.has(entry.actor.login.toLowerCase())) {
          map.set(entry.actor.login.toLowerCase(), entry.actor);
        }
      }
      return [...map.values()];
    }, [entries]);

    const first = entries[0];
    if (!first) {
      return null;
    }
    const timeText = formatRelativeTime(first.timestamp, locale);

    return (
      <div className="relative pb-5 pl-12">
        <PullRequestTimelineMarker
          actor={uniqueActors[0]}
          icon={<MessageSquare aria-hidden className="size-3.5" />}
          muted={!open}
          className="top-6"
        />
        <Collapsible open={open} onOpenChange={handleOpenChange}>
          <CollapsibleTrigger
            className={cn(
              'flex w-full min-w-0 cursor-pointer items-center gap-3 py-2 text-left transition-colors hover:text-foreground',
              open ? 'text-foreground' : 'text-muted-foreground',
            )}
          >
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold">
                {labels.formatCommentCount(entries.length)}
              </span>
              <span className="block truncate text-3xs text-muted-foreground">
                {labels.formatAuthorCount(uniqueActors.length)}
                {timeText ? ` · ${timeText}` : ''}
              </span>
            </span>
            <ChevronDown
              aria-hidden
              className={cn(
                'size-3.5 shrink-0 text-muted-foreground transition-transform',
                open && 'rotate-180',
              )}
            />
          </CollapsibleTrigger>
          <CollapsiblePanel>
            {open ? (
              <div className="mt-1 space-y-1">
                {entries.map((entry) => (
                  <PullRequestTimelineConversationCard
                    key={entry.id}
                    entry={entry}
                    repoBaseUrl={repoBaseUrl}
                    busy={busy}
                    locale={locale}
                    labels={labels}
                    onUpdateComment={onUpdateComment}
                    onOpenExternal={onOpenExternal}
                  />
                ))}
              </div>
            ) : null}
          </CollapsiblePanel>
        </Collapsible>
      </div>
    );
  },
);
