import {
  Button,
  ConversationSidebarGroup,
  ConversationSidebarRow,
  ConversationSidebarShell,
  SharedTooltipProvider,
  type SidebarProjectOption,
} from '@batonai/ui/components';
import { Plus } from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

const meta: Meta<typeof ConversationSidebarShell> = {
  title: 'Workspace/ConversationSidebar',
  component: ConversationSidebarShell,
  decorators: [
    (Story) => (
      <SharedTooltipProvider>
        <Story />
      </SharedTooltipProvider>
    ),
  ],
};

export default meta;

type Story = StoryObj<typeof ConversationSidebarShell>;

const noop = () => undefined;

const SAMPLE_FAVICON_BLUE =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16" rx="4" fill="royalblue"/><text x="8" y="11.5" font-size="9" font-weight="700" fill="white" text-anchor="middle" font-family="sans-serif">B</text></svg>',
  );

const SAMPLE_PROJECTS: readonly SidebarProjectOption[] = [
  { id: 'p1', title: 'batonai-core', iconDataUrl: SAMPLE_FAVICON_BLUE, pinned: true },
  { id: 'p2', title: 'design-system', pinned: true },
  { id: 'p3', title: 'daemon-engine' },
  { id: 'p4', title: 'desktop-shell' },
  { id: 'p5', title: 'protocol-docs' },
];

const rowLabels = {
  actions: 'Actions',
  pin: 'Pin',
  unpin: 'Unpin',
  rename: 'Rename…',
  archive: 'Archive',
  restore: 'Restore',
  filterProject: 'Filter by project',
  copyGroup: 'Copy',
  copyPath: 'Path',
  openInEditor: 'Open in editor',
  copyId: 'Conversation ID',
  fork: 'Fork conversation',
  remove: 'Delete…',
  untitled: 'Untitled conversation',
  backgroundTasksCount: '2 background tasks',
  statusRunning: 'Working',
  statusWaiting: 'Approval',
  statusInput: 'Input',
  statusError: 'Failed',
  statusUnread: 'Done',
};

const folderMenuLabels = {
  newInProject: 'New conversation in project',
  filterProject: 'Filter by project',
  pinProject: 'Pin project',
  unpinProject: 'Unpin project',
  openInEditor: 'Open in editor',
  hideProject: 'Hide project',
};

const shellLabels = {
  newConversation: 'New conversation',
  addProject: 'Add project',
  searchPlaceholder: 'Search',
  clearSearch: 'Clear search',
  recentSearches: 'Recent searches',
  clearSearchHistory: 'Clear search history',
  filterProjects: 'Projects',
  allProjects: 'All projects',
  searchProjectsPlaceholder: 'Search projects…',
  noProjectsFound: 'No matching projects.',
  pinProject: 'Pin project',
  unpinProject: 'Unpin project',
  draftEmptyLabel: 'New draft',
  draftDiscardLabel: 'Discard draft',
  searchEmptyLabel: 'No conversations found',
  searchUntitledLabel: 'Untitled conversation',
  searchArchivedLabel: 'Archived',
};

