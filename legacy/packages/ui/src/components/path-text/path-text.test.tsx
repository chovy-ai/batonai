import assert from 'node:assert/strict';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import { PathText } from './path-text';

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
  vi.restoreAllMocks();
});

describe('PathText', () => {
  it('renders em-dash without a copy button when value is empty', () => {
    act(() =>
      root.render(
        <TooltipProvider>
          <PathText value={null} />
        </TooltipProvider>,
      ),
    );
    expect(container.textContent).toBe('—');
    expect(container.querySelector('button')).toBeNull();
  });

  it('splits file paths to preserve start and filename while copying full path', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    const fullPath = '/Users/alice/workspace/batonai/packages/ui/src/components/button/button.tsx';

    act(() =>
      root.render(
        <TooltipProvider>
          <PathText value={fullPath} copyLabel="复制路径" />
        </TooltipProvider>,
      ),
    );

    const display = container.querySelector('[data-slot="path-text-value"]');
    expect(display?.querySelector('.sr-only')?.textContent).toBe(fullPath);
    const segments = display?.querySelectorAll('[aria-hidden="true"]');
    expect(segments?.length).toBe(2);
    expect(segments?.[0]?.textContent).toBe(
      '/Users/alice/workspace/batonai/packages/ui/src/components/button',
    );
    expect(segments?.[1]?.textContent).toBe('/button.tsx');

    const copyButton = container.querySelector('button[aria-label="复制路径"]');
    assert(copyButton instanceof HTMLButtonElement);
    await act(async () => {
      copyButton.click();
      await Promise.resolve();
    });
    expect(writeText).toHaveBeenCalledWith(fullPath);
  });

  it('middle-splits long identifiers without path separators', () => {
    act(() =>
      root.render(
        <TooltipProvider>
          <PathText value="run_8f3a2c1d9e0b47a1" copyable={false} />
        </TooltipProvider>,
      ),
    );

    const display = container.querySelector('[data-slot="path-text-value"]');
    expect(display?.querySelector('.sr-only')?.textContent).toBe('run_8f3a2c1d9e0b47a1');
    const segments = display?.querySelectorAll('[aria-hidden="true"]');
    expect(segments?.length).toBe(2);
    expect(segments?.[0]?.textContent).toBe('run_8f3a2c1d9e');
    expect(segments?.[1]?.textContent).toBe('0b47a1');
    expect(container.querySelector('button[aria-label="复制内容"]')).toBeNull();
    expect(display).toBeInstanceOf(HTMLButtonElement);
  });
});
