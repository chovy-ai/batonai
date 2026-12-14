import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  PullRequestListEmpty,
  PullRequestListSkeleton,
  PullRequestUnavailable,
  truncateQueryGraphemes,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IPullRequestService } from '../pull-request/contract/pull-request.interface';
import { pullRequestMessages } from './pull-request-i18n';
import { resolveUnavailableCopy } from './pull-request-view-labels';

export interface PullRequestListEmptyOrStatusProps {
  readonly onAddProject?: () => void;
}

export const PullRequestListEmptyOrStatus = observer(function PullRequestListEmptyOrStatus({
  onAddProject,
}: PullRequestListEmptyOrStatusProps) {
  const service = useService(IPullRequestService);
  const t = useTranslator(pullRequestMessages);
  const { availability, list, repositories } = service.model;

  const handleRefresh = usePersistCallback(() => {
    void (availability === 'ready' ? service.refreshList() : service.recheckAvailability());
  });
  const handleRecheck = usePersistCallback(() => void service.recheckAvailability());
  const handleLoadMore = usePersistCallback(() => void service.loadMore());
  const handleClearSearch = usePersistCallback(() => service.setSearchQuery(''));
  const handleClearFilters = usePersistCallback(() => service.resetListFilters());

  const showSkeleton = availability === 'checking' || (availability === 'ready' && list.loading);
  const unavailable = resolveUnavailableCopy(availability, t);
  const showError = !unavailable && Boolean(list.error) && list.items.length === 0;
  const rawQuery = list.preferences.searchQuery.trim();
  const truncatedQuery = truncateQueryGraphemes(rawQuery);

  if (showSkeleton) {
    return <PullRequestListSkeleton rows={7} caption={t('loadingList')} label={t('loadingList')} />;
  }
  if (availability === 'no_repository' && repositories.length === 0) {
    return (
      <PullRequestListEmpty
        variant="no_projects"
        title={t('emptyNoProjectsTitle')}
        description={t('emptyNoProjectsDescription')}
        addProjectLabel={t('addProjectAction')}
        onAddProject={onAddProject}
      />
    );
  }
  if (unavailable) {
    return (
      <PullRequestUnavailable
        title={unavailable.title}
        description={unavailable.description}
        commandHint={unavailable.commandHint}
        retryLabel={t('recheck')}
        onRetry={handleRecheck}
      />
    );
  }
  if (showError) {
    return (
      <PullRequestUnavailable
        title={t('listErrorTitle')}
        description={list.error ?? ''}
        retryLabel={t('retry')}
        refreshing={list.refreshing}
        onRetry={handleRefresh}
      />
    );
  }
  if (rawQuery.length > 0) {
    return (
      <PullRequestListEmpty
        variant={list.refreshing ? 'searching' : 'search_empty'}
        title={t('emptySearchTitle', { query: truncatedQuery })}
        description={t('emptySearchDescription')}
        searchingCaption={t('emptySearchingCaption', { query: truncatedQuery })}
        clearLabel={t('clearSearch')}
        refreshLabel={t('checkAgain')}
        refreshingLabel={t('checking')}
        refreshing={list.refreshing}
        onClearFilters={handleClearSearch}
        onRefresh={handleRefresh}
      />
    );
  }
  return (
    <PullRequestListEmpty
      variant={list.activeFilterCount > 0 ? 'filtered_empty' : 'empty'}
      title={list.activeFilterCount > 0 ? t('emptyFilteredTitle') : t('emptyWorkspaceTitle')}
      description={
        list.activeFilterCount > 0 ? t('emptyFilteredDescription') : t('emptyWorkspaceDescription')
      }
      clearLabel={t('clearFilters')}
      loadMoreLabel={t('loadMorePullRequests')}
      loadingMoreLabel={t('loadingMore')}
      refreshLabel={t('checkAgain')}
      refreshingLabel={t('checking')}
      canLoadMore={list.hasMore}
      loadingMore={list.loadingMore}
      refreshing={list.refreshing}
      onClearFilters={list.activeFilterCount > 0 ? handleClearFilters : undefined}
      onLoadMore={handleLoadMore}
      onRefresh={handleRefresh}
    />
  );
});
