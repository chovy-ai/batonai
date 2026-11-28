import assert from 'node:assert/strict';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { detectShortcutPlatform, formatShortcut, formatShortcutKey } from '../../lib/shortcut';
import { Command } from '../command/command';
import { DropdownMenu } from '../dropdown-menu/dropdown-menu';
import { Kbd } from './kbd';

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

function withNavigatorPlatform(
  values: { platform?: string; userAgentData?: { platform?: string } },
  run: () => void,
) {
  const originalPlatform = Object.getOwnPropertyDescriptor(Navigator.prototype, 'platform');
  const originalUAData = Object.getOwnPropertyDescriptor(Navigator.prototype, 'userAgentData');

  Object.defineProperty(Navigator.prototype, 'platform', {
    configurable: true,
    get: () => values.platform ?? '',
  });
  Object.defineProperty(Navigator.prototype, 'userAgentData', {
    configurable: true,
    get: () => values.userAgentData,
  });

  try {
    run();
  } finally {
    if (originalPlatform) {
      Object.defineProperty(Navigator.prototype, 'platform', originalPlatform);
    } else {
      Reflect.deleteProperty(Navigator.prototype, 'platform');
    }
    if (originalUAData) {
      Object.defineProperty(Navigator.prototype, 'userAgentData', originalUAData);
    } else {
      Reflect.deleteProperty(Navigator.prototype, 'userAgentData');
    }
  }
}

