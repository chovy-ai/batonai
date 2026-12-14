import { useService } from '@batonai/bedrock/di/react';
import { cn, usePersistCallback, useTranslator } from '@batonai/ui';
import { PullRequestListHeader, PullRequestSearchField } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo, useRef } from 'react';
import { IPullRequestService } from '../pull-request/contract/pull-request.interface';
import { pullRequestMessages } from './pull-request-i18n';
import { PullRequestListBody } from './pull-request-list-body';
import { usePullRequestCondensedTopbar } from './pull-request-list-column-hooks';
import { PullRequestListToolbar } from './pull-request-list-toolbar';
import { buildFilterMenuOptions, buildHeaderLabels } from './pull-request-view-labels';

export interface PullRequestListColumnProps {
  readonly maximizedAway?: boolean;
  readonly showRightPanelControl?: boolean;
  readonly onSelectPullRequestUrl?: (repoFullName: string, number: number) => void;
  readonly onOpenExternalUrl?: (url: string) => void;
  readonly onAddProject?: () => void;
}

export const PullRequestListColumn = observer(function PullRequestListColumn({
  maximizedAway = false,
  showRightPanelControl = true,
  onSelectPullRequestUrl,
  onOpenExternalUrl,
  onAddProject,
}: PullRequestListColumnProps) {
  const service = useService(IPullRequestService);
  const t = useTranslator(pullRequestMessages);
  const { availability, list, openTabs, rightPanelOpen, rightPanelMaximized } = service.model;
  const prefs = list.preferences;

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const markerRef = useRef<HTMLDivElement | null>(null);
  const inFlowSearchRef = useRef<HTMLDivElement | null>(null);
  const topbarSearchRef = useRef<HTMLDivElement | null>(null);

  const { condensed, searchOpen, setSearchOpen, setTopbarSearchFocused } =
    usePullRequestCondensedTopbar({
      scrollRef,
      markerRef,
      inFlowSearchRef,
      topbarSearchRef,
      availability,
      maximizedAway,
    });

  const headerLabels = useMemo(() => buildHeaderLabels(t), [t]);
  const menuOptions = useMemo(() => buildFilterMenuOptions(t), [t]);

  const handleRefresh = usePersistCallback(() => {
    void (availability === 'ready' ? service.refreshList() : service.recheckAvailability());
  });
  const handleStateChange = usePersistCallback((value: string) =>
    service.setListFilters({ state: value as typeof prefs.state }),
  );
  const handleInvolvementChange = usePersistCallback((value: string) =>
    service.setListFilters({ involvement: value as typeof prefs.involvement }),
  );
  const handleSearchChange = usePersistCallback((value: string) => service.setSearchQuery(value));
  const handleSearchSubmit = usePersistCallback((value: string) => {
    const trimmed = value.trim();
    if (!/^https?:\/\/[^/\s]+\/[^/\s]+\/[^/\s]+\/pull\/\d+/i.test(trimmed)) {
      return false;
    }
    void service.openPullRequestUrl(trimmed).then((ref) => {
      if (ref) {
        onSelectPullRequestUrl?.(`${ref.repo.owner}/${ref.repo.repo}`, ref.number);
      }
    });
    return true;
  });
  const handleSearchFocusWithin = usePersistCallback((focused: boolean) => {
    setTopbarSearchFocused(focused);
  });
  const handleToggleRightPanel = usePersistCallback(() => service.toggleRightPanel());
  const handleToggleMaximized = usePersistCallback(() => service.toggleRightPanelMaximized());

  const isBusy = list.refreshing || availability === 'checking';
  const searchInput = (
    <PullRequestSearchField
      value={prefs.searchQuery}
      busy={list.refreshing && prefs.searchQuery.trim().length > 0}
      label={t('searchPullRequestsAria')}
      placeholder={t('searchPlaceholder')}
      onChange={handleSearchChange}
      onSubmit={handleSearchSubmit}
    />
  );

  return (
    <div
      inert={maximizedAway || undefined}
      className={cn(
        '@container/pr-list flex min-h-0 min-w-0 flex-col overflow-x-hidden bg-background',
        maximizedAway ? 'w-0 flex-none' : 'flex-1',
      )}
    >
      <PullRequestListHeader
        condensed={condensed && availability === 'ready'}
        searchOpen={searchOpen}
        searchValue={prefs.searchQuery}
        searchInput={searchInput}
        topbarSearchRef={topbarSearchRef}
        refreshing={isBusy}
        state={prefs.state}
        stateOptions={menuOptions.stateOptions}
        involvement={prefs.involvement}
        involvementOptions={menuOptions.involvementOptions}
        rightPanelAvailable={openTabs.length > 0}
        rightPanelOpen={rightPanelOpen}
        rightPanelMaximized={rightPanelMaximized}
        showRightPanelControl={showRightPanelControl}
        labels={headerLabels}
        onStateChange={handleStateChange}
        onInvolvementChange={handleInvolvementChange}
        onSearchOpenChange={setSearchOpen}
        onSearchFocusWithin={handleSearchFocusWithin}
        onRefresh={handleRefresh}
        onToggleRightPanel={handleToggleRightPanel}
        onToggleRightPanelMaximized={handleToggleMaximized}
      />
      <div
        ref={scrollRef}
        className="topbar-scroll-fade scrollbar-gutter-both min-h-0 flex-1 overflow-y-auto"
      >
        <div className="mx-auto flex min-h-full w-full max-w-6xl flex-col gap-4 px-5 pt-6 pb-12 sm:px-6">
          {availability === 'ready' ? (
            <div className="flex flex-col gap-3">
              <PullRequestListToolbar
                searchInput={searchInput}
                searchContainerRef={inFlowSearchRef}
                condensed={condensed}
                refreshing={isBusy}
                onRefresh={handleRefresh}
              />
              <div ref={markerRef} aria-hidden className="-mt-3 h-px w-full" />
            </div>
          ) : null}
          <PullRequestListBody
            scrollRef={scrollRef}
            onSelectPullRequestUrl={onSelectPullRequestUrl}
            onOpenExternalUrl={onOpenExternalUrl}
            onAddProject={onAddProject}
          />
        </div>
      </div>
    </div>
  );
});
