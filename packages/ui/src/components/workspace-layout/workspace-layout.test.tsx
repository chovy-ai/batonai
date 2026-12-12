import assert from 'node:assert/strict';
import { expect, it, vi } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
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

it('renders WorkspaceConnectionBadge with semantic status attribute', async () => {
  const { container } = await renderUi(
    <WorkspaceConnectionBadge status="connected" label="本地服务已连接" />,
  );
  const badge = container.querySelector('[data-slot="workspace-connection-badge"]');
  assert(badge);
  expect(badge.getAttribute('data-status')).toBe('connected');
});

it('filters WorkspaceCommandPalette with > command mode and opens submenus', async () => {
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
                      id: 'theme:dark',
                      kind: 'action',
                      title: 'Dark',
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
  const items = Array.from(
    root.querySelectorAll<HTMLButtonElement>('[data-slot="command-palette-item"]'),
  );
  expect(items).toHaveLength(1);
  expect(items[0]?.textContent).toContain('Change theme');
  items[0]?.click();
});
