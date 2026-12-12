import assert from 'node:assert/strict';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Button } from '../button/button';
import { SelectionBar } from './selection-bar';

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

describe('SelectionBar', () => {
  it('renders nothing when count is zero', () => {
    act(() => root.render(<SelectionBar count={0} onClear={vi.fn()} />));
    expect(container.querySelector('[data-slot="selection-bar"]')).toBeNull();
  });

  it('announces selected count and clears via button or global Escape outside the bar', () => {
    const onClear = vi.fn();

    act(() =>
      root.render(
        <div className="relative">
          <SelectionBar
            position="overlay"
            count={3}
            summary="已选 3 个任务"
            onClear={onClear}
            actions={<Button size="sm">批量完成</Button>}
          />
        </div>,
      ),
    );

    const bar = container.querySelector('[data-slot="selection-bar"]');
    assert(bar, 'Expected selection bar');
    expect(bar.getAttribute('data-position')).toBe('overlay');
    expect(bar.className).toContain('absolute');

    const status = container.querySelector('[role="status"]');
    assert(status, 'Expected status element');
    expect(status.textContent).toBe('已选 3 个任务');

    const clearButton = [...container.querySelectorAll('button')].find(
      (button) => button.textContent === '取消选择',
    );
    assert(clearButton, 'Expected clear selection button');
    act(() => clearButton.click());
    expect(onClear).toHaveBeenCalledTimes(1);

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(onClear).toHaveBeenCalledTimes(2);
  });

  it.each(['dialog', 'kanban-preview-panel'])('ignores Escape inside input or below %s', (slot) => {
    const onClear = vi.fn();

    act(() =>
      root.render(
        <div>
          <input aria-label="筛选" />
          <SelectionBar count={2} onClear={onClear} />
        </div>,
      ),
    );

    const input = container.querySelector('input');
    assert(input, 'Expected input');
    act(() => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(onClear).not.toHaveBeenCalled();

    const dialog = document.createElement('div');
    dialog.setAttribute('data-slot', slot);
    document.body.append(dialog);
    try {
      act(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      });
      expect(onClear).not.toHaveBeenCalled();
    } finally {
      dialog.remove();
    }
  });
});
