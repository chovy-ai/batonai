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
});
