import assert from 'node:assert/strict';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConversationNotice } from './conversation-notice';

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

describe('ConversationNotice', () => {
  it('renders the notice text and runs its action', () => {
    const onAction = vi.fn();
    act(() =>
      root.render(
        <ConversationNotice
          text="子任务「补齐搜索的单测」已完成"
          actionLabel="查看"
          onAction={onAction}
        />,
      ),
    );

    const note = container.querySelector('[role="note"]');
    expect(note?.textContent).toBe('子任务「补齐搜索的单测」已完成查看');
    const action = container.querySelector('button');
    assert(action, 'Expected the notice action');
    act(() => action.click());
    expect(onAction).toHaveBeenCalledOnce();
  });

  it('omits the action when no handler is given', () => {
    act(() =>
      root.render(<ConversationNotice text="子任务「补齐搜索的单测」失败" actionLabel="查看" />),
    );

    expect(container.querySelector('button')).toBeNull();
  });
});
