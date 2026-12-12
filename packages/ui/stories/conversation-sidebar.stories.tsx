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
  rename: 'Rename',
  archive: 'Archive',
  restore: 'Restore',
  remove: 'Delete',
  untitled: 'Untitled conversation',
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
          id="p1"
          label="batonai-core"
          count={3}
          expanded={true}
          showFolderIcon
          projectIconDataUrl={SAMPLE_FAVICON_BLUE}
          onToggle={noop}
          onAdd={noop}
          addLabel="New conversation in batonai-core"
        >
          <ConversationSidebarRow
            id="c1"
            title="Implement sidebar & timeline"
            preview="Running tests…"
            status="running"
            active={true}
            pinned={true}
            labels={rowLabels}
            onSelect={noop}
          />
          <ConversationSidebarRow
            id="c2"
            title="Approve tool command"
            preview="Waiting for approval"
            status="waiting"
            active={false}
            labels={rowLabels}
            onSelect={noop}
          />
          <ConversationSidebarRow
            id="c3"
            title="Review migration plan"
            preview="Completed 2m ago"
            status="unread"
            active={false}
            labels={rowLabels}
            onSelect={noop}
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