export const Default: Story = {
  render: () => (
    <div className="flex h-130 w-68 flex-col border border-sidebar-border bg-sidebar p-2 text-sidebar-foreground">
      <ConversationSidebarShell
        searchQuery=""
        projects={SAMPLE_PROJECTS}
        newConversationShortcutLabel="⌘N"
        labels={shellLabels}
        onSearchChange={noop}
        onSelectProjectFilter={noop}
        onTogglePinProject={noop}
        onAddProject={noop}
        onNewConversation={noop}
      >
        <ConversationSidebarGroup
          id="active"
          variant="plain"
          label="Active"
          count={2}
          expanded={true}
          onToggle={noop}
        >
          <ConversationSidebarRow
            id="c1"
            title="Baton AI Worktree From Remote Main"
            projectTitle="code"
            environmentLabel="Vision004's Mac Mini"
            provider="claude"
            status="unread"
            active={true}
            labels={rowLabels}
            onSelect={noop}
            onToggleArchive={noop}
          />
          <ConversationSidebarRow
            id="c2"
            title="Approve tool command"
            projectTitle="batonai-core"
            projectIconDataUrl={SAMPLE_FAVICON_BLUE}
            environmentLabel="chovy的Mac mini"
            provider="codex"
            status="waiting"
            active={false}
            labels={rowLabels}
            onSelect={noop}
            onToggleArchive={noop}
          />
        </ConversationSidebarGroup>
        <ConversationSidebarGroup
          id="working"
          variant="shelf"
          label="Working"
          count={1}
          expanded={true}
          onToggle={noop}
          className="mt-auto pt-2"
        >
          <ConversationSidebarRow
            id="c3"
            title="Implement sidebar & timeline"
            projectTitle="baton-ai-workspace"
            environmentLabel="chovy的Mac mini"
            provider="antigravity"
            status="running"
            runningDuration="25s"
            active={false}
            labels={rowLabels}
            onSelect={noop}
            onToggleArchive={noop}
          />
        </ConversationSidebarGroup>
      </ConversationSidebarShell>
    </div>
  ),
};

export const ProjectFilterOpen: Story = {
  render: () => {
    const [selectedIds, setSelectedIds] = useState<readonly string[]>(['p2']);
    const [pinnedIds, setPinnedIds] = useState<readonly string[]>(['p1', 'p2']);

    const projects = SAMPLE_PROJECTS.map((project) => ({
      ...project,
      pinned: pinnedIds.includes(project.id),
    }));

    return (
      <div className="flex h-130 w-80 flex-col border border-sidebar-border bg-sidebar p-2 text-sidebar-foreground">
        <ConversationSidebarShell
          searchQuery=""
          projects={projects}
          selectedProjectIds={selectedIds}
          defaultProjectFilterOpen
          newConversationShortcutLabel="⌘N"
          labels={shellLabels}
          onSearchChange={noop}
          onSelectProjectFilter={(id, multi) => {
            if (!id) {
              setSelectedIds([]);
              return;
            }
            if (!multi) {
              setSelectedIds([id]);
              return;
            }
            setSelectedIds((prev) =>
              prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
            );
          }}
          onTogglePinProject={(id) =>
            setPinnedIds((prev) =>
              prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
            )
          }
          onAddProject={noop}
          onNewConversation={noop}
        >
          <ConversationSidebarGroup
            id="p2"
            label="design-system"
            count={2}
            expanded={true}
            showFolderIcon
            onToggle={noop}
          >
            <ConversationSidebarRow
              id="c10"
              title="Align token radii with T3"
              preview="Ready"
              status="ready"
              active={true}
              labels={rowLabels}
              onSelect={noop}
            />
          </ConversationSidebarGroup>
        </ConversationSidebarShell>
      </div>
    );
  },
};

export const MultiProjectScope: Story = {
  render: () => (
    <div className="flex h-130 w-68 flex-col border border-sidebar-border bg-sidebar p-2 text-sidebar-foreground">
      <ConversationSidebarShell
        searchQuery=""
        projects={SAMPLE_PROJECTS}
        selectedProjectIds={['p2', 'p3']}
        newConversationShortcutLabel="⌘N"
        labels={shellLabels}
        onSearchChange={noop}
        onSelectProjectFilter={noop}
        onTogglePinProject={noop}
        onAddProject={noop}
        onNewConversation={noop}
      >
        <div className="flex flex-col items-center gap-2 px-2 py-6 text-center text-xs text-sidebar-muted-foreground">
          <span>No active conversations in these projects</span>
          <Button
            variant="ghost-muted"
            size="xs"
            onClick={noop}
            className="h-auto rounded-md border-sidebar-border px-2.5 py-1 text-2xs sm:h-auto sm:text-2xs text-sidebar-muted-foreground hover:bg-sidebar-row-hover hover:text-sidebar-foreground"
          >
            Show all projects
          </Button>
        </div>
      </ConversationSidebarShell>
    </div>
  ),
};

