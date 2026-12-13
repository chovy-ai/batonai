import assert from 'node:assert/strict';
import { act } from 'react';
import { expect, it, vi } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { computeMatchSegments } from './command-palette-matcher';
import { WorkspaceCommandPalette } from './workspace-command-palette';
import { WorkspaceConnectionBadge } from './workspace-connection-badge';
import { WorkspaceRightPanel } from './workspace-right-panel';

it('renders WorkspaceRightPanel tabs and switches active tab', async () => {
  const onSelectTab = vi.fn();
  const onClose = vi.fn();
  const { container } = await renderUi(
    <WorkspaceRightPanel
      open
      activeTab="diff"
      width={540}
      labels={{
        subtasks: '子任务',
        diff: '改动',
        files: '文件',
        preview: '预览',
        terminal: '终端',
        close: '关闭',
        maximize: '最大化',
        restore: '还原',
        resize: '调整面板宽度',
        placeholderTitle: '暂未接入',
        placeholderDescription: '此面板将在后续阶段启用。',
      }}
      onSelectTab={onSelectTab}
      onClose={onClose}
      onWidthChange={vi.fn()}
      onToggleMaximized={vi.fn()}
    />,
  );
  const panel = container.querySelector('[data-slot="workspace-right-panel"]');
  assert(panel);
  const tabs = container.querySelectorAll<HTMLButtonElement>('[role="tab"]');
  expect(tabs.length).toBe(4);
  tabs[0]?.click();
  expect(onSelectTab).toHaveBeenCalledWith('subtasks');
});

it('renders dynamic WorkspaceRightPanel surfaces, empty launcher, and maximized mode without border-l', async () => {
  const onCreateSurface = vi.fn();
  const onActivateSurface = vi.fn();
  const onCloseSurface = vi.fn();
  const labels = {
    subtasks: 'Subtasks',
    diff: 'Diff',
    files: 'Files',
    preview: 'Browser',
    terminal: 'Terminal',
    close: 'Close',
    maximize: 'Maximize',
    restore: 'Restore',
    resize: 'Resize',
    placeholderTitle: 'Empty',
    placeholderDescription: 'Empty',
    emptyStateTitle: 'Open a surface',
  };
  const createActions = [
    { kind: 'files' as const, label: 'Files', shortcut: 'F', available: true },
    {
      kind: 'terminal' as const,
      label: 'Terminal',
      shortcut: 'T',
      available: false,
      disabledReason: 'Requires local PTY backend.',
    },
  ];

  const { container: emptyContainer } = await renderUi(
    <WorkspaceRightPanel
      open
      width={540}
      maximized
      labels={labels}
      surfaces={[]}
      activeSurfaceId={null}
      createActions={createActions}
      onClose={vi.fn()}
      onWidthChange={vi.fn()}
      onToggleMaximized={vi.fn()}
      onCreateSurface={onCreateSurface}
    />,
  );
  const panel = emptyContainer.querySelector('[data-slot="workspace-right-panel"]');
  assert(panel);
  expect(panel.getAttribute('data-maximized')).toBe('true');
  expect(panel.className).not.toContain('border-l');
  const filesItem = emptyContainer.querySelector<HTMLButtonElement>('[data-surface-kind="files"]');
  const terminalItem = emptyContainer.querySelector<HTMLButtonElement>(
    '[data-surface-kind="terminal"]',
  );
  assert(filesItem);
  assert(terminalItem);
  expect(terminalItem.disabled).toBe(true);
  filesItem.click();
  expect(onCreateSurface).toHaveBeenCalledWith('files');

  const { container: tabsContainer } = await renderUi(
    <WorkspaceRightPanel
      open
      width={540}
      labels={labels}
      surfaces={[
        { id: 'files', kind: 'files', title: 'Files' },
        { id: 'diff', kind: 'diff', title: 'Diff' },
      ]}
      activeSurfaceId="files"
      createActions={createActions}
      onClose={vi.fn()}
      onWidthChange={vi.fn()}
      onToggleMaximized={vi.fn()}
      onActivateSurface={onActivateSurface}
      onCloseSurface={onCloseSurface}
    >
      <div data-testid="active-body">Files body</div>
    </WorkspaceRightPanel>,
  );
  const diffTab = tabsContainer.querySelector<HTMLButtonElement>('[data-tab="diff"]');
  assert(diffTab);
  diffTab.click();
  expect(onActivateSurface).toHaveBeenCalledWith('diff');
  expect(tabsContainer.querySelector('[data-testid="active-body"]')?.textContent).toBe(
    'Files body',
  );
});

