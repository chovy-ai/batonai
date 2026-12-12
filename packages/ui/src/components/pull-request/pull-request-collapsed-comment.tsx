import { memo, type ReactNode, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronDown } from '../../icons';
import { cn } from '../../lib/cn';
import { Collapsible } from '../collapsible/collapsible';
import { CollapsiblePanel } from '../collapsible/collapsible-panel';
import { CollapsibleTrigger } from '../collapsible/collapsible-trigger';
import {
  formatPullRequestCommentPreview,
  visiblePullRequestBody,
} from '../markdown/markdown-pr-extensions';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { PullRequestCommentBody } from './pull-request-comment-body';
import { formatCommentLocation } from './pull-request-comment-card-types';
import { PullRequestCommentIdentity } from './pull-request-comment-identity';
import type { PullRequestActorView } from './pull-request-presentation';
import { BoundedStateCache } from './pull-request-section-logic';

const openCollapsedCache = new BoundedStateCache<boolean>(256);

export interface PullRequestCollapsedCommentProps {
  readonly openKey: string;
  readonly author?: PullRequestActorView;
  readonly createdAt?: string;
  readonly htmlUrl?: string;
  readonly repoBaseUrl?: string;
  readonly statusLabel: string;
  readonly body: string;
  readonly replyCountLabel?: string;
  readonly locationPath?: string;
  readonly locationLine?: number;
  readonly isOutdated?: boolean;
  readonly outdatedLabel?: string;
  readonly openOnHostLabel?: string;
  readonly openProfileLabel?: string;
  readonly showFullLabel?: string;
  readonly showLessLabel?: string;
  readonly resolveAction?: ReactNode;
  readonly replies?: ReactNode;
  readonly footer?: ReactNode;
  readonly locale?: string;
  readonly defaultOpen?: boolean;
  readonly onOpenExternal?: (url: string) => void;
}

export const PullRequestCollapsedComment = memo(function PullRequestCollapsedComment({
  openKey,
  author,
  createdAt = '',
  htmlUrl,
  repoBaseUrl,
  statusLabel,
  body,
  replyCountLabel,
  locationPath,
  locationLine,
  isOutdated = false,
  outdatedLabel = 'Outdated',
  openOnHostLabel,
  openProfileLabel,
  showFullLabel,
  showLessLabel,
  resolveAction,
  replies,
  footer,
  locale = 'en-US',
  defaultOpen = false,
  onOpenExternal,
}: PullRequestCollapsedCommentProps) {
  const [open, setOpenState] = useState(() => openCollapsedCache.get(openKey) ?? defaultOpen);
  const [scopedKey, setScopedKey] = useState(openKey);
  if (scopedKey !== openKey) {
    setScopedKey(openKey);
    setOpenState(openCollapsedCache.get(openKey) ?? defaultOpen);
  }
  const statusTriggerRef = useRef<HTMLButtonElement>(null);

  const handleOpenChange = usePersistCallback((next: boolean) => {
    openCollapsedCache.set(openKey, next);
    setOpenState(next);
  });

  const handlePreviewClick = usePersistCallback(() => {
    statusTriggerRef.current?.focus({ preventScroll: true });
  });

  const visible = visiblePullRequestBody(body);
  const preview = visible ? formatPullRequestCommentPreview(visible) : '';
  const locationLabel = formatCommentLocation(locationPath, locationLine);

  return (
    <Collapsible open={open} onOpenChange={handleOpenChange}>
      <article className="group rounded-lg border border-border/60 bg-background">
        <div className="p-3">
          <div className="flex flex-wrap items-baseline gap-2">
            <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-1 text-xs">
              <PullRequestCommentIdentity
                author={author}
                createdAt={createdAt}
                htmlUrl={htmlUrl}
                locale={locale}
                openProfileLabel={openProfileLabel}
                openOnHostLabel={openOnHostLabel}
                onOpenExternal={onOpenExternal}
              />
            </div>
            {replyCountLabel ? (
              <span className="shrink-0 py-1 text-xs text-muted-foreground">{replyCountLabel}</span>
            ) : null}
            {open ? resolveAction : null}
            <CollapsibleTrigger
              ref={statusTriggerRef}
              className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <span>{statusLabel}</span>
              <ChevronDown
                aria-hidden
                className={cn('size-3.5 transition-transform', open && 'rotate-180')}
              />
            </CollapsibleTrigger>
          </div>
          {locationLabel ? (
            <div className="mt-2 flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
              <SharedTooltipTrigger label={locationLabel}>
                <span className="truncate font-mono">{locationLabel}</span>
              </SharedTooltipTrigger>
              {isOutdated ? <span className="shrink-0">{outdatedLabel}</span> : null}
            </div>
          ) : null}
          {!open && preview ? (
            <CollapsibleTrigger
              className="mt-2 block w-full cursor-pointer truncate text-start text-xs text-muted-foreground hover:text-foreground"
              onClick={handlePreviewClick}
            >
              {preview}
            </CollapsibleTrigger>
          ) : null}
        </div>
        <CollapsiblePanel>
          {open ? (
            <div className="px-3 pb-3">
              {visible ? (
                <PullRequestCommentBody
                  expandedKey={`${openKey}:body`}
                  className="mt-1"
                  text={visible}
                  repoBaseUrl={repoBaseUrl}
                  showFullLabel={showFullLabel}
                  showLessLabel={showLessLabel}
                />
              ) : null}
              {replies ? <div className="mt-3">{replies}</div> : null}
              {footer ? <div className="mt-3">{footer}</div> : null}
            </div>
          ) : null}
        </CollapsiblePanel>
      </article>
    </Collapsible>
  );
});
