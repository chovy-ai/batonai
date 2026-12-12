import assert from 'node:assert/strict';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import { IconRail } from './icon-rail';
import { IconRailItem } from './icon-rail-item';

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

function getButton(label: string): HTMLButtonElement {
  const button = container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  assert(button, `Expected the ${label} entry`);
  return button;
}

describe('IconRail', () => {
  it('renders entries as icon buttons with selection, unread count, attention dot and footer', () => {
    const onChat = vi.fn();

    act(() =>
      root.render(
        <TooltipProvider>
          <IconRail footer={<IconRailItem label="设置" icon={<svg />} />}>
            <IconRailItem label="收件箱" icon={<svg />} unreadCount={120} attention />
            <IconRailItem label="对话" icon={<svg />} attention onClick={onChat} />
            <IconRailItem label="任务" icon={<svg />} active />
          </IconRail>
        </TooltipProvider>,
      ),
    );

    const nav = container.querySelector('nav[aria-label="功能入口"]');
    assert(nav, 'Expected the rail landmark');
    expect(nav.querySelectorAll('ul')).toHaveLength(2);

    const inbox = getButton('收件箱');
    expect(inbox.getAttribute('aria-description')).toBe('120 条未读');
    const count = inbox.parentElement?.querySelector('[data-slot="icon-rail-count"]');
    expect(count?.textContent).toBe('99+');
    expect(inbox.parentElement?.querySelector('[data-slot="attention-dot"]')).toBeNull();

    const chat = getButton('对话');
    expect(chat.getAttribute('aria-description')).toBe('有等待你处理的条目');
    expect(chat.parentElement?.querySelector('[data-slot="attention-dot"]')).not.toBeNull();
    expect(chat.getAttribute('aria-current')).toBeNull();
    act(() => chat.click());
    expect(onChat).toHaveBeenCalledOnce();

    expect(getButton('任务').getAttribute('aria-current')).toBe('page');
    expect(getButton('设置').closest('ul')).toBe(nav.querySelectorAll('ul')[1]);
  });

  it('hides the count badge at zero', () => {
    act(() =>
      root.render(
        <TooltipProvider>
          <IconRail>
            <IconRailItem label="收件箱" icon={<svg />} unreadCount={0} />
          </IconRail>
        </TooltipProvider>,
      ),
    );

    expect(container.querySelector('[data-slot="icon-rail-count"]')).toBeNull();
    expect(getButton('收件箱').getAttribute('aria-description')).toBeNull();
  });
});