export const ActiveSearch: Story = {
  render: () => {
    const [query, setQuery] = useState('sidebar');
    const [history, setHistory] = useState<readonly string[]>([
      'sidebar',
      'command palette',
      'diff viewer',
    ]);

    return (
      <div className="flex h-130 w-68 flex-col border border-sidebar-border bg-sidebar p-2 text-sidebar-foreground">
        <ConversationSidebarShell
          searchQuery={query}
          recentSearchQueries={history}
          projects={SAMPLE_PROJECTS}
          newConversationShortcutLabel="⌘N"
          searchResults={[
            {
              id: 'c1',
              title: 'Refactor sidebar project scope menu',
              projectTitle: 'batonai-core',
              projectIconDataUrl: SAMPLE_FAVICON_BLUE,
              matchLabel: 'Preview:',
              matchSnippet: 'Added Shift+click multi-project sidebar filter',
              timestamp: '3m',
              active: true,
            },
            {
              id: 'c2',
              title: 'Fix sidebar search input alignment',
              projectTitle: 'design-system',
              matchLabel: 'Preview:',
              matchSnippet: 'Reset inner input padding in sidebar header',
              timestamp: '18m',
            },
            {
              id: 'c3',
              title: 'Archive old sidebar experiments',
              projectTitle: 'daemon-engine',
              timestamp: '4d',
              archived: true,
            },
          ]}
          labels={shellLabels}
          onSearchChange={setQuery}
          onClearSearchHistory={() => setHistory([])}
          onSelectSearchResult={noop}
          onSelectProjectFilter={noop}
          onAddProject={noop}
          onNewConversation={noop}
        >
          <div />
        </ConversationSidebarShell>
      </div>
    );
  },
};

export const EmptyNoProjects: Story = {
  render: () => (
    <div className="flex h-130 w-68 flex-col border border-sidebar-border bg-sidebar p-2 text-sidebar-foreground">
      <ConversationSidebarShell
        searchQuery=""
        projects={[]}
        newConversationDisabled
        newConversationShortcutLabel="⌘N"
        labels={shellLabels}
        onSearchChange={noop}
        onSelectProjectFilter={noop}
        onAddProject={noop}
        onNewConversation={noop}
      >
        <div className="flex flex-col items-center gap-2 px-2 py-6 text-center text-xs text-sidebar-muted-foreground">
          <span>No projects yet</span>
          <Button
            variant="ghost-muted"
            size="xs"
            onClick={noop}
            className="h-auto rounded-md border-sidebar-border px-2.5 py-1 text-2xs sm:h-auto sm:text-2xs text-sidebar-muted-foreground hover:bg-sidebar-row-hover hover:text-sidebar-foreground"
          >
            <Plus className="size-3" aria-hidden />
            Add project
          </Button>
        </div>
      </ConversationSidebarShell>
    </div>
  ),
};

