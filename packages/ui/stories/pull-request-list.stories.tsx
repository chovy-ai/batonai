import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import {
  Button,
  PullRequestCompactFilterMenu,
  type PullRequestFilterChoice,
  PullRequestFilterMenu,
  PullRequestListEmpty,
  PullRequestListHeader,
  PullRequestListRightPanel,
  type PullRequestListRowItem,
  type PullRequestListRowLabels,
  PullRequestListSkeleton,
  type PullRequestListTabView,
  PullRequestListView,
  PullRequestSavedViewsMenu,
  PullRequestSearchField,
  PullRequestUnavailable,
  RefreshIcon,
  SharedTooltipProvider,
} from '../src/components';
import {
  ArrowDownUp,
  CalendarArrowDown,
  CalendarArrowUp,
  CircleCheck,
  CircleDashed,
  CircleSlash,
  CircleX,
  Clock,
  Eye,
  EyeOff,
  FolderGit2,
  GitMerge,
  GitPullRequestArrow,
  GitPullRequestClosed,
  GitPullRequestDraft,
  Layers,
  ListChecks,
  Maximize2,
  Minimize2,
  PenLine,
  UserLock,
} from '../src/icons';

const NOW_ISO = new Date(Date.now() - 18 * 60_000).toISOString();
const HOUR_AGO_ISO = new Date(Date.now() - 2 * 3600_000).toISOString();
const DAY_AGO_ISO = new Date(Date.now() - 26 * 3600_000).toISOString();

const authoredRows: PullRequestListRowItem[] = [
  {
    id: 'github.com:chovy-ai/batonai/42',
    host: 'github.com',
    owner: 'chovy-ai',
    repo: 'batonai',
    number: 42,
    title: 'Align Pull Requests workspace shell, condensed topbar, and multi-tab detail panel',
    htmlUrl: 'https://github.com/chovy-ai/batonai/pull/128',
    status: 'open',
    isDraft: false,
    hasConflicts: false,
    author: { login: 'chovy' },
    headBranch: 'codex/pr-list-parity',
    additions: 642,
    deletions: 184,
    checksStatus: 'passed',
    reviewStatus: 'approved',
    labels: [
      { name: 'feature', color: '0052cc', description: 'New capability' },
      { name: 'ui', color: '0e8a16', description: 'Design system & views' },
      { name: 'parity', color: '5319e7' },
      { name: 'desktop', color: 'fbca04' },
    ],
    updatedAt: NOW_ISO,
  },
  {
    id: 'github.com:chovy-ai/batonai/41',
    host: 'github.com',
    owner: 'chovy-ai',
    repo: 'batonai',
    number: 41,
    title: 'Support Shift speed actions and vertical drag-sweep close',
    htmlUrl: 'https://github.com/chovy-ai/batonai/pull/124',
    status: 'open',
    isDraft: false,
    hasConflicts: true,
    author: { login: 'chovy' },
    headBranch: 'codex/pr-speed-actions',
    additions: 215,
    deletions: 38,
    checksStatus: 'failed',
    reviewStatus: 'changes_requested',
    labels: [{ name: 'interaction', color: 'd93f0b' }],
    updatedAt: HOUR_AGO_ISO,
  },
];

const reviewRows: PullRequestListRowItem[] = [
  {
    id: 'github.com:chovy-ai/batonai/39',
    host: 'github.com',
    owner: 'chovy-ai',
    repo: 'batonai',
    number: 39,
    title: 'Add inline checks popover and job log viewer',
    htmlUrl: 'https://github.com/chovy-ai/batonai/pull/119',
    status: 'open',
    isDraft: true,
    hasConflicts: false,
    author: { login: 'alice' },
    headBranch: 'feat/checks-popover',
    additions: 1280,
    deletions: 94,
    checksStatus: 'running',
    reviewStatus: 'pending',
    labels: [
      { name: 'ci', color: '1d76db' },
      { name: 'needs-review', color: 'b60205' },
    ],
    updatedAt: HOUR_AGO_ISO,
  },
];

