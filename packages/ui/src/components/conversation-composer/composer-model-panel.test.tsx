import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ComposerModelPanel } from './composer-model-panel';
import type { ComposerModelSelection } from './conversation-composer-types';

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

const manyModels = Array.from({ length: 11 }, (_, index) => ({
  id: index === 0 ? '' : `model-${index}`,
  label: index === 0 ? '默认模型' : `GPT-${index}`,
}));

function renderPanel(activeModelId = 'model-1') {
  const selection: ComposerModelSelection = {
    providers: [{ id: 'codex', label: 'Codex', models: manyModels }],
    value: { providerId: 'codex', modelId: activeModelId },
    onValueChange: vi.fn(),
  };
  act(() =>
    root.render(
      <ComposerModelPanel
        selection={selection}
        model={manyModels.find((item) => item.id === activeModelId)}
      />,
    ),
  );
  return selection;
}

it('caps initial visible models to five, shows load-more toggle, and keeps the list scrollable', () => {
  renderPanel('model-1');
  expect(container.querySelectorAll('[cmdk-item]')).toHaveLength(5);

  const list = container.querySelector('[cmdk-list]');
  expect(list?.className).toContain('max-h-60');
  expect(list?.className).toContain('overflow-y-auto');

  const toggle = container.querySelector<HTMLButtonElement>('button[aria-expanded]');
  expect(toggle?.getAttribute('aria-expanded')).toBe('false');

  act(() => toggle?.click());
  expect(container.querySelectorAll('[cmdk-item]')).toHaveLength(11);
  expect(toggle?.getAttribute('aria-expanded')).toBe('true');

  act(() => toggle?.click());
  expect(container.querySelectorAll('[cmdk-item]')).toHaveLength(5);
  expect(toggle?.getAttribute('aria-expanded')).toBe('false');
});

it('keeps the selected model visible even when it sits past the default cap', () => {
  renderPanel('model-8');
  const labels = [...container.querySelectorAll('[cmdk-item]')].map((el) => el.textContent);
  expect(labels).toHaveLength(6);
  expect(labels.some((text) => text?.includes('GPT-8'))).toBe(true);
  expect(container.querySelector('button[aria-expanded="false"]')).not.toBeNull();
});