export const GroupedSections: Story = {
  render: () => (
    <div className="flex h-175 w-72 flex-col border border-sidebar-border bg-sidebar p-2 text-sidebar-foreground">
      <ConversationSidebarShell
        searchQuery=""
        projects={SAMPLE_PROJECTS}
        newConversationShortcutLabel="⌘N"
        drafts={[
          {
            draftId: 'd1',
            projectTitle: 'design-system',
            preview: 'Polish sidebar hover transitions and focus rings',
            active: false,
          },
        ]}
        labels={shellLabels}
        onSearchChange={noop}
        onSelectProjectFilter={noop}
        onTogglePinProject={noop}
        onAddProject={noop}
        onNewConversation={noop}
        onSelectDraft={noop}
        onDiscardDraft={noop}
      >
        <ConversationSidebarGroup
          id="pinned"
          variant="shelf"
          label="Pinned"
          count={1}
          expanded={true}
          onToggle={noop}
        >
          <ConversationSidebarRow
            id="pin-1"
            title="Release checklist for v0.9"
            timestamp="4m"
            projectTitle="batonai-core"
            projectIconDataUrl={SAMPLE_FAVICON_BLUE}
            cwd="/Users/dev/batonai-core"
            provider="claude"
            status="ready"
            active={false}
            pinned={true}
            labels={rowLabels}
            onSelect={noop}
            onTogglePin={noop}
            onToggleArchive={noop}
            onStartRename={noop}
            onRemove={noop}
          />
        </ConversationSidebarGroup>

        <ConversationSidebarGroup
          id="p1"
          label="batonai-core"
          count={8}
          expanded={true}
          showFolderIcon
          projectIconDataUrl={SAMPLE_FAVICON_BLUE}
          hiddenCount={2}
          showMoreLabel="Show 2 more"
          addLabel="New conversation in batonai-core"
          folderMenuLabels={folderMenuLabels}
          onToggle={noop}
          onAdd={noop}
          onShowMore={noop}
        >
          <ConversationSidebarRow
            id="c1"
            title="Implement sidebar & timeline parity"
            preview="Running vitest browser suite"
            runningDuration="1m 24s"
            projectTitle="batonai-core"
            projectIconDataUrl={SAMPLE_FAVICON_BLUE}
            cwd="/Users/dev/batonai-core"
            provider="claude"
            backgroundTasks={2}
            status="running"
            active={true}
            inFolder
            labels={rowLabels}
            onSelect={noop}
            onTogglePin={noop}
            onToggleArchive={noop}
            onStartRename={noop}
            onFork={noop}
            onCopyPath={noop}
            onCopyId={noop}
            onOpenInEditor={noop}
            onRemove={noop}
          />
          <ConversationSidebarRow
            id="c2"
            title="Approve pnpm build command"
            projectTitle="batonai-core"
            cwd="/Users/dev/batonai-core"
            provider="codex"
            status="waiting"
            active={false}
            inFolder
            labels={rowLabels}
            onSelect={noop}
            onTogglePin={noop}
            onToggleArchive={noop}
            onRemove={noop}
          />
          <ConversationSidebarRow
            id="c3"
            title="Confirm target branch for release"
            projectTitle="batonai-core"
            provider="antigravity"
            status="input"
            active={false}
            inFolder
            labels={rowLabels}
            onSelect={noop}
            onTogglePin={noop}
            onToggleArchive={noop}
            onRemove={noop}
          />
          <ConversationSidebarRow
            id="c4"
            title="Migrate database index"
            projectTitle="batonai-core"
            provider="claude"
            status="error"
            active={false}
            inFolder
            labels={rowLabels}
            onSelect={noop}
            onTogglePin={noop}
            onToggleArchive={noop}
            onRemove={noop}
          />
          <ConversationSidebarRow
            id="c5"
            title="Review token architecture notes"
            projectTitle="batonai-core"
            provider="codex"
            status="unread"
            active={false}
            inFolder
            labels={rowLabels}
            onSelect={noop}
            onTogglePin={noop}
            onToggleArchive={noop}
            onRemove={noop}
          />
          <ConversationSidebarRow
            id="c6"
            title="Clean up unused CSS variables"
            timestamp="2h"
            projectTitle="batonai-core"
            status="ready"
            hasUnsentDraft
            active={false}
            inFolder
            labels={rowLabels}
            onSelect={noop}
            onTogglePin={noop}
            onToggleArchive={noop}
            onRemove={noop}
          />
        </ConversationSidebarGroup>

        <ConversationSidebarGroup
          id="p2"
          label="design-system"
          count={3}
          expanded={false}
          showFolderIcon
          folderStatusDot="waiting"
          folderStatusLabel="needs you"
          addLabel="New conversation in design-system"
          onToggle={noop}
          onAdd={noop}
        >
          <div />
        </ConversationSidebarGroup>

        <ConversationSidebarGroup
          id="p3"
          label="daemon-engine"
          count={2}
          expanded={false}
          showFolderIcon
          folderStatusDot="failed"
          folderStatusLabel="failed"
          addLabel="New conversation in daemon-engine"
          onToggle={noop}
          onAdd={noop}
        >
          <div />
        </ConversationSidebarGroup>

        <ConversationSidebarGroup
          id="archived"
          variant="shelf"
          label="Archived"
          count={2}
          expanded={true}
          onToggle={noop}
          className="mt-auto pt-2"
        >
          <ConversationSidebarRow
            id="arch-1"
            title="Initial workspace scaffolding"
            timestamp="5d"
            projectTitle="daemon-engine"
            status="ready"
            archived={true}
            active={false}
            labels={rowLabels}
            onSelect={noop}
            onToggleArchive={noop}
            onRemove={noop}
          />
        </ConversationSidebarGroup>
      </ConversationSidebarShell>
    </div>
  ),
};

