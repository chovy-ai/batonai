import assert from 'node:assert/strict';
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import { type DateRange, DateRangePicker, type DateRangePreset } from './date-range-picker';

let container: HTMLDivElement;
let root: Root;

const now = new Date(2026, 10, 19);

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function clickDay(isoDate: string) {
  const button = document.querySelector<HTMLButtonElement>(`[data-day="${isoDate}"] button`);
  assert(button, `Expected day button for ${isoDate}`);
  act(() => button.click());
}

describe('DateRangePicker', () => {
  it('selects start and end dates, formats per design.md, and auto-closes on completion', () => {
    const onChange = vi.fn();

    function Example() {
      const [value, setValue] = useState<DateRange | undefined>();
      return (
        <DateRangePicker
          label="选择日期范围"
          value={value}
          onValueChange={(next) => {
            onChange(next);
            setValue(next);
          }}
          defaultMonth={now}
          now={now}
          numberOfMonths={1}
        />
      );
    }

    act(() => root.render(<Example />));
    const trigger = container.querySelector('[data-slot="date-range-picker"]');
    assert(trigger instanceof HTMLButtonElement);
    expect(trigger.textContent).toBe('选择日期范围');

    act(() => trigger.click());
    clickDay('2026-11-18');
    // Still open while waiting for end date, and uncommitted to parent.
    expect(document.querySelector('[data-slot="popover"]')).not.toBeNull();
    expect(onChange).not.toHaveBeenCalled();

    clickDay('2026-11-20');
    expect(document.querySelector('[data-slot="popover"]')).toBeNull();
    expect(trigger.textContent).toBe('11 月 18 日 – 11 月 20 日');
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('applies presets and supports filter variant clearing without opening popover', () => {
    const presets: readonly DateRangePreset[] = [
      {
        label: '最近 7 天',
        range: { from: new Date(2026, 10, 13), to: new Date(2026, 10, 19) },
      },
    ];

    function Example() {
      const [value, setValue] = useState<DateRange | undefined>();
      return (
        <TooltipProvider>
          <DateRangePicker
            variant="filter"
            label="日期"
            value={value}
            onValueChange={setValue}
            presets={presets}
            defaultMonth={now}
            now={now}
          />
        </TooltipProvider>
      );
    }

    act(() => root.render(<Example />));
    const chipTrigger = container.querySelector('[data-slot="filter-chip"] button');
    assert(chipTrigger instanceof HTMLButtonElement);
    act(() => chipTrigger.click());

    const presetButton = [...document.querySelectorAll('button')].find(
      (button) => button.textContent === '最近 7 天',
    );
    assert(presetButton);
    act(() => presetButton.click());

    expect(document.querySelector('[data-slot="popover"]')).toBeNull();
    expect(container.textContent).toContain('11 月 13 日 – 11 月 19 日');

    const clearButton = container.querySelector('button[aria-label="清除日期筛选"]');
    assert(clearButton instanceof HTMLButtonElement);
    act(() => clearButton.click());

    expect(container.querySelector('[data-slot="filter-chip"]')?.hasAttribute('data-active')).toBe(
      false,
    );
    expect(document.querySelector('[data-slot="popover"]')).toBeNull();
  });
});
