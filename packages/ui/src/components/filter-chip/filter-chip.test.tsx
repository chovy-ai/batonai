import assert from 'node:assert/strict';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import { FilterChip } from './filter-chip';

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

describe('FilterChip', () => {
  it('renders inactive state without clear button and calls onClick when triggered', () => {
    const onClick = vi.fn();
    const onClear = vi.fn();

    act(() =>
      root.render(
        <TooltipProvider>
          <FilterChip label="状态" showChevron onClick={onClick} onClear={onClear} />
        </TooltipProvider>,
      ),
    );

    const chip = container.querySelector('[data-slot="filter-chip"]');
    expect(chip?.hasAttribute('data-active')).toBe(false);
    expect(container.querySelector('button[aria-label="清除状态筛选"]')).toBeNull();

    const trigger = container.querySelector('button');
    assert(trigger instanceof HTMLButtonElement);
    act(() => trigger.click());
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onClear).not.toHaveBeenCalled();
  });

  it.each(['sm', 'task-label'] as const)(
    'clears independently and returns focus at %s density',
    (size) => {
      const onClick = vi.fn();
      const onClear = vi.fn();

      act(() =>
        root.render(
          <TooltipProvider>
            <FilterChip
              size={size}
              label="状态"
              summary="运行中、失败"
              onClick={onClick}
              onClear={onClear}
            />
          </TooltipProvider>,
        ),
      );

      const chip = container.querySelector('[data-slot="filter-chip"]');
      expect(chip?.hasAttribute('data-active')).toBe(true);
      expect(chip?.textContent).toContain('状态');
      expect(chip?.textContent).toContain('运行中、失败');

      const trigger = container.querySelector('[data-slot="filter-chip"] > button');
      const clearButton = container.querySelector('button[aria-label="清除状态筛选"]');
      assert(trigger instanceof HTMLButtonElement);
      assert(clearButton instanceof HTMLButtonElement);

      act(() => clearButton.focus());
      act(() => clearButton.click());
      expect(onClear).toHaveBeenCalledTimes(1);
      expect(onClick).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(trigger);
    },
  );

  it('hides clear button and disables trigger when disabled', () => {
    act(() =>
      root.render(
        <TooltipProvider>
          <FilterChip label="状态" summary="已完成" onClick={vi.fn()} onClear={vi.fn()} disabled />
        </TooltipProvider>,
      ),
    );

    expect(container.querySelector('button[aria-label="清除状态筛选"]')).toBeNull();
    const trigger = container.querySelector('button');
    assert(trigger instanceof HTMLButtonElement);
    expect(trigger.disabled).toBe(true);
  });
});