export const RowMenuOpen: Story = {
  render: () => (
    <div className="flex h-130 w-96 flex-col border border-sidebar-border bg-sidebar p-2 text-sidebar-foreground">
      <div className="flex min-h-0 w-68 flex-1 flex-col">
        <ConversationSidebarShell
          searchQuery=""
          projects={SAMPLE_PROJECTS}
          labels={shellLabels}
          onSearchChange={noop}
          onSelectProjectFilter={noop}
          onAddProject={noop}
          onNewConversation={noop}
        >
          <ConversationSidebarGroup
            id="p1"
            label="batonai-core"
            count={2}
            expanded={true}
            showFolderIcon
            projectIconDataUrl={SAMPLE_FAVICON_BLUE}
            onToggle={noop}
          >
            <ConversationSidebarRow
              id="c1"
              title="Refine sidebar row menu"
              timestamp="5m"
              projectTitle="batonai-core"
              cwd="/Users/dev/batonai-core"
              provider="claude"
              status="ready"
              active={true}
              inFolder
              defaultMenuOpen
              labels={rowLabels}
              onSelect={noop}
              onStartRename={noop}
              onTogglePin={noop}
              onToggleArchive={noop}
              onFilterProject={noop}
              onCopyPath={noop}
              onOpenInEditor={noop}
              onCopyId={noop}
              onFork={noop}
              onRemove={noop}
            />
            <ConversationSidebarRow
              id="c2"
              title="Verify keyboard focus navigation"
              timestamp="1h"
              projectTitle="batonai-core"
              status="ready"
              active={false}
              inFolder
              labels={rowLabels}
              onSelect={noop}
            />
          </ConversationSidebarGroup>
        </ConversationSidebarShell>
      </div>
    </div>
  ),
};

export const InlineRenameAndJumpHints: Story = {
  render: () => {
    const [editingValue, setEditingValue] = useState('Implement sidebar parity');
    return (
      <div className="flex h-130 w-72 flex-col border border-sidebar-border bg-sidebar p-2 text-sidebar-foreground">
        <ConversationSidebarShell
          searchQuery=""
          projects={SAMPLE_PROJECTS}
          showJumpHints
          drafts={[
            {
              draftId: 'd1',
              projectTitle: 'design-system',
              preview: 'Draft prompt with jump hint',
              active: true,
              jumpIndex: 1,
            },
          ]}
          labels={shellLabels}
          onSearchChange={noop}
          onSelectProjectFilter={noop}
          onAddProject={noop}
          onNewConversation={noop}
          onSelectDraft={noop}
          onDiscardDraft={noop}
        >
          <ConversationSidebarGroup
            id="p1"
            label="batonai-core"
            count={3}
            expanded={true}
            showFolderIcon
            projectIconDataUrl={SAMPLE_FAVICON_BLUE}
            onToggle={noop}
          >
            <ConversationSidebarRow
              id="c1"
              title="Implement sidebar parity"
              status="ready"
              active={true}
              inFolder
              editing={true}
              editingValue={editingValue}
              labels={rowLabels}
              onSelect={noop}
              onChangeRename={setEditingValue}
              onCommitRename={noop}
              onCancelRename={noop}
            />
            <ConversationSidebarRow
              id="c2"
              title="Audit token radii"
              timestamp="12m"
              status="ready"
              active={false}
              inFolder
              jumpIndex={2}
              showJumpHints
              labels={rowLabels}
              onSelect={noop}
            />
            <ConversationSidebarRow
              id="c3"
              title="Verify axe-core contrast"
              status="unread"
              active={false}
              inFolder
              jumpIndex={3}
              showJumpHints
              labels={rowLabels}
              onSelect={noop}
            />
          </ConversationSidebarGroup>
        </ConversationSidebarShell>
      </div>
    );
  },
};

