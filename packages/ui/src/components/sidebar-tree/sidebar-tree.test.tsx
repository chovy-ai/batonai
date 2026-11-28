import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SidebarTree, SidebarTreeItem, SidebarTreeSection } from '../../components';

const roots: Array<{ root: Root; container: HTMLDivElement }> = [];

function render(node: React.ReactNode) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(node);
  });
  roots.push({ root, container });
  return container;
}

afterEach(() => {
  while (roots.length > 0) {
    const entry = roots.pop();
    if (entry) {
      act(() => {
        entry.root.unmount();
      });
      entry.container.remove();
    }
  }
});

describe('SidebarTree', () => {
  it('toggles collapsible sections and marks active items', () => {
    const onSelect = vi.fn();
    const container = render(
      <SidebarTree label="任务导航">
        <SidebarTreeSection title="视图">
          <SidebarTreeItem label="全部任务" count={12} active onClick={onSelect} />
          <SidebarTreeItem label="未读" count={3} onClick={onSelect} />
        </SidebarTreeSection>
      </SidebarTree>,
    );

    const activeItem = container.querySelector(
      '[data-slot="sidebar-tree-item"][data-active="true"]',
    );
    expect(activeItem?.textContent).toContain('全部任务');
    expect(activeItem?.textContent).toContain('12');

    const sectionToggle = container.querySelector<HTMLButtonElement>(
      '[data-slot="sidebar-tree-section"] button[aria-expanded]',
    );
    expect(sectionToggle?.getAttribute('aria-expanded')).toBe('true');

    act(() => {
      sectionToggle?.click();
    });
    expect(sectionToggle?.getAttribute('aria-expanded')).toBe('false');
    expect(container.querySelector('[data-slot="collapsible-region"]')?.hasAttribute('inert')).toBe(
      true,
    );
  });
});
