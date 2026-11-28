import assert from 'node:assert/strict';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CommandOption } from '../command/command';
import { CommandDialog } from './command-dialog';

let container: HTMLDivElement;
let root: Root;

const options: readonly CommandOption[] = [
  { value: 'create', label: '创建任务', group: '任务' },
  { value: 'settings', label: '打开设置', group: '工作区' },
];

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('CommandDialog', () => {
  it('toggles via Cmd/Ctrl+K, focuses search input, and closes on option select', () => {
    const onSelect = vi.fn();

    act(() => root.render(<CommandDialog options={options} onSelect={onSelect} />));
    expect(document.querySelector('[data-slot="command-dialog"]')).toBeNull();

    act(() => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true }),
      );
    });
    const dialog = document.querySelector('[data-slot="command-dialog"]');
    assert(dialog, 'Expected command dialog after Cmd+K');

    const overlay = document.querySelector('[data-slot="command-dialog-overlay"]');
    assert(overlay, 'Expected command dialog overlay');
    expect(overlay.className).toContain('backdrop-blur-sm');
    expect(overlay.className).not.toContain('backdrop-blur-none');

    const input = dialog.querySelector('input');
    assert(input, 'Expected command search input');
    expect(document.activeElement).toBe(input);

    const item = [...dialog.querySelectorAll<HTMLElement>('[cmdk-item]')].find((node) =>
      node.textContent?.includes('创建任务'),
    );
    assert(item, 'Expected command option');
    act(() => item.click());

    expect(onSelect).toHaveBeenCalledWith('create');
    expect(document.querySelector('[data-slot="command-dialog"]')).toBeNull();
  });

  it('toggles closed on second shortcut and respects closeOnSelect=false', () => {
    const onSelect = vi.fn();

    act(() =>
      root.render(<CommandDialog options={options} onSelect={onSelect} closeOnSelect={false} />),
    );
    act(() => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }),
      );
    });
    const dialog = document.querySelector('[data-slot="command-dialog"]');
    assert(dialog, 'Expected open dialog');

    const item = dialog.querySelector<HTMLElement>('[cmdk-item]');
    assert(item, 'Expected item');
    act(() => item.click());
    expect(onSelect).toHaveBeenCalledOnce();
    expect(document.querySelector('[data-slot="command-dialog"]')).not.toBeNull();

    act(() => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }),
      );
    });
    expect(document.querySelector('[data-slot="command-dialog"]')).toBeNull();
  });

  it('ignores shortcut while composing or when shortcut is disabled', () => {
    act(() => root.render(<CommandDialog options={options} onSelect={vi.fn()} />));

    act(() => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, isComposing: true, bubbles: true }),
      );
    });
    expect(document.querySelector('[data-slot="command-dialog"]')).toBeNull();

    act(() => root.render(<CommandDialog options={options} onSelect={vi.fn()} shortcut={false} />));
    act(() => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }),
      );
    });
    expect(document.querySelector('[data-slot="command-dialog"]')).toBeNull();
  });

  it('renders loading indicator and supports external filtering', () => {
    act(() =>
      root.render(
        <CommandDialog
          open
          options={[]}
          onSelect={vi.fn()}
          shouldFilter={false}
          searchValue="构建"
          onSearchChange={vi.fn()}
          loading
          loadingText="正在搜索远程任务…"
        />,
      ),
    );

    const dialog = document.querySelector('[data-slot="command-dialog"]');
    assert(dialog, 'Expected open command dialog');
    expect(dialog.querySelector('input')?.value).toBe('构建');
    expect(dialog.querySelector('[data-slot="spinner"]')).not.toBeNull();
    expect(dialog.textContent).toContain('正在搜索远程任务…');
  });

  it('supports drill-in back button, Backspace when empty, trailing actions, plain shortcuts, and listFooter', () => {
    const onSelect = vi.fn();
    const onBack = vi.fn();
    const onPin = vi.fn();

    const drillOptions: readonly CommandOption[] = [
      {
        value: 'proj-1',
        label: 'chovy-ai/batonai',
        description: 'Current · Local · ~/Desktop/new-multica',
        shortcut: ['Mod', '1'],
        trailing: (
          <button
            type="button"
            aria-label="Pin project"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              onPin();
            }}
          >
            Pin
          </button>
        ),
      },
    ];

    act(() =>
      root.render(
        <CommandDialog
          open
          shortcut={false}
          options={drillOptions}
          onSelect={onSelect}
          onBack={onBack}
          shortcutVariant="plain"
          iconAlign="start"
          footerSurface="subtle"
          listFooter={<button type="button">Add project folder…</button>}
        />,
      ),
    );

    const dialog = document.querySelector('[data-slot="command-dialog"]');
    assert(dialog, 'Expected open command dialog');
    expect(dialog.querySelector('footer')?.className).toContain('bg-command-footer');
    expect(dialog.querySelector('[data-slot="command-list-footer"]')?.textContent).toContain(
      'Add project folder…',
    );
    expect(dialog.querySelector('[data-slot="command-shortcut"]')).not.toBeNull();
    expect(dialog.querySelector('footer')?.textContent).toContain('Backspace');

    // Clicking trailing Pin should not select the option, and Pin lives outside role="option"/role="listbox".
    const pinButton = dialog.querySelector<HTMLButtonElement>('button[aria-label="Pin project"]');
    assert(pinButton, 'Expected pin button');
    expect(pinButton.closest('[role="option"]')).toBeNull();
    expect(pinButton.closest('[role="listbox"]')).toBeNull();
    act(() => pinButton.click());
    expect(onPin).toHaveBeenCalledOnce();
    expect(onSelect).not.toHaveBeenCalled();

    // Pressing Enter while focused on Pin or listFooter should not select the active cmdk option.
    act(() => {
      pinButton.focus();
      pinButton.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(onSelect).not.toHaveBeenCalled();

    const footerButton = dialog.querySelector<HTMLButtonElement>(
      '[data-slot="command-list-footer"] button',
    );
    assert(footerButton, 'Expected footer button');
    act(() => {
      footerButton.focus();
      footerButton.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(onSelect).not.toHaveBeenCalled();

    // Backspace on empty input triggers onBack, but ignores IME composition.
    const input = dialog.querySelector<HTMLInputElement>('input');
    assert(input, 'Expected search input');
    act(() => {
      input.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Backspace', isComposing: true, bubbles: true }),
      );
    });
    expect(onBack).not.toHaveBeenCalled();

    act(() => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true }));
    });
    expect(onBack).toHaveBeenCalledOnce();

    // Clicking the back arrow button also invokes onBack.
    const backButton = dialog.querySelector<HTMLButtonElement>('[data-slot="command-back"]');
    assert(backButton, 'Expected back button');
    act(() => backButton.click());
    expect(onBack).toHaveBeenCalledTimes(2);
  });

  it('does not trigger onBack on Backspace when input has text, and renders custom emptyContent', () => {
    const onBack = vi.fn();

    act(() =>
      root.render(
        <CommandDialog
          open
          shortcut={false}
          options={[]}
          onSelect={vi.fn()}
          onBack={onBack}
          searchValue="missing"
          onSearchChange={vi.fn()}
          shouldFilter={false}
          emptyContent={<div data-testid="custom-empty">No matching projects</div>}
        />,
      ),
    );

    const dialog = document.querySelector('[data-slot="command-dialog"]');
    assert(dialog, 'Expected open command dialog');
    const customEmpty = dialog.querySelector('[data-testid="custom-empty"]');
    expect(customEmpty?.textContent).toBe('No matching projects');
    expect(customEmpty?.closest('[role="listbox"]')).toBeNull();

    const input = dialog.querySelector<HTMLInputElement>('input');
    assert(input, 'Expected search input');
    act(() => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true }));
    });
    expect(onBack).not.toHaveBeenCalled();
  });

  it('restores aria-activedescendant after transitioning through an empty search result', async () => {
    const options = [
      {
        value: 'alpha',
        label: 'Alpha',
        trailing: <button type="button">Pin Alpha</button>,
      },
      { value: 'beta', label: 'Beta' },
    ];

    const renderDialog = (currentOptions: typeof options, query: string) => {
      act(() =>
        root.render(
          <CommandDialog
            open
            shortcut={false}
            options={currentOptions}
            onSelect={vi.fn()}
            searchValue={query}
            onSearchChange={vi.fn()}
            shouldFilter={false}
            footerSurface="subtle"
            emptyContent={<div data-testid="empty-roundtrip">No results</div>}
          />,
        ),
      );
    };

    renderDialog(options, '');
    await Promise.resolve();
    const dialog = document.querySelector('[data-slot="command-dialog"]');
    assert(dialog, 'Expected open command dialog');
    const input = dialog.querySelector<HTMLInputElement>('input');
    assert(input, 'Expected search input');
    expect(input.getAttribute('aria-activedescendant')).toBeTruthy();
    expect(dialog.querySelector('footer')?.className).toContain('bg-command-footer');

    // Empty search removes trailing layer and switches list viewport, clearing active descendant.
    renderDialog([], 'missing');
    await Promise.resolve();
    expect(dialog.querySelector('[data-testid="empty-roundtrip"]')).not.toBeNull();
    expect(input.getAttribute('aria-activedescendant')).toBeNull();

    // Clearing the query remounts/restores options and must keep aria-activedescendant synced.
    renderDialog(options, '');
    await Promise.resolve();
    expect(input.getAttribute('aria-activedescendant')).toBeTruthy();
  });

  it('renders v26 compact palette keycap chips and item metadata without conflating them', () => {
    const paletteOptions: readonly CommandOption[] = [
      {
        value: 'conversation:1',
        label: 'Align 3-pane header',
        meta: 'chovy-ai/batonai',
        group: '最近对话',
      },
      {
        value: 'action:new',
        label: '新建对话',
        shortcut: ['Mod', 'N'],
        group: '快捷动作',
      },
    ];

    act(() =>
      root.render(
        <CommandDialog
          open
          shortcut={false}
          density="compact"
          shortcutVariant="palette"
          options={paletteOptions}
          onSelect={vi.fn()}
          footer={<button type="button">加载更多结果</button>}
        />,
      ),
    );

    const dialog = document.querySelector('[data-slot="command-dialog"]');
    assert(dialog, 'Expected open compact palette dialog');
    expect(
      dialog.querySelector('[data-slot="command-search"] [data-slot="kbd"]')?.textContent,
    ).toBe('ESC');
    expect(dialog.querySelector('[data-slot="command-item-meta"]')?.textContent).toBe(
      'chovy-ai/batonai',
    );
    const footerKbds = [...dialog.querySelectorAll('footer [data-slot="kbd"]')].map(
      (node) => node.textContent,
    );
    expect(footerKbds).toEqual(['↑ ↓', '↵']);
    expect(dialog.querySelectorAll('[cmdk-item] [data-slot="kbd"]')).toHaveLength(1);
  });
});