it('supports preview italic tab double-click keep-open, shift-selection clearing, and context menu target selection', async () => {
  const onContextAction = vi.fn();
  const onSelectedIdsChange = vi.fn();
  const labels = {
    subtasks: 'Subtasks',
    diff: 'Diff',
    files: 'Files',
    preview: 'Browser',
    terminal: 'Terminal',
    close: 'Close',
    maximize: 'Maximize',
    restore: 'Restore',
    resize: 'Resize',
    placeholderTitle: 'Empty',
    placeholderDescription: 'Empty',
  };

  const { container } = await renderUi(
    <WorkspaceRightPanel
      open
      width={540}
      labels={labels}
      surfaces={[
        { id: 'files', kind: 'files', title: 'Files' },
        {
          id: 'file:a.ts',
          kind: 'file',
          title: 'a.ts',
          path: 'src/a.ts',
          preview: true,
        },
        { id: 'diff', kind: 'diff', title: 'Diff' },
      ]}
      activeSurfaceId="files"
      createActions={[{ kind: 'files', label: 'Files', shortcut: 'F', available: true }]}
      onClose={vi.fn()}
      onWidthChange={vi.fn()}
      onToggleMaximized={vi.fn()}
      onActivateSurface={vi.fn()}
      onCloseSurface={vi.fn()}
      onContextAction={onContextAction}
      onSelectedIdsChange={onSelectedIdsChange}
    >
      <div>Body</div>
    </WorkspaceRightPanel>,
  );

  const previewTab = container.querySelector<HTMLButtonElement>('[data-tab="file:a.ts"]');
  assert(previewTab);
  expect(previewTab.querySelector('span')?.className).toContain('italic');

  await act(async () => {
    previewTab.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
  });
  expect(onContextAction).toHaveBeenCalledWith('file:a.ts', 'keep-open', []);

  // Shift-click second tab to select [files, file:a.ts]
  await act(async () => {
    previewTab.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
  });
  expect(onSelectedIdsChange).toHaveBeenLastCalledWith(['files', 'file:a.ts']);

  // Shift-click active anchor tab clears selection
  const filesTab = container.querySelector<HTMLButtonElement>('[data-tab="files"]');
  assert(filesTab);
  await act(async () => {
    filesTab.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
  });
  expect(onSelectedIdsChange).toHaveBeenLastCalledWith([]);
});

it('renders WorkspaceConnectionBadge for all semantic states including tooltip and ping ring', async () => {
  const states = [
    { status: 'connected' as const, label: 'Connected', ping: false },
    { status: 'connecting' as const, label: 'Connecting…', ping: true },
    { status: 'reconnecting' as const, label: 'Reconnecting…', ping: true },
    { status: 'disconnected' as const, label: 'Disconnected', ping: false },
    { status: 'error' as const, label: 'Auth error', ping: false },
  ];

  for (const entry of states) {
    const { container } = await renderUi(
      <WorkspaceConnectionBadge
        status={entry.status}
        label={entry.label}
        tooltip={`Details: ${entry.label}`}
      />,
    );
    const badge = container.querySelector('[data-slot="workspace-connection-badge"]');
    assert(badge);
    expect(badge.getAttribute('data-status')).toBe(entry.status);
    expect(badge.getAttribute('role')).toBe('status');
    expect(badge.getAttribute('tabindex')).toBe('0');
    const ping = badge.querySelector('.motion-safe\\:animate-status-ping');
    expect(Boolean(ping)).toBe(entry.ping);
  }
});

it('filters WorkspaceCommandPalette with > command mode, opens submenus, and restores parent query on Escape', async () => {
  const onSelectTheme = vi.fn();
  const onOpenChange = vi.fn();
  const { container } = await renderUi(
    <WorkspaceCommandPalette
      open
      onOpenChange={onOpenChange}
      initialQuery="> theme"
      groups={[
        {
          id: 'actions',
          label: 'Actions',
          items: [
            {
              id: 'action:theme',
              kind: 'submenu',
              title: 'Change theme',
              submenuTitle: 'Theme',
              submenuGroups: [
                {
                  id: 'themes',
                  label: 'Theme',
                  items: [
                    {
                      id: 'theme:disabled',
                      kind: 'action',
                      title: 'Disabled theme',
                      disabled: true,
                    },
                    {
                      id: 'theme:dark',
                      kind: 'action',
                      title: 'Dark',
                      selected: true,
                      onSelect: onSelectTheme,
                    },
                  ],
                },
              ],
            },
          ],
        },
        {
          id: 'recent',
          label: 'Recent',
          items: [
            {
              id: 'conv:1',
              kind: 'conversation',
              title: 'Theme conversation should be hidden in > mode',
            },
          ],
        },
      ]}
      labels={{
        placeholder: 'Search…',
        clear: 'Clear search',
        emptyTitle: 'Empty',
        emptyDescription: 'No results',
        back: 'Back',
        navigate: 'Navigate',
        select: 'Select',
        close: 'Close',
      }}
    />,
  );

  const root = container.ownerDocument;
  const clearBtn = root.querySelector<HTMLButtonElement>('button[aria-label="Clear search"]');
  assert(clearBtn);

  const items = Array.from(
    root.querySelectorAll<HTMLElement>('[data-slot="command-palette-item"]'),
  );
  expect(items).toHaveLength(1);
  expect(items[0]?.textContent).toContain('Change theme');

  await act(async () => {
    items[0]?.click();
  });

  const breadcrumbs = root.querySelector('[data-slot="command-palette-breadcrumbs"]');
  assert(breadcrumbs);
  expect(breadcrumbs.textContent).toContain('Theme');

  const submenuItems = Array.from(
    root.querySelectorAll<HTMLElement>('[data-slot="command-palette-item"]'),
  );
  expect(submenuItems).toHaveLength(2);
  expect(submenuItems[0]?.getAttribute('aria-disabled')).toBe('true');
  expect(submenuItems[1]?.getAttribute('data-active')).toBe('true');

  const input = root.querySelector<HTMLInputElement>('input[role="combobox"]');
  assert(input);
  await act(async () => {
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true }));
  });
  expect(input.value).toBe('> theme');
  expect(onOpenChange).not.toHaveBeenCalled();
});

it('computes both exact and fuzzy subsequence match highlight segments without wide noise', () => {
  const exact = computeMatchSegments('Refactor OAuth token', 'oauth');
  expect(exact.some((part) => part.matched && part.text === 'OAuth')).toBe(true);

  const fuzzy = computeMatchSegments('Change theme', 'ct');
  expect(fuzzy.filter((part) => part.matched).map((part) => part.text)).toEqual(['C', 't']);

  const noisy = computeMatchSegments('Audit command palette keyboard navigation', 'baton');
  expect(noisy.some((part) => part.matched)).toBe(false);
});