const otherRows: PullRequestListRowItem[] = [
  {
    id: 'github.com:chovy-ai/batonai/36',
    host: 'github.com',
    owner: 'chovy-ai',
    repo: 'batonai',
    number: 36,
    title: 'Fix markdown table horizontal overflow inside narrow review drawers',
    htmlUrl: 'https://github.com/chovy-ai/batonai/pull/112',
    status: 'merged',
    isDraft: false,
    hasConflicts: false,
    author: { login: 'bob' },
    headBranch: 'fix/markdown-table',
    additions: 32,
    deletions: 12,
    checksStatus: 'passed',
    reviewStatus: 'approved',
    labels: [{ name: 'bug', color: 'd73a4a' }],
    updatedAt: DAY_AGO_ISO,
    matchedElsewhere: true,
  },
  {
    id: 'github.com:chovy-ai/batonai/32',
    host: 'github.com',
    owner: 'chovy-ai',
    repo: 'batonai',
    number: 32,
    title: 'Experiment with legacy virtualizer scroll fade',
    htmlUrl: 'https://github.com/chovy-ai/batonai/pull/108',
    status: 'closed',
    isDraft: false,
    hasConflicts: false,
    author: { login: 'carol' },
    headBranch: 'exp/virtualizer',
    additions: 88,
    deletions: 140,
    checksStatus: 'cancelled',
    reviewStatus: 'none',
    labels: [],
    updatedAt: DAY_AGO_ISO,
  },
];

const sampleGroups = [
  { id: 'authored', label: 'Authored', items: authoredRows },
  { id: 'reviewRequested', label: 'Review requested', items: reviewRows },
  { id: 'others', label: 'Others', items: otherRows },
];

const stateOptions: readonly PullRequestFilterChoice[] = [
  { value: 'all', label: 'All', icon: Layers },
  { value: 'open', label: 'Open', icon: GitPullRequestArrow },
  { value: 'closed', label: 'Closed', icon: GitPullRequestClosed },
  { value: 'merged', label: 'Merged', icon: GitMerge },
];

const involvementOptions: readonly PullRequestFilterChoice[] = [
  { value: 'all', label: 'All', icon: Layers },
  { value: 'reviewing', label: 'Reviewing', icon: Eye },
  { value: 'authored', label: 'Authored', icon: PenLine },
];

const sortOptions: readonly PullRequestFilterChoice[] = [
  { value: 'ready', label: 'Merge readiness', icon: ListChecks },
  { value: 'blocked', label: 'Blocked on me', icon: UserLock },
  { value: 'updated', label: 'Recently updated', icon: Clock },
  { value: 'newest', label: 'Newest shown', icon: CalendarArrowDown },
  { value: 'oldest', label: 'Oldest shown', icon: CalendarArrowUp },
  { value: 'largest', label: 'Largest shown', icon: Maximize2 },
  { value: 'smallest', label: 'Smallest shown', icon: Minimize2 },
];

const draftOptions: readonly PullRequestFilterChoice[] = [
  { value: 'all', label: 'All', icon: Layers },
  { value: 'only', label: 'Drafts only', icon: GitPullRequestDraft },
  { value: 'hide', label: 'Hide drafts', icon: EyeOff },
];

const reviewOptions: readonly PullRequestFilterChoice[] = [
  { value: 'all', label: 'All', icon: Layers },
  { value: 'approved', label: 'Approved', icon: CircleCheck },
  { value: 'changes_requested', label: 'Changes requested', icon: CircleX },
  { value: 'pending', label: 'Review required', icon: CircleDashed },
  { value: 'none', label: 'No reviews', icon: CircleSlash },
];

const checksOptions: readonly PullRequestFilterChoice[] = [
  { value: 'all', label: 'All', icon: Layers },
  { value: 'passed', label: 'Passing', icon: CircleCheck },
  { value: 'failed', label: 'Failing', icon: CircleX },
];

const projectOptions: readonly PullRequestFilterChoice[] = [
  { value: '', label: 'All projects', icon: Layers },
  {
    value: 'github.com:chovy-ai/batonai',
    label: 'batonai',
    icon: FolderGit2,
    projectTitle: 'batonai',
  },
  {
    value: 'unavailable:p2',
    label: 'local-notes',
    icon: FolderGit2,
    projectTitle: 'local-notes',
    unavailable: 'No GitHub remote configured',
  },
];