export const DragDropZones: Story = {
  render: () => (
    <div className="flex h-130 w-72 flex-col border border-sidebar-border bg-sidebar p-2 text-sidebar-foreground">
      <ConversationSidebarShell
        searchQuery=""
        projects={SAMPLE_PROJECTS}
        labels={shellLabels}
        onSearchChange={noop}
        onSelectProjectFilter={noop}
        onAddProject={noop}
        onNewConversation={noop}
      >
        <ConversationSidebarGroup
          id="pinned"
          variant="shelf"
          label="Pinned"
          count={0}
          expanded={true}
          dropZone="pinned"
          dropBoundaryLabel="Pinned"
          dropActionBadgeLabel="Pin"
          forceDropDragging
          forceDropOver
          hideWhenEmpty
          onToggle={noop}
          onDropConversation={noop}
        >
          {null}
        </ConversationSidebarGroup>
        <ConversationSidebarGroup
          id="p1"
          label="batonai-core"
          count={2}
          expanded={true}
          showFolderIcon
          projectIconDataUrl={SAMPLE_FAVICON_BLUE}
          dropZone="active"
          dropBoundaryLabel="Active"
          dropActionBadgeLabel="Move to active"
          forceDropDragging
          onToggle={noop}
          onDropConversation={noop}
        >
          <ConversationSidebarRow
            id="c1"
            title="Drag me into Pinned or Archived"
            timestamp="2m"
            status="ready"
            active={true}
            inFolder
            labels={rowLabels}
            onSelect={noop}
          />
        </ConversationSidebarGroup>
        <ConversationSidebarGroup
          id="archived"
          variant="shelf"
          label="Archived"
          count={0}
          expanded={false}
          dropZone="archived"
          dropBoundaryLabel="Archived"
          dropActionBadgeLabel="Archive"
          forceDropDragging
          hideWhenEmpty
          onToggle={noop}
          onDropConversation={noop}
          className="mt-auto pt-2"
        >
          {null}
        </ConversationSidebarGroup>
      </ConversationSidebarShell>
    </div>
  ),
};

export const DeleteConfirmationDialog: Story = {
  render: () => (
    <div className="flex h-130 w-120 flex-col border border-sidebar-border bg-sidebar p-2 text-sidebar-foreground">
      <ConversationSidebarShell
        searchQuery=""
        projects={SAMPLE_PROJECTS}
        labels={shellLabels}
        deleteDialog={{
          open: true,
          title: 'Delete conversation permanently?',
          description:
            'Deleting "Implement sidebar & timeline parity" permanently clears conversation history for this conversation.',
          cancelLabel: 'Cancel',
          confirmLabel: 'Delete',
          onOpenChange: noop,
          onConfirm: noop,
        }}
        onSearchChange={noop}
        onSelectProjectFilter={noop}
        onAddProject={noop}
        onNewConversation={noop}
      >
        <ConversationSidebarGroup
          id="p1"
          label="batonai-core"
          count={1}
          expanded={true}
          showFolderIcon
          projectIconDataUrl={SAMPLE_FAVICON_BLUE}
          onToggle={noop}
        >
          <ConversationSidebarRow
            id="c1"
            title="Implement sidebar & timeline parity"
            timestamp="2m"
            status="ready"
            active={true}
            inFolder
            labels={rowLabels}
            onSelect={noop}
          />
        </ConversationSidebarGroup>
      </ConversationSidebarShell>
    </div>
  ),
};
