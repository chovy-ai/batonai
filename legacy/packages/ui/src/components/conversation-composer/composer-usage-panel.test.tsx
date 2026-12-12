import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ComposerUsagePanel } from './composer-usage-panel';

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

it('sizes the compact context button to its content', () => {
  const onActivate = vi.fn();
  act(() =>
    root.render(
      <ComposerUsagePanel
        label="Usage"
        context={{ usedPercent: null, remainingPercent: null }}
        details={{ compact: { disabled: false, onActivate } }}
        quotaWindows={[]}
        hasAccountSection={false}
      />,
    ),
  );

  const wrapper = container.querySelector<HTMLSpanElement>('header span.inline-flex');
  expect(wrapper?.className).toContain('[&>button]:w-fit');
  expect(wrapper?.className).not.toContain('[&>button]:w-21');

  const compactButton = wrapper?.querySelector<HTMLButtonElement>('button');
  expect(compactButton).not.toBeNull();
  act(() => {
    compactButton?.click();
  });
  expect(onActivate).toHaveBeenCalledOnce();
});
