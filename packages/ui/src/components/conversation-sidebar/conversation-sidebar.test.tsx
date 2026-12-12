import assert from 'node:assert/strict';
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
  draftEmptyLabel: 'New draft',
  draftDiscardLabel: 'Discard draft',
  searchEmptyLabel: 'No matches',
  searchUntitledLabel: 'Untitled',
  searchArchivedLabel: 'Archived',
};

describe('ConversationSidebar components', () => {
  it('selects a conversation row, toggles groups, and renders folder status dot', async () => {
    const onSelect = vi.fn();
    const onToggle = vi.fn();
    const onNewConversation = vi.fn();
    const onDiscardDraft = vi.fn();

    const { container } = await renderUi(
      <ConversationSidebarShell
        searchQuery=""
        projects={[{ id: 'p1', title: 'BatonAI' }]}
        drafts={[{ draftId: 'd1', projectTitle: 'BatonAI', preview: 'Draft body', active: false }]}
        labels={SHELL_LABELS}
        onSearchChange={vi.fn()}
        onSelectProjectFilter={vi.fn()}
        onAddProject={vi.fn()}
        onNewConversation={onNewConversation}
        onSelectDraft={vi.fn()}
        onDiscardDraft={onDiscardDraft}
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
            runningDuration="1m 24s"
            status="running"
            active={true}
            labels={ROW_LABELS}
            onSelect={onSelect}
          />
        </ConversationSidebarGroup>
        <ConversationSidebarGroup
          id="p2"
          label="Collapsed Project"
          count={3}
          expanded={false}
          showFolderIcon
          folderStatusDot="waiting"
          onToggle={onToggle}
        >
          <div />
        </ConversationSidebarGroup>
      </ConversationSidebarShell>,
    );

    expect(container.querySelector('[data-slot="running-duration"]')?.textContent).toBe('1m 24s');
    const dot = container.querySelector('[data-slot="folder-status-dot"]');
    assert(dot);
    expect(dot.getAttribute('data-status')).toBe('waiting');

    const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>('button'));
    buttons.find((btn) => btn.textContent?.includes('Refactor UI shell'))?.click();
    expect(onSelect).toHaveBeenCalledWith('c1');

    buttons
      .find((btn) => btn.textContent?.includes('BatonAI') && btn.getAttribute('aria-expanded'))
      ?.click();
    expect(onToggle).toHaveBeenCalledWith('p1');

    container.querySelector<HTMLButtonElement>('button[aria-label="New conversation"]')?.click();
    expect(onNewConversation).toHaveBeenCalledTimes(1);

    container.querySelector<HTMLButtonElement>('button[aria-label="Discard draft"]')?.click();
    expect(onDiscardDraft).toHaveBeenCalledWith('d1');
  });

  it('renders flat search results with <mark> highlighting and commits on Enter', async () => {
    const onSelectSearchResult = vi.fn();
    const { container } = await renderUi(
      <ConversationSidebarShell
        searchQuery="palette"
        projects={[{ id: 'p1', title: 'BatonAI' }]}
        searchResults={[
          {
            id: 'c1',
            title: 'Command palette refactor',
            matchLabel: 'Preview:',
            matchSnippet: 'Supports > command mode',
            timestamp: '3m',
          },
        ]}
        labels={SHELL_LABELS}
        onSearchChange={vi.fn()}
        onSelectSearchResult={onSelectSearchResult}
        onSelectProjectFilter={vi.fn()}
        onAddProject={vi.fn()}
        onNewConversation={vi.fn()}
      >
        <div />
      </ConversationSidebarShell>,
    );

    const mark = container.querySelector('mark');
    assert(mark);
    expect(mark.textContent?.toLowerCase()).toBe('palette');

    const input = container.querySelector<HTMLInputElement>('input[role="combobox"]');
    assert(input);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(onSelectSearchResult).toHaveBeenCalledWith('c1');
  });
});
