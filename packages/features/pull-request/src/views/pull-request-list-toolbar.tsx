import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  PullRequestCompactFilterMenu,
  type PullRequestFilterChoice,
  PullRequestFilterMenu,
  PullRequestSavedViewsMenu,
  RefreshIcon,
} from '@batonai/ui/components';
import { ArrowDownUp, FolderGit2, Layers } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type ReactNode, type RefObject, useMemo } from 'react';
import { IPullRequestService } from '../pull-request/contract/pull-request.interface';
import { pullRequestMessages } from './pull-request-i18n';
import { usePullRequestSavedViews } from './pull-request-list-toolbar-helpers';
import { buildFilterMenuOptions, buildSavedViewsLabels } from './pull-request-view-labels';

export interface PullRequestListToolbarProps {
  readonly searchInput: ReactNode;
  readonly searchContainerRef: RefObject<HTMLDivElement | null>;
  readonly condensed: boolean;
  readonly refreshing: boolean;
  readonly onRefresh: () => void;
}

export const PullRequestListToolbar = observer(function PullRequestListToolbar({
  searchInput,
  searchContainerRef,
  condensed,
  refreshing,
  onRefresh,
}: PullRequestListToolbarProps) {
  const service = useService(IPullRequestService);
  const t = useTranslator(pullRequestMessages);
  const { list, repositories, unavailableProjects } = service.model;
  const prefs = list.preferences;
  const effective = list.effectiveMenuValues;
  const savedViews = usePullRequestSavedViews(service);

  const menuOptions = useMemo(() => buildFilterMenuOptions(t), [t]);
  const savedViewsLabels = useMemo(() => buildSavedViewsLabels(t), [t]);
  const sortTriggerIcon = useMemo(() => <ArrowDownUp aria-hidden className="size-4" />, []);

  const projectOptions = useMemo<PullRequestFilterChoice[]>(
    () => [
      { value: '', label: t('filterAllProjects'), icon: Layers },
      ...repositories.map((repo) => ({
        value: repo.key,
        label: repo.projectTitle || repo.fullName,
        icon: FolderGit2,
        projectTitle: repo.projectTitle || repo.fullName,
        projectIconDataUrl: repo.iconDataUrl,
      })),
      ...unavailableProjects.map((project) => ({
        value: `unavailable:${project.id}`,
        label: project.title,
        icon: FolderGit2,
        projectTitle: project.title,
        projectIconDataUrl: project.iconDataUrl,
        unavailable: project.reason,
      })),
    ],
    [repositories, t, unavailableProjects],
  );

  const handleSortChange = usePersistCallback((value: string) =>
    service.setSort(value as typeof prefs.sort),
  );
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
    service.applyFiltersFromMenu({ author: value }),
  );
  const handleToggleLabel = usePersistCallback((name: string) => {
    const exists = prefs.labels.some((item) => item.toLowerCase() === name.toLowerCase());
    const next = exists
      ? prefs.labels.filter((item) => item.toLowerCase() !== name.toLowerCase())
      : [...prefs.labels, name];
    service.setListFilters({ labels: next });
  });
  const handleDraftChange = usePersistCallback((value: string) =>
    service.applyFiltersFromMenu({ draft: value as typeof prefs.draft }),
  );
  const handleReviewChange = usePersistCallback((value: string) =>
    service.applyFiltersFromMenu({ reviewStatus: value as typeof prefs.reviewStatus }),
  );
  const handleChecksChange = usePersistCallback((value: string) =>
    service.applyFiltersFromMenu({ checksStatus: value as typeof prefs.checksStatus }),
  );
  const handleClearFilters = usePersistCallback(() => service.resetListFilters());

  return (
    <div ref={searchContainerRef} className="flex flex-wrap items-center gap-2">
      <div className="min-w-44 basis-full @xl/pr-list:basis-0 @xl/pr-list:flex-1">
        {searchInput}
      </div>
      <PullRequestCompactFilterMenu
        label={t('sortPullRequestsLabel')}
        triggerIcon={sortTriggerIcon}
        triggerLabel={t('sortButton')}
        outlined
        value={prefs.sort}
        options={menuOptions.sortOptions}
        onChange={handleSortChange}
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
        projectOptions={projectOptions}
        onRepositoryChange={handleRepoChange}
        author={effective.author}
        authorOptions={list.authorFacets}
        onAuthorChange={handleAuthorChange}
        selectedLabels={prefs.labels}
        availableLabels={list.labelFacets}
        onToggleLabel={handleToggleLabel}
        draft={effective.draft}
        draftOptions={menuOptions.draftOptions}
        onDraftChange={handleDraftChange}
        reviewStatus={effective.reviewStatus}
        reviewOptions={menuOptions.reviewOptions}
        onReviewChange={handleReviewChange}
        checksStatus={effective.checksStatus}
        checksOptions={menuOptions.checksOptions}
        onChecksChange={handleChecksChange}
        onClearFilters={handleClearFilters}
      />
      <PullRequestSavedViewsMenu
        views={savedViews.items}
        activeViewId={savedViews.activeViewId}
        modified={savedViews.modified}
        suggestedName={prefs.involvement === 'reviewing' ? t('viewNamePlaceholder') : ''}
        labels={savedViewsLabels}
        onSelectView={savedViews.onSelectView}
        onCreateView={savedViews.onCreateView}
        onUpdateView={savedViews.onUpdateView}
        onRenameView={savedViews.onRenameView}
        onDeleteView={savedViews.onDeleteView}
      />
      {!condensed ? (
        <Button
          size="icon"
          variant="outline"
          aria-label={t('refreshPullRequestsAria')}
          disabled={refreshing}
          onClick={onRefresh}
        >
          <RefreshIcon size="md" refreshing={refreshing} />
        </Button>
      ) : null}
    </div>
  );
});