const headerLabels = {
  pageTitle: 'Pull requests',
  breadcrumbAriaLabel: 'Pull requests breadcrumb',
  filterByState: 'Filter by state',
  filterByInvolvement: 'Filter by involvement',
  searchPullRequests: 'Search pull requests',
  refreshPullRequests: 'Refresh pull requests',
  toggleRightPanel: 'Toggle right panel',
  rightPanelUnavailable: 'Select a pull request first',
  maximizePanel: 'Maximize panel',
  restorePanel: 'Restore panel size',
};

const filterLabels = {
  trigger: 'Filters',
  state: 'State',
  involvement: 'Involvement',
  project: 'Project',
  author: 'Author',
  labels: 'Labels',
  draft: 'Draft',
  review: 'Review',
  checks: 'Checks',
  anyone: 'Anyone',
  anyLabel: 'Any',
  searchAuthorsPlaceholder: 'Search authors',
  noAuthorsFound: 'No authors found',
  formatAuthorMergedCount: (count: number) => `${count} merges loaded`,
  searchLabelsPlaceholder: 'Search labels',
  noLabelsFound: 'No labels found',
  formatSelectedLabelsCount: (count: number) => `${count} selected`,
  unavailableSuffix: 'Unavailable',
  clearFilters: 'Clear filters',
};

const savedViewsLabels = {
  triggerAriaLabel: 'Saved pull request views',
  defaultTriggerText: 'Views',
  modifiedAriaLabel: 'Modified view',
  saveCurrentView: 'Save current view…',
  updateSavedView: 'Update saved view',
  renameView: 'Rename view…',
  deleteView: 'Delete view',
  saveTitle: 'Save PR view',
  renameTitle: 'Rename PR view',
  description: 'Save your search, filters, and sort order on this device.',
  nameLabel: 'View name',
  namePlaceholder: 'PRs Requesting My Review',
  cancel: 'Cancel',
  save: 'Save',
  duplicateNameError: 'A view with that name already exists.',
  nameTooLongError: 'View name cannot exceed 60 characters.',
};

const sampleChecks = {
  'github.com:chovy-ai/batonai/42': [
    {
      id: 'c1',
      name: 'Typecheck & Lint',
      workflowName: 'CI',
      status: 'passed' as const,
      statusText: 'Passed',
      jobId: 1,
      detailsUrl: 'https://github.com/chovy-ai/batonai/actions/runs/1',
    },
    {
      id: 'c2',
      name: 'Storybook Visual Suite',
      workflowName: 'UI',
      status: 'passed' as const,
      statusText: 'Passed',
      jobId: 2,
      detailsUrl: 'https://github.com/chovy-ai/batonai/actions/runs/2',
    },
  ],
  'github.com:chovy-ai/batonai/41': [
    {
      id: 'c3',
      name: 'Unit Tests (Desktop)',
      workflowName: 'CI',
      status: 'failed' as const,
      statusText: 'Failed',
      jobId: 3,
      detailsUrl: 'https://github.com/chovy-ai/batonai/actions/runs/3',
    },
    {
      id: 'c4',
      name: 'Go Daemon Checks',
      workflowName: 'CI',
      status: 'passed' as const,
      statusText: 'Passed',
      jobId: 4,
    },
  ],
};

function getRowLabels(item: PullRequestListRowItem): PullRequestListRowLabels {
  return {
    statusLabel: item.isDraft
      ? 'Draft'
      : item.status === 'merged'
        ? 'Merged'
        : item.status === 'closed'
          ? 'Closed'
          : 'Open',
    conflictLabel: 'Has merge conflicts',
    checksLabel:
      item.checksStatus === 'passed'
        ? 'All checks passed'
        : item.checksStatus === 'failed'
          ? 'Some checks failed'
          : 'Checks running',
    checksLoadingText: 'Loading checks…',
    checksEmptyText: 'No checks reported',
    checkDetailsLabel: 'Details',
    reviewLabel:
      item.reviewStatus === 'approved'
        ? 'Approved'
        : item.reviewStatus === 'changes_requested'
          ? 'Changes requested'
          : 'Awaiting review',
    matchedElsewhereLabel: 'matched in description',
    copyLink: 'Copy link',
    openExternal: 'Open on GitHub',
    speedActions: {
      groupLabel: `Quick actions for #${item.number}`,
      close: 'Close',
      closeTooltip: 'Close immediately, or drag across rows to close several',
      merge: 'Merge',
      mergeTooltip: 'Merge immediately',
      ready: 'Ready for review',
      readyTooltip: 'Ready for review immediately',
      reopen: 'Reopen',
      reopenTooltip: 'Reopen immediately',
    },
  };
}

