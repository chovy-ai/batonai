import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  PullRequestDisplayMenu,
  type PullRequestFilterChoice,
  PullRequestFilterMenu,
  PullRequestSearchField,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { IPullRequestService } from '../pull-request/pull-request.interface';
import { pullRequestMessages } from './pull-request-i18n';
import { buildFilterMenuOptions } from './pull-request-view-labels';

export const PullRequestListToolbar = observer(function PullRequestListToolbar() {
  const service = useService(IPullRequestService);
  const t = useTranslator(pullRequestMessages);
  const { list, repositories } = service.model;
  const prefs = list.preferences;

  const menuOptions = useMemo(() => buildFilterMenuOptions(t), [t]);

  const repositoryOptions = useMemo<PullRequestFilterChoice[]>(
    () => [
      { value: '', label: t('filterAllRepositories') },
      ...repositories.map((repo) => ({ value: repo.key, label: repo.fullName })),
    ],
    [repositories, t],
  );

  const authorOptions = useMemo<PullRequestFilterChoice[]>(
    () => [
      { value: '', label: t('filterAnyone') },
      ...list.availableAuthors.map((login) => ({ value: login, label: login })),
    ],
    [list.availableAuthors, t],
  );

  const handleSearchChange = usePersistCallback((value: string) => service.setSearchQuery(value));
  const handleStateChange = usePersistCallback((value: string) =>
    service.setListFilters({ state: value as typeof prefs.state }),
  );
  const handleInvolvementChange = usePersistCallback((value: string) =>
    service.setListFilters({ involvement: value as typeof prefs.involvement }),
  );
  const handleRepoChange = usePersistCallback((value: string) =>
    service.setListFilters({ repositoryKey: value }),
  );
  const handleAuthorChange = usePersistCallback((value: string) =>
    service.setListFilters({ author: value }),
  );
  const handleToggleLabel = usePersistCallback((name: string) => {
    const exists = prefs.labels.some((item) => item.toLowerCase() === name.toLowerCase());
    const next = exists
      ? prefs.labels.filter((item) => item.toLowerCase() !== name.toLowerCase())
      : [...prefs.labels, name];
    service.setListFilters({ labels: next });
  });
  const handleDraftChange = usePersistCallback((value: string) =>
    service.setListFilters({ draft: value as typeof prefs.draft }),
  );
  const handleReviewChange = usePersistCallback((value: string) =>
    service.setListFilters({ reviewStatus: value as typeof prefs.reviewStatus }),
  );
  const handleChecksChange = usePersistCallback((value: string) =>
    service.setListFilters({ checksStatus: value as typeof prefs.checksStatus }),
  );
  const handleClearFilters = usePersistCallback(() => service.resetListFilters());
  const handleSortFieldChange = usePersistCallback((field: string) =>
    service.setSort(field as typeof prefs.sortField, prefs.sortDirection),
  );
  const handleToggleDirection = usePersistCallback(() =>
    service.setSort(prefs.sortField, prefs.sortDirection === 'desc' ? 'asc' : 'desc'),
  );
  const handleGroupByChange = usePersistCallback((groupBy: string) =>
    service.setGroupBy(groupBy as typeof prefs.groupBy),
  );

  return (
    <div className="flex shrink-0 items-center gap-1.5 border-b border-border px-3 py-2">
      <PullRequestSearchField
        value={prefs.searchQuery}
        busy={list.refreshing}
        label={t('searchPlaceholder')}
        placeholder={t('searchPlaceholder')}
        onChange={handleSearchChange}
      />
      <PullRequestFilterMenu
        labels={menuOptions.filterLabels}
        activeCount={list.activeFilterCount}
        state={prefs.state}
        stateOptions={menuOptions.stateOptions}
        onStateChange={handleStateChange}
        involvement={prefs.involvement}
        involvementOptions={menuOptions.involvementOptions}
        onInvolvementChange={handleInvolvementChange}
        repositoryKey={prefs.repositoryKey}
        repositoryOptions={repositoryOptions}
        onRepositoryChange={handleRepoChange}
        author={prefs.author}
        authorOptions={authorOptions}
        onAuthorChange={handleAuthorChange}
        selectedLabels={prefs.labels}
        availableLabels={list.availableLabels}
        onToggleLabel={handleToggleLabel}
        draft={prefs.draft}
        draftOptions={menuOptions.draftOptions}
        onDraftChange={handleDraftChange}
        reviewStatus={prefs.reviewStatus}
        reviewOptions={menuOptions.reviewOptions}
        onReviewChange={handleReviewChange}
        checksStatus={prefs.checksStatus}
        checksOptions={menuOptions.checksOptions}
        onChecksChange={handleChecksChange}
        onClearFilters={handleClearFilters}
      />
      <PullRequestDisplayMenu
        labels={menuOptions.displayLabels}
        sortField={prefs.sortField}
        sortDirection={prefs.sortDirection}
        sortOptions={menuOptions.sortOptions}
        onSortFieldChange={handleSortFieldChange}
        onToggleDirection={handleToggleDirection}
        groupBy={prefs.groupBy}
        groupOptions={menuOptions.groupOptions}
        onGroupByChange={handleGroupByChange}
      />
    </div>
  );
});
