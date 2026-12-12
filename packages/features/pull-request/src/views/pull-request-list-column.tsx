import { useService } from '@batonai/bedrock/di/react';
import { useLocale, usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  PullRequestListEmpty,
  type PullRequestListGroupView,
  type PullRequestListRowItem,
  type PullRequestListRowLabels,
  PullRequestListSkeleton,
  PullRequestListView,
  PullRequestUnavailable,
  RefreshIcon,
  toastManager,
} from '@batonai/ui/components';
import { GitPullRequestArrow } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IPullRequestService } from '../pull-request/pull-request.interface';
import { pullRequestMessages } from './pull-request-i18n';
import { PullRequestListToolbar } from './pull-request-list-toolbar';
import {
  buildPrRowId,
  resolveUnavailableCopy,
  toListRowItem,
  translateChecksStatus,
  translatePrStatus,
  translateReviewStatus,
} from './pull-request-view-labels';

export interface PullRequestListColumnProps {
  readonly onSelectPullRequestUrl?: (repoFullName: string, number: number) => void;
  readonly onOpenExternalUrl?: (url: string) => void;
}

export const PullRequestListColumn = observer(function PullRequestListColumn({
  onSelectPullRequestUrl,
  onOpenExternalUrl,
}: PullRequestListColumnProps) {
  const service = useService(IPullRequestService);
  const t = useTranslator(pullRequestMessages);
  const locale = useLocale();
  const { availability, list, selectedRef, repositories } = service.model;

  const selectedKey = selectedRef
    ? buildPrRowId(
        selectedRef.repo.host,
        selectedRef.repo.owner,
        selectedRef.repo.repo,
        selectedRef.number,
      )
    : undefined;

  const handleRefresh = usePersistCallback(() => {
    void (availability === 'ready' ? service.refreshList() : service.recheckAvailability());
  });
  const handleRecheck = usePersistCallback(() => {
    void service.recheckAvailability();
  });
  const handleClearFilters = usePersistCallback(() => {
    service.resetListFilters();
    service.setSearchQuery('');
  });
  const handleSelectRow = usePersistCallback((item: PullRequestListRowItem) => {
    void service.selectPullRequest({
      repo: { host: item.host, owner: item.owner, repo: item.repo },
      number: item.number,
    });
    onSelectPullRequestUrl?.(`${item.owner}/${item.repo}`, item.number);
  });
  const handleCopyLink = usePersistCallback((url: string) => {
    void navigator.clipboard?.writeText(url).then(() => {
      toastManager.add({ title: t('copied'), type: 'success' });
    });
  });
  const getRowLabels = usePersistCallback(
    (item: PullRequestListRowItem): PullRequestListRowLabels => ({
      statusLabel: translatePrStatus(t, item.status, item.isDraft),
      checksLabel: translateChecksStatus(t, item.checksStatus),
      reviewLabel: translateReviewStatus(t, item.reviewStatus),
      copyLink: t('copyLink'),
      openExternal: t('openOnGithub'),
    }),
  );

  const isBusy = list.refreshing || availability === 'checking';
  const showSkeleton = availability === 'checking' || (availability === 'ready' && list.loading);
  const unavailable = resolveUnavailableCopy(availability, t);
  const showError = !unavailable && Boolean(list.error) && list.items.length === 0;
  const groups: PullRequestListGroupView[] = list.groups.map((group) => ({
    id: group.id,
    label: group.label,
    items: group.items.map(toListRowItem),
  }));
  const countBadge =
    availability === 'ready' && list.filteredItems.length > 0 ? list.filteredItems.length : 0;

  let body = (
    <PullRequestListView
      groups={groups}
      showGroupHeaders={list.preferences.groupBy !== 'none' && groups.length > 0}
      showRepoInRow={list.preferences.groupBy !== 'repository' && repositories.length > 1}
      selectedKey={selectedKey}
      locale={locale}
      getRowLabels={getRowLabels}
      onSelect={handleSelectRow}
      onCopyLink={handleCopyLink}
      onOpenExternal={onOpenExternalUrl}
    />
  );

  if (showSkeleton) {
    body = <PullRequestListSkeleton label={t('loadingList')} />;
  } else if (unavailable) {
    body = (
      <PullRequestUnavailable
        title={unavailable.title}
        description={unavailable.description}
        commandHint={unavailable.commandHint}
        retryLabel={t('recheck')}
        onRetry={handleRecheck}
      />
    );
  } else if (showError) {
    body = (
      <PullRequestUnavailable
        title={t('listErrorTitle')}
        description={list.error ?? ''}
        retryLabel={t('refresh')}
        refreshing={list.refreshing}
        onRetry={handleRefresh}
      />
    );
  } else if (list.filteredItems.length === 0) {
    body = (
      <PullRequestListEmpty
        title={t('emptyListTitle')}
        description={t('emptyListDescription')}
        clearLabel={t('clearFilters')}
        showClearAction={list.activeFilterCount > 0 || list.preferences.searchQuery.trim() !== ''}
        onClearFilters={handleClearFilters}
      />
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-background">
      <header className="flex h-13 shrink-0 items-center justify-between border-b border-border px-4">
        <div className="flex min-w-0 items-center gap-2">
          <GitPullRequestArrow className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <h1 className="truncate text-sm font-medium text-foreground">{t('pageTitle')}</h1>
          {countBadge > 0 ? (
            <span className="rounded-full bg-muted px-1.5 text-2xs text-muted-foreground tabular-nums">
              {countBadge}
            </span>
          ) : null}
        </div>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={t('refresh')}
          disabled={isBusy}
          onClick={handleRefresh}
        >
          <RefreshIcon size="sm" refreshing={isBusy} />
        </Button>
      </header>
      {availability === 'ready' ? <PullRequestListToolbar /> : null}
      {body}
    </div>
  );
});
