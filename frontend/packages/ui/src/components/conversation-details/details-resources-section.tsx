import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { File, FileDiff } from '../../icons';
import { Badge } from '../badge/badge';
import { MiddleTruncate } from '../middle-truncate/middle-truncate';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import type {
  ConversationDetailsPanelLabels,
  DetailsResourceItem,
} from './conversation-details-types';
import { ThreadDetailsControl } from './thread-details-control';
import { ThreadDetailsMoreButton } from './thread-details-more-button';
import { ThreadDetailsSection } from './thread-details-section';
import { THREAD_DETAILS_PANEL_ICON_CLASS } from './thread-details-styles';

function resolveChangeBadgeVariant(
  badge: string,
): 'success' | 'info' | 'error' | 'warning' | 'secondary' {
  const normalized = badge.toLowerCase();
  if (normalized === 'add' || normalized === 'create' || normalized === 'added') {
    return 'success';
  }
  if (normalized === 'delete' || normalized === 'deleted' || normalized === 'remove') {
    return 'error';
  }
  if (normalized === 'move' || normalized === 'rename' || normalized === 'moved') {
    return 'warning';
  }
  if (normalized === 'update' || normalized === 'modify' || normalized === 'modified') {
    return 'info';
  }
  return 'secondary';
}

export interface DetailsResourcesSectionProps {
  readonly resources: readonly DetailsResourceItem[];
  readonly hasMoreResources?: boolean;
  readonly labels: ConversationDetailsPanelLabels;
  readonly onOpenResource?: (item: DetailsResourceItem) => void;
  readonly onLoadMoreResources?: () => void;
}

export const DetailsResourcesSection = memo(function DetailsResourcesSection({
  resources,
  hasMoreResources = false,
  labels,
  onOpenResource,
  onLoadMoreResources,
}: DetailsResourcesSectionProps) {
  const handleResourceClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.dataset.resourceId;
    const found = resources.find((item) => item.id === id);
    if (found) {
      onOpenResource?.(found);
    }
  });

  if (resources.length === 0) {
    return (
      <ThreadDetailsSection headingId="conversation-details-resources" title={labels.resources}>
        <div className="px-2.5 py-1 text-xs text-muted-foreground">{labels.noResources}</div>
      </ThreadDetailsSection>
    );
  }

  return (
    <ThreadDetailsSection headingId="conversation-details-resources" title={labels.resources}>
      <ul data-thread-details-resource-list="" className="m-0 flex list-none flex-col p-0">
        {resources.map((item) => (
          <li key={item.id} className="flex min-w-0 items-center">
            <SharedTooltipTrigger label={item.path ?? item.label} side="left">
              <ThreadDetailsControl
                data-resource-id={item.id}
                onClick={onOpenResource ? handleResourceClick : undefined}
                disabled={!onOpenResource}
              >
                {item.kind === 'change' ? (
                  <FileDiff aria-hidden className={THREAD_DETAILS_PANEL_ICON_CLASS} />
                ) : (
                  <File aria-hidden className={THREAD_DETAILS_PANEL_ICON_CLASS} />
                )}
                <span className="min-w-0 flex-1 font-mono text-xs">
                  <MiddleTruncate value={item.label} showTitle={false} variant="cap-aligned" />
                </span>
                {item.badge ? (
                  <Badge variant={resolveChangeBadgeVariant(item.badge)} size="sm">
                    {item.badge}
                  </Badge>
                ) : null}
              </ThreadDetailsControl>
            </SharedTooltipTrigger>
          </li>
        ))}
      </ul>
      {hasMoreResources && onLoadMoreResources ? (
        <ThreadDetailsMoreButton
          label={
            labels.loadMore ??
            (labels.showMore
              ?.replace(/\s*\(\{count\}\)\s*/g, '')
              .replace(/\s*\{count\}\s*/g, ' ')
              .replace(/\s+/g, ' ')
              .trim() ||
              'Show more')
          }
          onToggle={onLoadMoreResources}
        />
      ) : null}
    </ThreadDetailsSection>
  );
});
