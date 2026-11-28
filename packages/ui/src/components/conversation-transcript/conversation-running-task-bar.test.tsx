import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConversationRunningTaskBar } from './conversation-running-task-bar';

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('ConversationRunningTaskBar', () => {
  it('renders status, title, expandable details, and stop action', () => {
    const onStop = vi.fn();
    act(() =>
      root.render(
        <ConversationRunningTaskBar
          statusLabel="运行中"
          title="pnpm dev"
          details="dev server listening on http://127.0.0.1:5173"
          detailsLabel="详情"
          hideDetailsLabel="收起"
          stopLabel="停止"
          onStop={onStop}
        />,
      ),
    );

    expect(container.textContent).toContain('运行中');
    expect(container.textContent).toContain('pnpm dev');
    expect(container.querySelector('[data-slot="conversation-running-task-details"]')).toBeNull();

    const detailsButton = [...container.querySelectorAll('button')].find(
      (btn) => btn.textContent === '详情',
    );
    expect(detailsButton).toBeDefined();
    act(() => detailsButton?.click());

    const details = container.querySelector('[data-slot="conversation-running-task-details"]');
    expect(details?.textContent).toContain('127.0.0.1:5173');

    const stopButton = [...container.querySelectorAll('button')].find(
      (btn) => btn.textContent === '停止',
    );
    expect(stopButton).toBeDefined();
    act(() => stopButton?.click());
    expect(onStop).toHaveBeenCalledOnce();
  });
});
