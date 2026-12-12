import assert from 'node:assert/strict';
import { expect, it, vi } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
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
  expect(tabs.length).toBe(5);
  tabs[0]?.click();
  expect(onSelectTab).toHaveBeenCalledWith('subtasks');
});

it('renders WorkspaceConnectionBadge with semantic status attribute', async () => {
  const { container } = await renderUi(
    <WorkspaceConnectionBadge status="connected" label="本地服务已连接" />,
  );
  const badge = container.querySelector('[data-slot="workspace-connection-badge"]');
  assert(badge);
  expect(badge.getAttribute('data-status')).toBe('connected');
});
