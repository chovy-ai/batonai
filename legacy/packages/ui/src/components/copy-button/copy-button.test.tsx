import assert from 'node:assert/strict';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import { CopyButton } from './copy-button';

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
  vi.restoreAllMocks();
});

describe('CopyButton', () => {
  it('writes value to clipboard, announces copied state, and resets after delay', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    const onCopied = vi.fn();

    act(() =>
      root.render(
        <TooltipProvider>
          <CopyButton value="run_8f3a2c" label="复制编号" onCopied={onCopied} resetDelayMs={1500} />
        </TooltipProvider>,
      ),
    );

    const button = container.querySelector('button');
    assert(button instanceof HTMLButtonElement);
    expect(button.getAttribute('aria-label')).toBe('复制编号');

    await act(async () => {
      button.click();
      await Promise.resolve();
    });

    expect(writeText).toHaveBeenCalledWith('run_8f3a2c');
    expect(onCopied).toHaveBeenCalledWith('run_8f3a2c');
    expect(button.getAttribute('aria-label')).toBe('已复制');
    expect(container.querySelector('[role="status"]')?.textContent).toBe('已复制');

    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(button.getAttribute('aria-label')).toBe('复制编号');
  });

  it('reports clipboard errors without throwing', async () => {
    const error = new Error('denied');
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(error) },
    });
    const onCopyError = vi.fn();

    act(() =>
      root.render(
        <TooltipProvider>
          <CopyButton value="secret" onCopyError={onCopyError} />
        </TooltipProvider>,
      ),
    );

    const button = container.querySelector('button');
    assert(button instanceof HTMLButtonElement);

    await act(async () => {
      button.click();
      await Promise.resolve();
    });

    expect(onCopyError).toHaveBeenCalledWith(error);
    expect(container.querySelector('[role="status"]')?.textContent).toBe('复制失败，请手动复制');
  });
});

it('keeps the visible action in its accessible name during clipboard feedback', async () => {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
  });
  act(() =>
    root.render(
      <TooltipProvider>
        <CopyButton value="reply" label="复制回复" text="Copy" copiedLabel="Copied" />
      </TooltipProvider>,
    ),
  );
  const button = container.querySelector('button');
  expect(button?.getAttribute('aria-label')).toContain('Copy');
  await act(async () => {
    button?.click();
    await Promise.resolve();
  });
  expect(button?.getAttribute('aria-label')).toBe('Copy · Copied');
  expect(button?.textContent).toBe('Copy');
});