function WorkspaceHarness({
  condensed = false,
  searchExpanded = false,
  forceSpeedActions = false,
  withRightPanel = false,
  withPartialError = false,
  withLoadMore = false,
  activeFilterCount = 0,
}: {
  readonly condensed?: boolean;
  readonly searchExpanded?: boolean;
  readonly forceSpeedActions?: boolean;
  readonly withRightPanel?: boolean;
  readonly withPartialError?: boolean;
  readonly withLoadMore?: boolean;
  readonly activeFilterCount?: number;
}) {
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(searchExpanded);
  const [sort, setSort] = useState('ready');
  const [state, setState] = useState('open');
  const [involvement, setInvolvement] = useState('all');
  const [selectedLabels, setSelectedLabels] = useState<string[]>(['ui']);
  const [selectedId, setSelectedId] = useState<string | undefined>(
    withRightPanel ? 'github.com:chovy-ai/batonai/42' : undefined,
  );
  const [tabs, setTabs] = useState<PullRequestListTabView[]>([
    {
      id: 'github.com:chovy-ai/batonai/42',
      number: 42,
      title: authoredRows[0]?.title ?? '',
      fullName: 'chovy-ai/batonai',
      status: 'open',
      isDraft: false,
    },
    {
      id: 'github.com:chovy-ai/batonai/39',
      number: 39,
      title: reviewRows[0]?.title ?? '',
      fullName: 'chovy-ai/batonai',
      status: 'open',
      isDraft: true,
    },
    {
      id: 'github.com:chovy-ai/batonai/36',
      number: 36,
      title: otherRows[0]?.title ?? '',
      fullName: 'chovy-ai/batonai',
      status: 'merged',
      isDraft: false,
    },
  ]);

  const searchInput = (
    <PullRequestSearchField
      value={search}
      label="Search pull requests"
      placeholder="Search pull requests, or label:bug"
      onChange={setSearch}
    />
  );

  return (
    <SharedTooltipProvider>
      <div className="flex h-dvh w-full overflow-hidden bg-background text-foreground">
        <div className="@container/pr-list flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden bg-background">
          <PullRequestListHeader
            condensed={condensed}
            searchOpen={searchOpen}
            searchValue={search}
            searchInput={searchInput}
            refreshing={false}
            state={state}
            stateOptions={stateOptions}
            involvement={involvement}
            involvementOptions={involvementOptions}
            rightPanelAvailable={withRightPanel}
            rightPanelOpen={withRightPanel}
            rightPanelMaximized={false}
            showRightPanelControl={!withRightPanel}
            labels={headerLabels}
            onStateChange={setState}
            onInvolvementChange={setInvolvement}
            onSearchOpenChange={setSearchOpen}
            onRefresh={() => {}}
            onToggleRightPanel={() => {}}
            onToggleRightPanelMaximized={() => {}}
          />
          <div className="topbar-scroll-fade scrollbar-gutter-both min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto flex min-h-full w-full max-w-6xl flex-col gap-4 px-5 pt-6 pb-12 sm:px-6">
              {!condensed ? (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="min-w-44 basis-full @xl/pr-list:basis-0 @xl/pr-list:flex-1">
                    {searchInput}
                  </div>
                  <PullRequestCompactFilterMenu
                    label="Sort pull requests"
                    triggerIcon={<ArrowDownUp aria-hidden className="size-4" />}
                    triggerLabel="Sort"
                    outlined
                    value={sort}
                    options={sortOptions}
                    onChange={setSort}
                  />
                  <PullRequestFilterMenu
                    labels={filterLabels}
                    activeCount={activeFilterCount}
                    state={state}
                    stateOptions={stateOptions}
                    onStateChange={setState}
                    involvement={involvement}
                    involvementOptions={involvementOptions}
                    onInvolvementChange={setInvolvement}
                    repositoryKey=""
                    projectOptions={projectOptions}
                    onRepositoryChange={() => {}}
                    author=""
                    authorOptions={[
                      { actor: { login: 'chovy' }, count: 2, mergedCount: 14 },
                      { actor: { login: 'alice' }, count: 1, mergedCount: 8 },
                      { actor: { login: 'bob' }, count: 1, mergedCount: 3 },
                    ]}
                    onAuthorChange={() => {}}
                    selectedLabels={selectedLabels}
                    availableLabels={[
                      { name: 'ui', color: '0e8a16', count: 5 },
                      { name: 'feature', color: '0052cc', count: 4 },
                      { name: 'bug', color: 'd73a4a', count: 2 },
                    ]}
                    onToggleLabel={(name) =>
                      setSelectedLabels((prev) =>
                        prev.includes(name)
                          ? prev.filter((item) => item !== name)
                          : [...prev, name],
                      )
                    }
                    draft="all"
                    draftOptions={draftOptions}
                    onDraftChange={() => {}}
                    reviewStatus="all"
                    reviewOptions={reviewOptions}
                    onReviewChange={() => {}}
                    checksStatus="all"
                    checksOptions={checksOptions}
                    onChecksChange={() => {}}
                    onClearFilters={() => {}}
                  />
                  <PullRequestSavedViewsMenu
                    views={[
                      { id: 'v1', name: 'PRs Requesting My Review' },
                      { id: 'v2', name: 'Ready to Merge' },
                    ]}
                    activeViewId="v1"
                    modified
                    labels={savedViewsLabels}
                    onSelectView={() => {}}
                    onCreateView={() => {}}
                    onUpdateView={() => {}}
                    onRenameView={() => {}}
                    onDeleteView={() => {}}
                  />
                  <Button size="icon" variant="outline" aria-label="Refresh pull requests">
                    <RefreshIcon size="md" refreshing={false} />
                  </Button>
                </div>
              ) : null}
              <PullRequestListView
                groups={sampleGroups}
                showGroupHeaders
                showRepoInRow
                selectedKey={selectedId}
                checksByRow={sampleChecks}
                forceSpeedActions={forceSpeedActions}
                getRowLabels={getRowLabels}
                onSelect={(item) => setSelectedId(item.id)}
                onLoadChecks={() => {}}
                onCopyLink={() => {}}
                onOpenExternal={() => {}}
                onSpeedAction={() => {}}
              />
              {withPartialError ? (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-warning/30 bg-warning-surface px-3 py-2 text-xs text-foreground">
                  <span className="min-w-0 truncate">
                    chovy-ai/legacy-api: GitHub API rate limit exceeded. Showing the last pull
                    requests loaded.
                  </span>
                  <Button size="xs" variant="outline">
                    Retry
                  </Button>
                </div>
              ) : null}
              {withLoadMore ? (
                <div className="flex justify-center py-3 text-xs text-muted-foreground">
                  <Button size="sm" variant="outline">
                    Load more pull requests
                  </Button>
                </div>
              ) : null}
            </div>
          </div>
        </div>
        {withRightPanel ? (
          <PullRequestListRightPanel
            open
            isCompact={false}
            width={520}
            maximized={false}
            tabs={tabs}
            activeTabId={selectedId ?? tabs[0]?.id ?? null}
            labels={{
              panelTitle: 'Pull request panel',
              resizeLabel: 'Resize panel',
              closeTab: 'Close tab',
              closeOthers: 'Close others',
              closeToRight: 'Close to right',
              closeAll: 'Close all',
              maximize: 'Maximize panel',
              restore: 'Restore panel size',
              closePanel: 'Close right panel',
            }}
            onWidthChange={() => {}}
            onActivateTab={setSelectedId}
            onCloseTab={(id) => setTabs((prev) => prev.filter((item) => item.id !== id))}
            onCloseOtherTabs={(id) => setTabs((prev) => prev.filter((item) => item.id === id))}
            onCloseTabsToRight={() => {}}
            onCloseAllTabs={() => setTabs([])}
            onToggleMaximized={() => {}}
            onClosePanel={() => {}}
          >
            <div className="flex flex-1 flex-col gap-3 p-5">
              <div className="text-xs text-muted-foreground">chovy-ai/batonai PR 42</div>
              <h2 className="text-base font-semibold text-foreground">
                {authoredRows[0]?.title ?? ''}
              </h2>
              <p className="text-sm text-muted-foreground">
                Multi-tab PR detail surface mounted inside the resizable right panel.
              </p>
            </div>
          </PullRequestListRightPanel>
        ) : null}
      </div>
    </SharedTooltipProvider>
  );
}

