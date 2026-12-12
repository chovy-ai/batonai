import assert from 'node:assert/strict';
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TimePicker } from './time-picker';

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

function trigger() {
  const button = container.querySelector('button');
  assert(button, 'Expected the time picker trigger');
  return button;
}

function choose(label: string, value: string) {
  const group = document.querySelector(`[role="radiogroup"][aria-label="${label}"]`);
  assert(group, `Expected the ${label} options`);
  const option = [...group.querySelectorAll<HTMLButtonElement>('[role="radio"]')].find(
    (button) => button.textContent === value,
  );
  assert(option, `Expected the ${value} option`);
  act(() => option.click());
}

describe('TimePicker', () => {
  it('changes hours and minutes separately and clears the selected time', () => {
    function Example() {
      const [value, setValue] = useState<string | undefined>('09:30');
      return <TimePicker label="选择时间" value={value} onValueChange={setValue} clearable />;
    }

    act(() => root.render(<Example />));
    expect(trigger().textContent).toBe('09:30');
    act(() => trigger().click());
    choose('小时', '23');
    expect(trigger().textContent).toBe('23:30');
    choose('分钟', '59');
    expect(trigger().textContent).toBe('23:59');

    const clear = [...document.querySelectorAll('button')].find(
      (button) => button.textContent === '清除时间',
    );
    assert(clear, 'Expected the clear time button');
    act(() => clear.click());
    expect(trigger().textContent).toBe('选择时间');
    expect(trigger().getAttribute('aria-expanded')).toBe('false');
  });

  it('allows midnight to be selected from an empty field', () => {
    const onValueChange = vi.fn();

    act(() => root.render(<TimePicker label="选择时间" onValueChange={onValueChange} />));
    act(() => trigger().click());
    choose('小时', '00');

    expect(onValueChange).toHaveBeenCalledWith('00:00');
  });

  it('does not open when disabled', () => {
    act(() =>
      root.render(<TimePicker label="选择时间" value="09:30" onValueChange={vi.fn()} disabled />),
    );
    act(() => trigger().click());

    expect(trigger().disabled).toBe(true);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
});