describe('Kbd and shortcut formatting', () => {
  it('uses compact return keycaps in a create action while retaining platform modifiers', () => {
    act(() => root.render(<Kbd keys={['Mod', 'Enter']} size="action" platform="mac" />));
    expect(container.textContent).toBe('⌘↵');
    act(() => root.render(<Kbd keys={['Mod', 'Enter']} size="action" platform="windows" />));
    expect(container.textContent).toBe('Ctrl↵');
  });
  it('renders platform-specific split keycaps for multi-key shortcuts', () => {
    act(() => root.render(<Kbd keys={['Mod', 'Shift', 'p']} platform="mac" />));
    const macKeys = [...container.querySelectorAll('[data-slot="kbd-key"]')].map(
      (node) => node.textContent,
    );
    expect(macKeys).toEqual(['⌘', '⇧', 'P']);

    act(() => root.render(<Kbd keys={['Mod', 'Shift', 'p']} platform="windows" />));
    const winKeys = [...container.querySelectorAll('[data-slot="kbd-key"]')].map(
      (node) => node.textContent,
    );
    expect(winKeys).toEqual(['Ctrl', 'Shift', 'P']);
  });

  it('renders a single keycap for single-key shortcuts, literal children, and nothing for empty keys', () => {
    act(() => root.render(<Kbd keys={['Escape']} platform="mac" />));
    expect(container.querySelectorAll('kbd')).toHaveLength(1);
    expect(container.textContent).toBe('Esc');

    act(() => root.render(<Kbd>/</Kbd>));
    expect(container.querySelectorAll('kbd')).toHaveLength(1);
    expect(container.textContent).toBe('/');

    act(() => root.render(<Kbd keys={[]} platform="mac" />));
    expect(container.querySelectorAll('kbd')).toHaveLength(0);

    act(() => root.render(<Kbd keys={['  ']} platform="mac" />));
    expect(container.querySelectorAll('kbd')).toHaveLength(0);
  });

  it('keeps compact hint shortcuts readable across platform names and arrow tokens', () => {
    act(() => root.render(<Kbd size="hint" keys={['Mod', 'ArrowUp']} platform="windows" />));
    const keys = [...container.querySelectorAll('[data-slot="kbd-key"]')];
    expect(keys.map((key) => key.textContent)).toEqual(['Ctrl', '↑']);
    expect(keys.every((key) => key.querySelector('svg') === null)).toBe(true);
    act(() => root.render(<Kbd size="hint">Tab</Kbd>));
    expect(container.querySelector('kbd')?.textContent).toBe('Tab');
  });

  it('formats modifiers, Enter, arrow tokens, and filters blank tokens consistently', () => {
    expect(formatShortcut(['Mod', 'Enter'], 'mac')).toBe('⌘ Enter');
    expect(formatShortcut(['Mod', 'Enter'], 'windows')).toBe('Ctrl Enter');
    expect(formatShortcut(['Mod', '  ', 'k'], 'mac')).toBe('⌘ K');
    expect(formatShortcut(['Ctrl', 'Alt', 'ArrowUp'], 'mac')).toBe('⌃ ⌥ ↑');
    expect(formatShortcut(['Ctrl', 'Alt', 'ArrowUp'], 'windows')).toBe('Ctrl Alt ↑');
    expect(formatShortcutKey('Meta', 'mac')).toBe('⌘');
    expect(formatShortcutKey('Meta', 'windows')).toBe('Win');
  });

  it('detects platform from userAgentData and falls back to navigator.platform', () => {
    withNavigatorPlatform({ userAgentData: { platform: 'macOS' }, platform: 'Win32' }, () => {
      expect(detectShortcutPlatform()).toBe('mac');
    });

    withNavigatorPlatform({ userAgentData: { platform: 'Windows' }, platform: 'MacIntel' }, () => {
      expect(detectShortcutPlatform()).toBe('windows');
    });

    withNavigatorPlatform({ platform: 'MacIntel' }, () => {
      expect(detectShortcutPlatform()).toBe('mac');
    });

    withNavigatorPlatform({ platform: 'Win32' }, () => {
      expect(detectShortcutPlatform()).toBe('windows');
    });
  });

  it('formats array shortcuts in Command and DropdownMenu items and omits empty shortcuts', () => {
    withNavigatorPlatform({ platform: 'Win32' }, () => {
      act(() =>
        root.render(
          <div>
            <Command
              label="命令"
              options={[
                { value: 'open', label: '打开设置', shortcut: ['Mod', ','] },
                { value: 'empty', label: '无快捷键', shortcut: [] },
              ]}
              onSelect={vi.fn()}
            />
            <DropdownMenu
              open
              trigger={<button type="button">操作</button>}
              items={[
                { id: 'copy', label: '复制', shortcut: ['Mod', 'C'], onSelect: vi.fn() },
                { id: 'none', label: '无', shortcut: [], onSelect: vi.fn() },
              ]}
            />
          </div>,
        ),
      );

      const commandKbds = [...container.querySelectorAll('[data-slot="kbd-key"]')].map(
        (node) => node.textContent,
      );
      expect(commandKbds).toEqual(['Ctrl', ',']);
      expect(container.querySelectorAll('[data-slot="kbd"]')).toHaveLength(1);

      const copyItem = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
        (node) => node.textContent?.includes('复制'),
      );
      assert(copyItem, 'Expected copy menu item');
      expect(copyItem.textContent).toContain('Ctrl C');

      const noneItem = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
        (node) => node.textContent?.includes('无'),
      );
      assert(noneItem, 'Expected item without shortcut');
      expect(noneItem.querySelectorAll('span')).toHaveLength(1);
    });
  });

  it('renders crisp SVG arrows with screen-reader text for md arrow keycaps while keeping sm text-only', () => {
    act(() => root.render(<Kbd size="md" keys={['ArrowUp', 'ArrowDown']} platform="mac" />));
    const mdKeys = [...container.querySelectorAll('[data-slot="kbd-key"]')];
    expect(mdKeys).toHaveLength(2);
    expect(mdKeys.map((node) => node.textContent)).toEqual(['↑', '↓']);
    expect(mdKeys.every((node) => node.querySelector('svg') !== null)).toBe(true);

    act(() => root.render(<Kbd size="sm" keys={['ArrowUp', 'ArrowDown']} platform="mac" />));
    const smKeys = [...container.querySelectorAll('[data-slot="kbd-key"]')];
    expect(smKeys.map((node) => node.textContent)).toEqual(['↑', '↓']);
    expect(smKeys.every((node) => node.querySelector('svg') === null)).toBe(true);
  });

  it('joins palette keycaps into a single chip and maps Enter to ↵', () => {
    act(() =>
      root.render(
        <div>
          <Kbd size="palette" keys={['Mod', 'N']} platform="mac" />
          <Kbd size="palette" keys={['ArrowUp', 'ArrowDown']} platform="mac" />
          <Kbd size="palette" keys={['Enter']} platform="mac" />
        </div>,
      ),
    );
    const chips = [...container.querySelectorAll('[data-slot="kbd"]')];
    expect(chips.map((node) => node.textContent)).toEqual(['⌘ N', '↑ ↓', '↵']);
    expect(container.querySelectorAll('[data-slot="kbd-key"]')).toHaveLength(0);
  });
});
