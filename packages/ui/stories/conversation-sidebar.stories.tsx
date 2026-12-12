import {
  ConversationSidebarGroup,
  ConversationSidebarRow,
  ConversationSidebarShell,
} from '@batonai/ui/components';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta: Meta<typeof ConversationSidebarShell> = {
  title: 'Workspace/ConversationSidebar',
  component: ConversationSidebarShell,
};

export default meta;

type Story = StoryObj<typeof ConversationSidebarShell>;

const noop = () => undefined;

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
  addProject: 'Add folder project',
  searchPlaceholder: 'Search conversations',
  clearSearch: 'Clear search',
  filterProjects: 'Filter projects',
  allProjects: 'All projects',
};

export const Default: Story = {
  render: () => (
    <div className="h-[520px] w-64 border border-border bg-sidebar">
      <ConversationSidebarShell
        searchQuery=""
        projects={[{ id: 'p1', title: 'batonai' }]}
        labels={shellLabels}
        onSearchChange={noop}
        onSelectProjectFilter={noop}
        onAddProject={noop}
        onNewConversation={noop}
      >
        <ConversationSidebarGroup
          id="p1"
          label="batonai"
          count={3}
          expanded={true}
          showFolderIcon
          onToggle={noop}
          onAdd={noop}
          addLabel="New conversation in batonai"
        >
          <ConversationSidebarRow
            id="c1"
            title="Implement sidebar & timeline"
            preview="Running tests..."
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
