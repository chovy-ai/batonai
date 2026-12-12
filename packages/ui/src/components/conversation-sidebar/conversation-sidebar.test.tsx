import { describe, expect, it, vi } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { ConversationSidebarGroup } from './conversation-sidebar-group';
import { ConversationSidebarRow } from './conversation-sidebar-row';
import { ConversationSidebarShell } from './conversation-sidebar-shell';

const ROW_LABELS = {
  actions: 'Actions',
  pin: 'Pin',
  unpin: 'Unpin',
  rename: 'Rename',
  archive: 'Archive',
  restore: 'Restore',
  remove: 'Delete',
  untitled: 'Untitled conversation',
};

const SHELL_LABELS = {
  newConversation: 'New conversation',
  addProject: 'Add folder project',
  searchPlaceholder: 'Search conversations',
  clearSearch: 'Clear search',
  filterProjects: 'Filter projects',
  allProjects: 'All projects',
};

describe('ConversationSidebar components', () => {
  it('selects a conversation row and toggles groups', async () => {
    const onSelect = vi.fn();
    const onToggle = vi.fn();
    const onNewConversation = vi.fn();

    const { container } = await renderUi(
      <ConversationSidebarShell
        searchQuery=""
        projects={[{ id: 'p1', title: 'BatonAI' }]}
        labels={SHELL_LABELS}
        onSearchChange={vi.fn()}
        onSelectProjectFilter={vi.fn()}
        onAddProject={vi.fn()}
        onNewConversation={onNewConversation}
      >
        <ConversationSidebarGroup
          id="p1"
          label="BatonAI"
          count={1}
          expanded={true}
          showFolderIcon
          onToggle={onToggle}
        >
          <ConversationSidebarRow
            id="c1"
            title="Refactor UI shell"
            preview="Migrating layout"
            status="running"
            active={true}
            labels={ROW_LABELS}
            onSelect={onSelect}
          />
        </ConversationSidebarGroup>
      </ConversationSidebarShell>,
    );

    const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>('button'));
    buttons.find((btn) => btn.textContent?.includes('Refactor UI shell'))?.click();
    expect(onSelect).toHaveBeenCalledWith('c1');

    buttons.find((btn) => btn.textContent?.includes('BatonAI'))?.click();
    expect(onToggle).toHaveBeenCalledWith('p1');

    container.querySelector<HTMLButtonElement>('button[aria-label="New conversation"]')?.click();
    expect(onNewConversation).toHaveBeenCalledTimes(1);
  });
});
