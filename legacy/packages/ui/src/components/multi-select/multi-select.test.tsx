import assert from 'node:assert/strict';
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CommandOption } from '../command/command';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import { MultiSelect } from './multi-select';

let container: HTMLDivElement;
let root: Root;

const statusOptions: readonly CommandOption[] = [
  { value: 'running', label: '运行中' },
  { value: 'waiting', label: '等待你处理' },
  { value: 'completed', label: '已完成' },
  { value: 'failed', label: '失败' },
];

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function selectOption(label: string) {
  const item = [...document.querySelectorAll<HTMLElement>('[cmdk-item]')].find((el) =>
    el.textContent?.includes(label),
  );
  assert(item, `Expected option ${label}`);
  act(() => item.click());
}

describe('MultiSelect', () => {
  it('toggles multiple selections while keeping the popover open and restores focus on clear', () => {
    function Example() {
      const [value, setValue] = useState<string[]>([]);
      return (
        <TooltipProvider>
          <MultiSelect
            label="状态"
            options={statusOptions}
            value={value}
            onValueChange={setValue}
            placeholder="选择状态"
          />
        </TooltipProvider>
      );
    }

    act(() => root.render(<Example />));
    const trigger = container.querySelector('[data-slot="multi-select"]');
    assert(trigger instanceof HTMLButtonElement);
    expect(trigger.textContent).toBe('选择状态');

    act(() => trigger.click());
    selectOption('运行中');
    selectOption('失败');

    // Keeps popover open for multi-selection.
    expect(document.querySelector('[data-slot="command"]')).not.toBeNull();
    expect(trigger.textContent).toBe('运行中、失败');

    selectOption('已完成');
    expect(trigger.textContent).toBe('运行中 等 3 项');

    const clearButton = [...document.querySelectorAll('button')].find(
      (button) => button.textContent === '清除选择',
    );
    assert(clearButton);
    act(() => clearButton.click());
    expect(trigger.textContent).toBe('选择状态');
    expect(document.activeElement).toBe(document.querySelector('[cmdk-input]'));
  });

  it('supports filter variant with FilterChip and clears without opening the popover', () => {
    function Example() {
      const [value, setValue] = useState<string[]>(['running']);
      return (
        <TooltipProvider>
          <MultiSelect
            variant="filter"
            label="状态"
            options={statusOptions}
            value={value}
            onValueChange={setValue}
          />
        </TooltipProvider>
      );
    }

    act(() => root.render(<Example />));
    const chip = container.querySelector('[data-slot="filter-chip"]');
    expect(chip?.hasAttribute('data-active')).toBe(true);
    expect(chip?.textContent).toContain('运行中');

    const clearButton = container.querySelector('button[aria-label="清除状态筛选"]');
    assert(clearButton instanceof HTMLButtonElement);
    act(() => clearButton.click());

    expect(chip?.hasAttribute('data-active')).toBe(false);
    expect(document.querySelector('[data-slot="command"]')).toBeNull();

    const trigger = container.querySelector('[data-slot="filter-chip"] button');
    assert(trigger instanceof HTMLButtonElement);
    act(() => trigger.click());
    expect(document.querySelector('[data-slot="command"]')).not.toBeNull();
  });

  it('does not open when disabled', () => {
    act(() =>
      root.render(
        <TooltipProvider>
          <MultiSelect
            label="状态"
            options={statusOptions}
            value={['running']}
            onValueChange={vi.fn()}
            disabled
          />
        </TooltipProvider>,
      ),
    );
    const trigger = container.querySelector('[data-slot="multi-select"]');
    assert(trigger instanceof HTMLButtonElement);
    act(() => trigger.click());
    expect(trigger.disabled).toBe(true);
    expect(document.querySelector('[data-slot="command"]')).toBeNull();
  });
});
