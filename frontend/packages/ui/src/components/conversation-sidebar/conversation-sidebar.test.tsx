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

  it('renders flat search results with <mark> highlighting, monograms, and Escape/Enter handling', async () => {
    const onSelectSearchResult = vi.fn();
    const onSearchChange = vi.fn();
    const { container } = await renderUi(
      <ConversationSidebarShell
        searchQuery="palette"
        recentSearchQueries={['sidebar', 'diff viewer']}
        projects={[{ id: 'p1', title: 'BatonAI Core' }]}
        searchResults={[
          {
            id: 'c1',
            title: 'Command palette refactor',
            projectTitle: 'BatonAI Core',
            matchLabel: 'Preview:',
            matchSnippet: 'Supports > command mode',
            timestamp: '3m',
          },
        ]}
        labels={SHELL_LABELS}
        onSearchChange={onSearchChange}
        onClearSearchHistory={vi.fn()}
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

    const monogram = container.querySelector('[data-slot="project-monogram"]');
    assert(monogram);
    expect(monogram.textContent).toBe('BA');

    const historyTrigger = container.querySelector('button[aria-label="Recent searches"]');
    assert(historyTrigger);

    const input = container.querySelector<HTMLInputElement>('input[role="combobox"]');
    assert(input);
    expect(input.getAttribute('aria-expanded')).toBe('true');

    // IME composition should not trigger Enter or Escape
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Process', bubbles: true, isComposing: true }),
    );
    expect(onSelectSearchResult).not.toHaveBeenCalled();

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(onSelectSearchResult).toHaveBeenCalledWith('c1');

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(onSearchChange).toHaveBeenCalledWith('');
  });

  it('hides project scope trigger when there are no projects and renders monograms for selected projects', async () => {
    const { container: emptyContainer } = await renderUi(
      <ConversationSidebarShell
        searchQuery=""
        projects={[]}
        labels={SHELL_LABELS}
        onSearchChange={vi.fn()}
        onSelectProjectFilter={vi.fn()}
        onAddProject={vi.fn()}
        onNewConversation={vi.fn()}
      >
        <div />
      </ConversationSidebarShell>,
    );
    expect(emptyContainer.querySelector('button[aria-label^="Projects"]')).toBeNull();

    const { container: multiContainer } = await renderUi(
      <ConversationSidebarShell
        searchQuery=""
        projects={[
          { id: 'p1', title: 'BatonAI Core', pinned: true },
          { id: 'p2', title: 'Design System' },
        ]}
        selectedProjectIds={['p1', 'p2']}
        labels={SHELL_LABELS}
        onSearchChange={vi.fn()}
        onSelectProjectFilter={vi.fn()}
        onAddProject={vi.fn()}
        onNewConversation={vi.fn()}
      >
        <div />
      </ConversationSidebarShell>,
    );
    const trigger = multiContainer.querySelector(
      'button[aria-label="Projects: BatonAI Core, Design System"]',
    );
    assert(trigger);
    const monograms = trigger.querySelectorAll('[data-slot="project-monogram"]');
    expect(monograms.length).toBe(2);
    expect(monograms[0]?.textContent).toBe('BA');
    expect(monograms[1]?.textContent).toBe('DS');
  });

  it('renders project filter dropdown with Add project, All projects, pinned projects, and pin toggle', async () => {
    const onTogglePin = vi.fn();
    const onAddProject = vi.fn();
    await renderUi(
      <ConversationSidebarShell
        searchQuery=""
        defaultProjectFilterOpen
        projects={[
          { id: 'p1', title: 'BatonAI Core', pinned: true },
          { id: 'p2', title: 'Daemon Engine', pinned: false },
        ]}
        selectedProjectIds={['p1']}
        labels={SHELL_LABELS}
        onSearchChange={vi.fn()}
        onSelectProjectFilter={vi.fn()}
        onTogglePinProject={onTogglePin}
        onAddProject={onAddProject}
        onNewConversation={vi.fn()}
      >
        <div />
      </ConversationSidebarShell>,
    );

    const popup = document.querySelector('[data-slot="combobox-popup"]');
    assert(popup);
    expect(popup.textContent).toContain('Add project');
    expect(popup.textContent).toContain('All projects');
    expect(popup.textContent).toContain('BatonAI Core');
    expect(popup.textContent).toContain('Daemon Engine');

    const unpinBtn = popup.querySelector<HTMLElement>(
      '[data-slot="project-pin-toggle"][data-pinned="true"]',
    );
    assert(unpinBtn);
    unpinBtn.click();
    expect(onTogglePin).toHaveBeenCalledWith('p1');
  });

  it('renders project monograms on folder headers & drafts, status badges, and guards IME/double-commit rename', async () => {
    const onStartRename = vi.fn();
    const onCommitRename = vi.fn();
    const onCancelRename = vi.fn();
    const richLabels = {
      ...ROW_LABELS,
      copyGroup: 'Copy',
      copyPath: 'Path',
      copyId: 'Conversation ID',
      statusRunning: 'Working',
      statusWaiting: 'Approval',
      statusInput: 'Input',
      statusError: 'Failed',
      statusUnread: 'Done',
    };

    const { container } = await renderUi(
      <ConversationSidebarShell
        searchQuery=""
        projects={[{ id: 'p1', title: 'Design System' }]}
        drafts={[
          { draftId: 'd1', projectTitle: 'Design System', preview: 'Draft prompt', active: false },
        ]}
        labels={SHELL_LABELS}
        onSearchChange={vi.fn()}
        onSelectProjectFilter={vi.fn()}
        onAddProject={vi.fn()}
        onNewConversation={vi.fn()}
        onSelectDraft={vi.fn()}
        onDiscardDraft={vi.fn()}
      >
        <ConversationSidebarGroup
          id="p1"
          label="Design System"
          count={2}
          expanded={true}
          showFolderIcon
          onToggle={vi.fn()}
        >
          <ConversationSidebarRow
            id="c-err"
            title="Broken build"
            status="error"
            active={false}
            inFolder
            labels={richLabels}
            onSelect={vi.fn()}
            onStartRename={onStartRename}
          />
          <ConversationSidebarRow
            id="c-edit"
            title="Renaming row"
            status="ready"
            active={true}
            inFolder
            editing={true}
            editingValue="Updated title"
            labels={richLabels}
            onSelect={vi.fn()}
            onChangeRename={vi.fn()}
            onCommitRename={onCommitRename}
            onCancelRename={onCancelRename}
          />
        </ConversationSidebarGroup>
      </ConversationSidebarShell>,
    );

    // Both draft and folder header render DS monogram
    const monograms = Array.from(container.querySelectorAll('[data-slot="project-monogram"]'));
    expect(monograms.length).toBeGreaterThanOrEqual(2);
    expect(monograms[0]?.textContent).toBe('DS');

    // Error status badge renders 'Failed'
    expect(container.textContent).toContain('Failed');

    // F2 triggers inline rename on focused row button
    const errBtn = Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes('Broken build'),
    );
    assert(errBtn);
    errBtn.dispatchEvent(new KeyboardEvent('keydown', { key: 'F2', bubbles: true }));
    expect(onStartRename).toHaveBeenCalledWith('c-err');

    // IME Enter must not commit; real Enter commits once and subsequent blur does not double-commit
    const renameInput = container.querySelector<HTMLInputElement>('input[aria-label="Rename"]');
    assert(renameInput);
    renameInput.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, isComposing: true }),
    );
    expect(onCommitRename).not.toHaveBeenCalled();

    renameInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    renameInput.dispatchEvent(new FocusEvent('blur', { bubbles: true }));
    expect(onCommitRename).toHaveBeenCalledTimes(1);
    expect(onCommitRename).toHaveBeenCalledWith('c-edit');
  });

  it('renders open row action menu with Copy submenu and disables Archive while running', async () => {
    const richLabels = {
      ...ROW_LABELS,
      copyGroup: 'Copy',
      copyPath: 'Path',
      copyId: 'Conversation ID',
    };

    await renderUi(
      <ConversationSidebarRow
        id="c-run"
        title="Running task"
        status="running"
        runningDuration="42s"
        active={true}
        defaultMenuOpen
        labels={richLabels}
        onSelect={vi.fn()}
        onTogglePin={vi.fn()}
        onToggleArchive={vi.fn()}
        onStartRename={vi.fn()}
        onCopyPath={vi.fn()}
        onCopyId={vi.fn()}
        onRemove={vi.fn()}
      />,
    );

    const popup = document.querySelector('[data-slot="menu-popup"]');
    assert(popup);
    expect(popup.textContent).toContain('Pin');
    expect(popup.textContent).toContain('Copy');
    expect(popup.textContent).toContain('Delete');

    const archiveItem = Array.from(popup.querySelectorAll('[data-slot="menu-item"]')).find((el) =>
      el.textContent?.includes('Archive'),
    );
    assert(archiveItem);
    expect(archiveItem.hasAttribute('data-disabled')).toBe(true);
  });

  it('renders 3-line session card with project header, title, environment, and running status+duration', async () => {
    const onSelect = vi.fn();
    const { container } = await renderUi(
      <div>
        <ConversationSidebarRow
          id="c-done"
          title="Baton AI Worktree From Remote"
          projectTitle="code"
          environmentLabel="Vision004's Mac Mini"
          provider="claude"
          status="unread"
          active={true}
          labels={{ ...ROW_LABELS, statusUnread: 'Done' }}
          onSelect={onSelect}
        />
        <ConversationSidebarRow
          id="c-work"
          title="Active worker session"
          projectTitle="baton-ai-workspace"
          environmentLabel="chovy的Mac mini"
          provider="antigravity"
          status="running"
          runningDuration="12s"
          active={false}
          labels={{ ...ROW_LABELS, statusRunning: 'Working' }}
          onSelect={onSelect}
        />
      </div>,
    );

    const cards = container.querySelectorAll(
      '[data-slot="conversation-sidebar-row"][data-variant="card"]',
    );
    expect(cards).toHaveLength(2);
    expect(cards[0]?.textContent).toContain('code');
    expect(cards[0]?.textContent).toContain('Done');
    expect(cards[0]?.textContent).toContain('Baton AI Worktree From Remote');
    expect(cards[0]?.textContent).toContain("Vision004's Mac Mini");
    expect(
      cards[0]?.querySelector('[data-slot="host-machine-icon"]')?.getAttribute('data-kind'),
    ).toBe('mac-mini');
    expect(cards[1]?.textContent).toContain('Working');
    expect(cards[1]?.querySelector('[data-slot="running-duration"]')?.textContent).toBe('12s');
    expect(cards[1]?.textContent).toContain('chovy的Mac mini');
    // Status slot must not hide when the card button holds mouse focus (no group-focus-within/sidebar-row)
    const statusSlot = cards[0]?.querySelector('.group\\/sidebar-status-slot');
    expect(statusSlot).not.toBeNull();
    expect(statusSlot?.innerHTML).not.toContain('group-focus-within/sidebar-row');

    cards[0]?.querySelector<HTMLButtonElement>('button')?.click();
    expect(onSelect).toHaveBeenCalledWith('c-done');
  });

  it('renders archived conversations in compact single-line slim variant without preview', async () => {
    const { container } = await renderUi(
      <ConversationSidebarRow
        id="c-arch"
        title="Settled thread"
        preview="Should not show in slim row"
        projectTitle="code"
        timestamp="3d"
        archived={true}
        status="ready"
        active={false}
        labels={ROW_LABELS}
        onSelect={vi.fn()}
      />,
    );

    const row = container.querySelector('[data-slot="conversation-sidebar-row"]');
    expect(row?.getAttribute('data-variant')).toBe('slim');
    expect(row?.textContent).toContain('Settled thread');
    expect(row?.textContent).not.toContain('Should not show in slim row');
  });
});