const meta = {
  title: 'Pull Request/List Components',
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const FullWorkspaceDefault: Story = {
  render: () => <WorkspaceHarness />,
};

export const WorkspaceWithRightPanelTabs: Story = {
  render: () => <WorkspaceHarness withRightPanel />,
};

export const CondensedTopbarSearch: Story = {
  render: () => <WorkspaceHarness condensed searchExpanded />,
};

export const FiltersAndMenusToolbar: Story = {
  render: () => <WorkspaceHarness activeFilterCount={2} />,
};

export const ShiftSpeedActions: Story = {
  render: () => <WorkspaceHarness forceSpeedActions />,
};

export const PartialErrorAndLoadMore: Story = {
  render: () => <WorkspaceHarness withPartialError withLoadMore />,
};

export const LoadingSkeleton: Story = {
  render: () => (
    <div className="mx-auto max-w-6xl bg-background px-6 py-8">
      <PullRequestListSkeleton rows={7} caption="Loading pull requests…" />
    </div>
  ),
};

export const EmptyNoProjects: Story = {
  render: () => (
    <div className="flex h-dvh bg-background">
      <PullRequestListEmpty
        variant="no_projects"
        title="No projects in this workspace"
        description="Add a project, and the pull requests from its repository appear here."
        addProjectLabel="Add project"
        onAddProject={() => {}}
      />
    </div>
  ),
};

export const EmptySearchState: Story = {
  render: () => (
    <div className="flex h-dvh bg-background">
      <PullRequestListEmpty
        variant="search_empty"
        title="Nothing matches “label:urgent refactor-query-engine…”"
        description="Try fewer words, or search by number, author, or branch."
        clearLabel="Clear search"
        refreshLabel="Check again"
        onClearFilters={() => {}}
        onRefresh={() => {}}
      />
    </div>
  ),
};

export const EmptyFilteredWithLoadMore: Story = {
  render: () => (
    <div className="flex h-dvh bg-background">
      <PullRequestListEmpty
        variant="filtered_empty"
        title="Nothing under these filters"
        description="Widen the state, involvement, or project filter to see more."
        clearLabel="Clear filters"
        loadMoreLabel="Load more pull requests"
        refreshLabel="Check again"
        canLoadMore
        onClearFilters={() => {}}
        onLoadMore={() => {}}
        onRefresh={() => {}}
      />
    </div>
  ),
};

export const EmptyWorkspaceState: Story = {
  render: () => (
    <div className="flex h-dvh bg-background">
      <PullRequestListEmpty
        variant="empty"
        title="No pull requests"
        description="Pull requests from every project in this workspace appear here."
        refreshLabel="Check again"
        onRefresh={() => {}}
      />
    </div>
  ),
};

export const UnavailableState: Story = {
  render: () => (
    <div className="flex h-dvh bg-background">
      <PullRequestUnavailable
        title="Not signed in to GitHub CLI"
        description="Run gh auth login in your terminal to sign in, then re-check."
        commandHint="gh auth login"
        retryLabel="Re-check"
        externalUrl="https://cli.github.com"
        externalLabel="Open GitHub CLI docs"
        onRetry={() => {}}
        onOpenExternal={() => {}}
      />
    </div>
  ),
};
