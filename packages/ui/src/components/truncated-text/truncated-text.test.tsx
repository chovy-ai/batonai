import assert from 'node:assert/strict';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import { TruncatedText } from './truncated-text';

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

describe('TruncatedText', () => {
  it('renders fallback for empty values and only opens tooltip when overflowing', () => {
    act(() =>
      root.render(
        <TooltipProvider delayDuration={0}>
          <TruncatedText text="" />
        </TooltipProvider>,
      ),
    );
    expect(container.textContent).toBe('—');

    act(() =>
      root.render(
        <TooltipProvider delayDuration={0}>
          <TruncatedText text="一段很长的任务说明文本" />
        </TooltipProvider>,
      ),
    );

    const span = container.querySelector('[data-slot="truncated-text"]');
    assert(span instanceof HTMLSpanElement);

    // Not overflowing: pointermove does not open tooltip.
    Object.defineProperty(span, 'clientWidth', { configurable: true, value: 200 });
    Object.defineProperty(span, 'scrollWidth', { configurable: true, value: 120 });
    act(() => {
      span.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse' }));
      vi.advanceTimersByTime(10);
    });
    expect(document.querySelector('[data-slot="tooltip"]')).toBeNull();
    act(() => {
      span.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse' }));
    });

    // Overflowing: pointermove opens tooltip and upgrades trigger to focusable button.
    Object.defineProperty(span, 'scrollWidth', { configurable: true, value: 320 });
    act(() => {
      span.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse' }));
      vi.advanceTimersByTime(10);
    });
    expect(document.querySelector('[data-slot="tooltip"]')?.textContent).toBe(
      '一段很长的任务说明文本',
    );

    // Keyboard focus also opens tooltip when upgraded to button.
    const button = container.querySelector('button[data-slot="truncated-text"]');
    assert(button instanceof HTMLButtonElement);
    Object.defineProperty(button, 'clientWidth', { configurable: true, value: 120 });
    Object.defineProperty(button, 'scrollWidth', { configurable: true, value: 320 });
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(document.querySelector('[data-slot="tooltip"]')).toBeNull();

    act(() => {
      button.focus();
    });
    expect(document.activeElement).toBe(button);
    expect(document.querySelector('[data-slot="tooltip"]')?.textContent).toBe(
      '一段很长的任务说明文本',
    );
  });
});
