import { memo } from 'react';
import { Plus, RotateCcw, Search } from '../../icons';
import { Button } from '../button/button';
import { Empty } from '../empty/empty';
import { EmptyContent } from '../empty/empty-content';
import { EmptyDescription } from '../empty/empty-description';
import { EmptyHeader } from '../empty/empty-header';
import { EmptyTitle } from '../empty/empty-title';
import { RefreshIcon } from '../refresh-icon/refresh-icon';
import { PullRequestListSkeleton } from './pull-request-list-skeleton';
import { truncateQueryGraphemes } from './pull-request-presentation';

export { truncateQueryGraphemes };

export type PullRequestEmptyVariant =
  | 'no_projects'
  | 'searching'
  | 'search_empty'
  | 'filtered_empty'
  | 'empty';

export interface PullRequestListEmptyProps {
  readonly variant?: PullRequestEmptyVariant;
  readonly title: string;
  readonly description: string;
  readonly query?: string;
  readonly searchingCaption?: string;
  readonly addProjectLabel?: string;
  readonly clearLabel?: string;
  readonly loadMoreLabel?: string;
  readonly loadingMoreLabel?: string;
  readonly refreshLabel?: string;
  readonly refreshingLabel?: string;
  readonly showClearAction?: boolean;
  readonly canLoadMore?: boolean;
  readonly loadingMore?: boolean;
  readonly refreshing?: boolean;
  readonly onAddProject?: () => void;
  readonly onClearFilters?: () => void;
  readonly onLoadMore?: () => void;
  readonly onRefresh?: () => void;
}

const BranchMark = memo(function BranchMark({ joined = false }: { readonly joined?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 120 72"
      className="h-20 w-32 text-muted-foreground/60"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M10 58h100" className="text-muted-foreground/30" stroke="currentColor" />
      <circle cx="10" cy="58" r="5" fill="currentColor" fillOpacity={0.25} />
      <circle cx="110" cy="58" r="5" fill="currentColor" fillOpacity={0.25} />
      {joined ? (
        <path d="M30 58c0-18 8-26 24-26h12c16 0 24 8 24 26" />
      ) : (
        <>
          <path d="M30 58c0-18 8-26 24-26h4" />
          <path
            d="M90 58c0-18-8-26-24-26h-4"
            strokeDasharray="2 7"
            className="text-muted-foreground/50"
          />
        </>
      )}
      <circle
        cx="60"
        cy="32"
        r={joined ? 5 : 4}
        fill={joined ? 'currentColor' : 'none'}
        fillOpacity={0.25}
        className={joined ? undefined : 'text-muted-foreground/45'}
      />
    </svg>
  );
});

const EmptyActionButtons = memo(function EmptyActionButtons({
  isSearchEmpty,
  showClear,
  clearLabel,
  canLoadMore,
  loadingMore,
  loadMoreLabel,
  loadingMoreLabel,
  refreshLabel,
  refreshing,
  refreshingLabel,
  onClearFilters,
  onLoadMore,
  onRefresh,
}: Pick<
  PullRequestListEmptyProps,
  | 'clearLabel'
  | 'canLoadMore'
  | 'loadingMore'
  | 'loadMoreLabel'
  | 'loadingMoreLabel'
  | 'refreshLabel'
  | 'refreshing'
  | 'refreshingLabel'
  | 'onClearFilters'
  | 'onLoadMore'
  | 'onRefresh'
> & {
  readonly isSearchEmpty: boolean;
  readonly showClear: boolean;
}) {
  return (
    <div className="flex flex-wrap justify-center gap-2">
      {showClear && clearLabel && onClearFilters ? (
        <Button size="sm" variant="outline" onClick={onClearFilters}>
          {isSearchEmpty ? (
            <Search aria-hidden className="size-3.5" />
          ) : (
            <RotateCcw aria-hidden className="size-3.5" />
          )}
          <span>{clearLabel}</span>
        </Button>
      ) : null}
      {canLoadMore && loadMoreLabel && onLoadMore ? (
        <Button size="sm" variant="outline" disabled={loadingMore} onClick={onLoadMore}>
          <span>{loadingMore ? (loadingMoreLabel ?? loadMoreLabel) : loadMoreLabel}</span>
        </Button>
      ) : null}
      {refreshLabel && onRefresh ? (
        <Button size="sm" variant="outline" disabled={refreshing} onClick={onRefresh}>
          <RefreshIcon size="sm" refreshing={refreshing} />
          <span>{refreshing ? (refreshingLabel ?? refreshLabel) : refreshLabel}</span>
        </Button>
      ) : null}
    </div>
  );
});

export const PullRequestListEmpty = memo(function PullRequestListEmpty(
  props: PullRequestListEmptyProps,
) {
  const {
    variant = 'empty',
    title,
    description,
    searchingCaption,
    addProjectLabel,
    showClearAction = false,
    onAddProject,
  } = props;

  if (variant === 'searching') {
    return <PullRequestListSkeleton rows={5} caption={searchingCaption ?? title} />;
  }

  if (variant === 'no_projects') {
    return (
      <Empty className="min-h-0 flex-1 justify-center">
        <BranchMark joined={false} />
        <EmptyHeader>
          <EmptyTitle>{title}</EmptyTitle>
          <EmptyDescription>{description}</EmptyDescription>
        </EmptyHeader>
        {addProjectLabel && onAddProject ? (
          <EmptyContent>
            <Button size="sm" onClick={onAddProject}>
              <Plus aria-hidden className="size-3.5" />
              <span>{addProjectLabel}</span>
            </Button>
          </EmptyContent>
        ) : null}
      </Empty>
    );
  }

  const isSearchEmpty = variant === 'search_empty';
  const showClear = isSearchEmpty || variant === 'filtered_empty' || showClearAction;

  return (
    <Empty className="min-h-0 flex-1 justify-center">
      <BranchMark joined={false} />
      <EmptyHeader>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      <EmptyActionButtons {...props} isSearchEmpty={isSearchEmpty} showClear={showClear} />
    </Empty>
  );
});
