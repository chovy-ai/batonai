import { useService } from '@batonai/bedrock/di/react';
import { useLocale, usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  type PullRequestListGroupView,
  type PullRequestListRowItem,
  type PullRequestListRowLabels,
  PullRequestListView,
  type PullRequestSpeedActionKind,
  Spinner,
  toastManager,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type RefObject, useMemo } from 'react';
import { IPullRequestService } from '../pull-request/contract/pull-request.interface';
import { pullRequestMessages } from './pull-request-i18n';
import { PullRequestListEmptyOrStatus } from './pull-request-list-empty-or-status';
import { usePullRequestCloseSweep } from './pull-request-list-sweep';
import {
  buildPrRowId,
  buildSpeedActionLabels,
  mapRowChecksToViews,
  toListRowItem,
  translateChecksStatus,
  translateGroupLabel,
  translatePrStatus,
  translateReviewStatus,
} from './pull-request-view-labels';

export interface PullRequestListBodyProps {
  readonly scrollRef: RefObject<HTMLDivElement | null>;
  readonly onSelectPullRequestUrl?: (repoFullName: string, number: number) => void;
  readonly onOpenExternalUrl?: (url: string) => void;
  readonly onAddProject?: () => void;
}

export const PullRequestListBody = observer(function PullRequestListBody({
  scrollRef,
  onSelectPullRequestUrl,
  onOpenExternalUrl,
  onAddProject,
}: PullRequestListBodyProps) {
  const service = useService(IPullRequestService);
  const t = useTranslator(pullRequestMessages);
  const locale = useLocale();
  const { availability, list, selectedRef } = service.model;
  const matchedElsewhereKeys = list.matchedElsewhereKeys;

  const selectedKey = selectedRef
    ? buildPrRowId(
        selectedRef.repo.host,
        selectedRef.repo.owner,
        selectedRef.repo.repo,
        selectedRef.number,
      )
    : undefined;

  const groups = useMemo<PullRequestListGroupView[]>(
    () =>
      list.groups.map((group) => ({
        id: group.id,
        label: group.label ? translateGroupLabel(t, group.label) : '',
        items: group.items.map((pr) => {
          const row = toListRowItem(pr);
          return {
            ...row,
            matchedElsewhere: matchedElsewhereKeys.has(row.id),
          };
        }),
      })),
    [list.groups, matchedElsewhereKeys, t],
  );

  const orderedItems = useMemo(() => groups.flatMap((group) => group.items), [groups]);
  const itemGroupById = useMemo(
    () =>
      new Map(groups.flatMap((group) => group.items.map((item) => [item.id, group.id] as const))),
    [groups],
  );
  const closingKeySet = useMemo(() => new Set(list.closingKeys), [list.closingKeys]);

  const toRowRef = (item: PullRequestListRowItem) => ({
    repo: { host: item.host, owner: item.owner, repo: item.repo },
    number: item.number,
  });

  const handleBatchClose = usePersistCallback((items: readonly PullRequestListRowItem[]) => {
    void service.closePullRequestsBatch(items.map(toRowRef));
  });

  const { sweepingKeys, startCloseSweep } = usePullRequestCloseSweep({
    scrollRef,
    orderedItems,
    itemGroupById,
    closingKeySet,
    resetKey: `${list.preferences.state}:${list.preferences.involvement}:${list.preferences.searchQuery}:${list.preferences.sort}`,
    onBatchClose: handleBatchClose,
  });

  const checksByRow = useMemo(() => mapRowChecksToViews(list.rowChecks), [list.rowChecks]);

  const handleRefresh = usePersistCallback(() => void service.refreshList());
  const handleLoadMore = usePersistCallback(() => void service.loadMore());
  const handleSelectRow = usePersistCallback((item: PullRequestListRowItem) => {
    void service.selectPullRequest(toRowRef(item));
    onSelectPullRequestUrl?.(`${item.owner}/${item.repo}`, item.number);
  });
  const handleIntent = usePersistCallback((item: PullRequestListRowItem | null) => {
    if (item) {
      service.prefetchPullRequest(toRowRef(item));
    }
  });
  const handleLoadChecks = usePersistCallback((item: PullRequestListRowItem) => {
    void service.loadRowChecks(toRowRef(item));
  });
  const handleCopyLink = usePersistCallback((url: string) => {
    void navigator.clipboard?.writeText(url).then(() => {
      toastManager.add({ title: t('copied'), type: 'success' });
    });
  });
  const handleSpeedAction = usePersistCallback(
    (item: PullRequestListRowItem, action: PullRequestSpeedActionKind) => {
      void service.runQuickAction(toRowRef(item), action);
    },
  );
  const getRowLabels = usePersistCallback(
    (item: PullRequestListRowItem): PullRequestListRowLabels => ({
      statusLabel: translatePrStatus(t, item.status, item.isDraft),
      conflictLabel: t('conflictWarningLabel'),
      checksLabel: translateChecksStatus(t, item.checksStatus),
      checksLoadingText: t('loadingChecksText'),
      checksEmptyText: t('checksNone'),
      checkDetailsLabel: t('checkDetails'),
      reviewLabel: translateReviewStatus(t, item.reviewStatus),
      matchedElsewhereLabel: t('matchedInDescription'),
      copyLink: t('copyLink'),
      openExternal: t('openOnGithub'),
      speedActions: buildSpeedActionLabels(t, item.number),
    }),
  );

  const readyWithItems = availability === 'ready' && !list.loading && list.filteredItems.length > 0;
  if (!readyWithItems) {
    return <PullRequestListEmptyOrStatus onAddProject={onAddProject} />;
  }

  const firstPartial = list.partialErrors[0];

  return (
    <>
      <PullRequestListView
        groups={groups}
        showGroupHeaders={list.preferences.involvement === 'all'}
        showRepoInRow
        selectedKey={selectedKey}
        locale={locale}
        checksByRow={checksByRow}
        loadingChecksByRow={list.loadingRowChecks}
        closingKeys={closingKeySet}
        sweepingKeys={sweepingKeys}
        getRowLabels={getRowLabels}
        onSelect={handleSelectRow}
        onIntent={handleIntent}
        onLoadChecks={handleLoadChecks}
        onCopyLink={handleCopyLink}
        onOpenExternal={onOpenExternalUrl}
        onSpeedAction={handleSpeedAction}
        onCloseSweepStart={startCloseSweep}
      />
      {firstPartial ? (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-warning/30 bg-warning-surface px-3 py-2 text-xs text-foreground">
          <span className="min-w-0 truncate">
            {t('partialErrorBanner', {
              error: `${firstPartial.fullName}: ${firstPartial.message}`,
            })}
          </span>
          <Button size="xs" variant="outline" onClick={handleRefresh}>
            {t('retry')}
          </Button>
        </div>
      ) : null}
      {list.hasMore && list.items.length > 0 ? (
        <div className="flex justify-center py-3 text-xs text-muted-foreground">
          {list.loadingMore ? (
            <span className="flex items-center gap-2">
              <Spinner aria-hidden size="sm" />
              <span>{t('loadingMore')}</span>
            </span>
          ) : (
            <Button size="sm" variant="outline" disabled={list.refreshing} onClick={handleLoadMore}>
              {t('loadMorePullRequests')}
            </Button>
          )}
        </div>
      ) : null}
    </>
  );
});
