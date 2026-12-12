import assert from 'node:assert/strict';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Button } from './button';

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

describe('dense action buttons', () => {
  it('keeps composite trigger slots available for styling and automation', () => {
    act(() =>
      root.render(
        <>
          <Button>Default</Button>
          <Button data-slot="composer-usage-trigger" aria-label="Usage & Quota">
            Usage
          </Button>
        </>,
      ),
    );
    expect(container.querySelector('[data-slot="button"]')?.textContent).toBe('Default');
    expect(
      container.querySelector('[data-slot="composer-usage-trigger"]')?.getAttribute('aria-label'),
    ).toBe('Usage & Quota');
  });
  it.each([
    'compact',
    'compact-wide',
    'inline-compact',
    'list',
    'segment',
    'toolbar',
    'property-icon',
    'property-pill',
    'task-action',
    'mode-switch',
  ] as const)('%s preserves action and disabled semantics', (size) => {
    const activate = vi.fn();
    act(() =>
      root.render(
        <Button size={size} onClick={activate}>
          Open run
        </Button>,
      ),
    );
    const button = container.querySelector('button');
    assert(button);
    expect(button.type).toBe('button');
    act(() => button.click());
    expect(activate).toHaveBeenCalledTimes(1);
    act(() =>
      root.render(
        <Button size={size} disabled onClick={activate}>
          Open run
        </Button>,
      ),
    );
    act(() => button.click());
    expect(activate).toHaveBeenCalledTimes(1);
    expect(button.textContent).toBe('Open run');
  });
});
