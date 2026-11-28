import assert from 'node:assert/strict';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import { TabBar, type TabBarProps, type TabBarTab } from './tab-bar';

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

const tabs: readonly TabBarTab[] = [
  { id: 'chats', title: '对话', icon: <svg /> },
  { id: 'build', title: '检查构建结果', status: 'running' },
  { id: 'review', title: '审查接口改动', status: 'pending' },
  { id: 'deploy', title: '发布桌面应用', status: 'failed' },
];

function renderBar(props: Partial<TabBarProps> = {}) {
  const handlers = {
    onSelect: vi.fn(),
    onClose: vi.fn(),
    onCloseOthers: vi.fn(),
  };
  act(() =>
    root.render(
      <TooltipProvider>
        <TabBar tabs={tabs} activeId="build" {...handlers} {...props} />
      </TooltipProvider>,
    ),
  );
  return handlers;
}

function getTabs(): HTMLButtonElement[] {
  return [...container.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
}

function getTab(title: string): HTMLButtonElement {
  const tab = getTabs().find((item) => item.textContent?.includes(title));
  assert(tab, `Expected tab ${title}`);
  return tab;
}

describe('TabBar', () => {
  it('marks the active tab, shows status icons and skips separators next to it', () => {
    renderBar();

    const list = container.querySelector('[role="tablist"]');
    expect(list?.getAttribute('aria-label')).toBe('标签页');
    expect(getTabs().map((tab) => tab.getAttribute('aria-selected'))).toEqual([
      'false',
      'true',
      'false',
      'false',
    ]);
    expect(getTabs().map((tab) => tab.tabIndex)).toEqual([-1, 0, -1, -1]);

    expect(getTab('检查构建结果').querySelector('[role="img"]')?.getAttribute('aria-label')).toBe(
      '运行中',
    );
    expect(getTab('审查接口改动').querySelector('[role="img"]')?.getAttribute('aria-label')).toBe(
      '等待你处理',
    );

    const items = [...container.querySelectorAll('[data-slot="tab-bar-item"]')];
    expect(
      items.map((item) => item.querySelector('[data-slot="tab-bar-separator"]') !== null),
    ).toEqual([false, false, false, true]);
    expect(items[1]?.hasAttribute('data-active')).toBe(true);
  });

  it.each(['default', 'compact', 'task'] as const)(
    'selects and closes tabs at %s density',
    (density) => {
      const { onSelect, onClose } = renderBar({ density });

      act(() => getTab('发布桌面应用').click());
      expect(onSelect).toHaveBeenCalledWith('deploy');

      act(() => {
        getTab('审查接口改动').dispatchEvent(
          new MouseEvent('auxclick', { bubbles: true, button: 1 }),
        );
      });
      expect(onClose).toHaveBeenLastCalledWith('review');

      const closeButton = container.querySelector<HTMLButtonElement>(
        'button[aria-label="关闭「对话」"]',
      );
      assert(closeButton, 'Expected a close button');
      expect(closeButton.tabIndex).toBe(-1);
      act(() => closeButton.click());
      expect(onClose).toHaveBeenLastCalledWith('chats');

      act(() => {
        getTab('检查构建结果').dispatchEvent(
          new KeyboardEvent('keydown', { bubbles: true, key: 'Delete' }),
        );
      });
      expect(onClose).toHaveBeenLastCalledWith('build');
      expect(onClose).toHaveBeenCalledTimes(3);
    },
  );

  it('focuses an adjacent tab when closing the focused tab from the keyboard', () => {
    renderBar();

    for (const [title, neighbor] of [
      ['检查构建结果', '对话'],
      ['对话', '检查构建结果'],
    ] as const) {
      const tab = getTab(title);
      act(() => {
        tab.focus();
        tab.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Delete' }));
      });
      expect(document.activeElement).toBe(getTab(neighbor));
    }
  });

  it('never closes the last remaining tab', () => {
    const { onClose } = renderBar({ tabs: [tabs[0] as TabBarTab], activeId: 'chats' });

    expect(container.querySelector('button[aria-label^="关闭"]')).toBeNull();
    act(() => {
      getTab('对话').dispatchEvent(new MouseEvent('auxclick', { bubbles: true, button: 1 }));
    });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('offers close and close-others in the context menu', () => {
    const { onCloseOthers } = renderBar();

    act(() => {
      getTab('审查接口改动').dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true, clientX: 10, clientY: 10 }),
      );
    });
    const items = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')];
    expect(items.map((item) => item.textContent?.replace(/[⌘CtrlW+\s]/g, ''))).toEqual([
      '关闭',
      '关闭其他标签',
    ]);
    act(() => items[1]?.click());
    expect(onCloseOthers).toHaveBeenCalledWith('review');
  });

  it('moves focus between tabs with arrow, Home and End keys', () => {
    renderBar();

    const active = getTab('检查构建结果');
    act(() => active.focus());
    const press = (key: string) =>
      act(() => {
        document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key }));
      });

    press('ArrowRight');
    expect(document.activeElement).toBe(getTab('审查接口改动'));
    press('End');
    expect(document.activeElement).toBe(getTab('发布桌面应用'));
    press('ArrowRight');
    expect(document.activeElement).toBe(getTab('发布桌面应用'));
    press('Home');
    expect(document.activeElement).toBe(getTab('对话'));
  });

  it('renders history and new-tab buttons only when handlers are given', () => {
    renderBar();
    expect(container.querySelector('button[aria-label="后退"]')).toBeNull();
    expect(container.querySelector('button[aria-label="新建对话"]')).toBeNull();

    const onBack = vi.fn();
    const onNewTab = vi.fn();
    renderBar({
      history: { canGoBack: true, canGoForward: false, onBack, onForward: vi.fn() },
      onNewTab,
    });

    const back = container.querySelector<HTMLButtonElement>('button[aria-label="后退"]');
    const forward = container.querySelector<HTMLButtonElement>('button[aria-label="前进"]');
    assert(back && forward, 'Expected history buttons');
    expect(forward.disabled).toBe(true);
    act(() => back.click());
    expect(onBack).toHaveBeenCalledOnce();

    act(() => container.querySelector<HTMLButtonElement>('button[aria-label="新建对话"]')?.click());
    expect(onNewTab).toHaveBeenCalledOnce();
  });
});
