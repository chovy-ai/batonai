import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ComposerPermissionPicker } from './composer-permission-picker';
import { conversationPermissionOptions } from './conversation-composer-presets';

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

it('sizes the panel to its content and omits the selected label from the header', () => {
  const onValueChange = vi.fn();
  act(() =>
    root.render(
      <ComposerPermissionPicker
        readOnly={false}
        selection={{
          value: 'default',
          onValueChange,
          options: [
            {
              value: 'default',
              label: 'Default permissions',
              description: 'Ask before editing files or running commands',
            },
            {
              value: 'auto-edit',
              label: 'Auto edit',
              description: 'Allow file edits automatically',
            },
          ],
        }}
      />,
    ),
  );

  const trigger = container.querySelector<HTMLButtonElement>(
    '[data-slot="composer-permission-trigger"]',
  );
  expect(trigger).not.toBeNull();
  act(() => {
    trigger?.click();
  });

  const panel = document.querySelector<HTMLElement>('[data-slot="composer-permission-panel"]');
  expect(panel).not.toBeNull();
  expect(panel?.className).toContain('w-fit');
  expect(panel?.className).not.toContain('w-(--baton-width-permission-menu)');

  const header = panel?.querySelector('header');
  expect(header?.querySelectorAll('span')).toHaveLength(1);
  expect(header?.textContent).not.toContain('Default permissions');

  const radios = document.querySelectorAll<HTMLButtonElement>('[role="radio"]');
  expect(radios).toHaveLength(2);
  act(() => {
    radios[1]?.click();
  });
  expect(onValueChange).toHaveBeenCalledExactlyOnceWith('auto-edit');
});

it('renders Codex-aligned preset icons for all three permission modes', () => {
  act(() =>
    root.render(
      <ComposerPermissionPicker
        readOnly={false}
        selection={{
          value: 'default',
          onValueChange: vi.fn(),
          options: conversationPermissionOptions,
        }}
      />,
    ),
  );

  const trigger = container.querySelector<HTMLButtonElement>(
    '[data-slot="composer-permission-trigger"]',
  );
  expect(trigger?.querySelector('svg[data-icon="hand"]')).not.toBeNull();
  act(() => {
    trigger?.click();
  });

  const icons = Array.from(
    document.querySelectorAll<SVGElement>('[role="radio"] [aria-hidden="true"] > svg[data-icon]'),
  ).map((svg) => svg.getAttribute('data-icon'));
  expect(icons).toEqual(['hand', 'shield-terminal', 'shield-warning']);
});
