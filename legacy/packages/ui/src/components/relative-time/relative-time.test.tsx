import assert from 'node:assert/strict';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import { RelativeTime } from './relative-time';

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
  vi.useRealTimers();
});

describe('RelativeTime', () => {
  it('renders semantic time element with relative label and em-dash for empty values', () => {
    const now = new Date(2026, 10, 19, 15, 0, 0);
    const target = new Date(2026, 10, 19, 14, 55, 0);

    act(() =>
      root.render(
        <TooltipProvider>
          <RelativeTime value={target} now={now} />
        </TooltipProvider>,
      ),
    );

    const time = container.querySelector('time[data-slot="relative-time"]');
    assert(time instanceof HTMLTimeElement);
    expect(time.textContent).toBe('5 分钟前');
    expect(time.getAttribute('datetime')).toBe(target.toISOString());

    act(() =>
      root.render(
        <TooltipProvider>
          <RelativeTime value={null} now={now} />
        </TooltipProvider>,
      ),
    );
    expect(container.querySelector('time')).toBeNull();
    expect(container.textContent).toBe('—');
  });

  it('refreshes automatically when live is enabled', () => {
    vi.useFakeTimers();
    const base = new Date(2026, 10, 19, 15, 0, 0);
    vi.setSystemTime(base);

    act(() =>
      root.render(
        <TooltipProvider>
          <RelativeTime value={base} live />
        </TooltipProvider>,
      ),
    );
    expect(container.textContent).toBe('刚刚');

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(container.textContent).toBe('1 分钟前');
  });
});
