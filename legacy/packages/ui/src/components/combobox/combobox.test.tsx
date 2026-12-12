import assert from 'node:assert/strict';
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CommandOption } from '../command/command';
import { DatePicker } from '../date-picker/date-picker';
import { Input } from '../input/input';
import { Select } from '../select/select';
import { TimePicker } from '../time-picker/time-picker';
import { Combobox } from './combobox';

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

const options: readonly CommandOption[] = [
  { value: 'lin', label: '林晓' },
  { value: 'chen', label: '陈扬' },
];

function trigger() {
  const button = container.querySelector('button');
  assert(button, 'Expected trigger button');
  return button;
}

describe('Field control sizes', () => {
  it('applies sm, default, and lg height tokens across Input, Select, Combobox, DatePicker, and TimePicker', () => {
    const cases = [
      ['sm', 'h-(--baton-control-height-sm)'],
      ['default', 'h-(--baton-control-height-md)'],
      ['lg', 'h-(--baton-control-height-lg)'],
    ] as const;

    for (const [size, expectedClass] of cases) {
      act(() =>
        root.render(
          <div>
            <Input aria-label="名称" size={size} />
            <Select aria-label="分类" size={size} options={options} />
            <Combobox label="负责人" size={size} options={options} onValueChange={vi.fn()} />
            <DatePicker label="日期" size={size} onValueChange={vi.fn()} />
            <TimePicker label="时间" size={size} onValueChange={vi.fn()} />
          </div>,
        ),
      );
      const controls = [
        ...container.querySelectorAll<HTMLElement>(
          '[data-slot="input"], [data-slot="select"], [data-slot="combobox"], [data-slot="date-picker"], [data-slot="time-picker"]',
        ),
      ];
      expect(controls).toHaveLength(5);
      for (const control of controls) {
        expect(control.className).toContain(expectedClass);
      }
    }
  });
});

describe('Combobox async search and loading', () => {
  it('shows loading indicator inside an explicit flex row without empty text when loading with no options', () => {
    act(() =>
      root.render(
        <Combobox
          label="搜索成员"
          options={[]}
          open
          loading
          loadingText="搜索成员中…"
          emptyText="没有匹配结果"
          onValueChange={vi.fn()}
          onSearchChange={vi.fn()}
        />,
      ),
    );

    const list = document.querySelector('[cmdk-list]');
    expect(list?.getAttribute('aria-busy')).toBe('true');
    const loadingRow = document.querySelector('[cmdk-loading] span.inline-flex');
    assert(loadingRow, 'Expected inner flex wrapper inside cmdk loading state');
    expect(loadingRow.textContent).toContain('搜索成员中…');
    expect(document.body.textContent).not.toContain('没有匹配结果');
  });

  it('keeps existing options visible while loading and disables local filtering for async search', () => {
    const onSearchChange = vi.fn();

    act(() =>
      root.render(
        <Combobox
          label="搜索成员"
          options={options}
          open
          loading
          loadingText="刷新结果中…"
          searchValue="remote-id-99"
          onSearchChange={onSearchChange}
          onValueChange={vi.fn()}
        />,
      ),
    );

    const items = [...document.querySelectorAll('[cmdk-item]')];
    expect(items).toHaveLength(2);
    expect(document.querySelector('[role="status"]')?.textContent).toBe('刷新结果中…');

    const input = document.querySelector<HTMLInputElement>('[cmdk-input]');
    assert(input, 'Expected command search input');
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(input, 'lin');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(onSearchChange).toHaveBeenCalledWith('lin');
  });

  it('supports controlled open state and notifies onOpenChange when opening and selecting', () => {
    const onOpenChange = vi.fn();

    function ControlledHost() {
      const [open, setOpen] = useState(false);
      const [value, setValue] = useState<string | undefined>();
      return (
        <Combobox
          label="选择负责人"
          options={options}
          value={value}
          onValueChange={setValue}
          open={open}
          onOpenChange={(next) => {
            onOpenChange(next);
            setOpen(next);
          }}
        />
      );
    }

    act(() => root.render(<ControlledHost />));
    expect(document.querySelector('[cmdk-list]')).toBeNull();

    act(() => trigger().click());
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
    const firstItem = document.querySelector<HTMLElement>('[cmdk-item]');
    assert(firstItem, 'Expected option item');
    act(() => firstItem.click());
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    expect(trigger().textContent).toBe('林晓');
  });

  it('preserves selected label when options change and shows placeholder when value is cleared to empty string', () => {
    function AsyncHost() {
      const [value, setValue] = useState<string | undefined>('remote-1');
      const [list, setList] = useState<readonly CommandOption[]>([]);
      return (
        <div>
          <Combobox
            label="搜索成员"
            placeholder="请选择成员"
            options={list}
            value={value}
            selectedLabel="周宁"
            onValueChange={setValue}
            onSearchChange={vi.fn()}
          />
          <button
            type="button"
            data-action="load-and-pick"
            onClick={() => setList([{ value: 'he', label: '何川' }])}
          >
            load
          </button>
          <button type="button" data-action="clear-options" onClick={() => setList([])}>
            clear-options
          </button>
          <button type="button" data-action="clear-value" onClick={() => setValue('')}>
            clear-value
          </button>
        </div>
      );
    }

    act(() => root.render(<AsyncHost />));
    expect(trigger().textContent).toBe('周宁');

    const loadButton = container.querySelector<HTMLButtonElement>('[data-action="load-and-pick"]');
    assert(loadButton);
    act(() => loadButton.click());
    act(() => trigger().click());

    const item = document.querySelector<HTMLElement>('[cmdk-item]');
    assert(item, 'Expected remote option');
    act(() => item.click());
    expect(trigger().textContent).toBe('何川');

    const clearOptionsButton = container.querySelector<HTMLButtonElement>(
      '[data-action="clear-options"]',
    );
    assert(clearOptionsButton);
    act(() => clearOptionsButton.click());
    expect(trigger().textContent).toBe('何川');

    const clearValueButton = container.querySelector<HTMLButtonElement>(
      '[data-action="clear-value"]',
    );
    assert(clearValueButton);
    act(() => clearValueButton.click());
    expect(trigger().textContent).toBe('请选择成员');
  });
});
