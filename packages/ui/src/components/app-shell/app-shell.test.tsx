import assert from 'node:assert/strict';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DetailLayout } from '../detail-layout/detail-layout';
import { PageHeader } from '../page-header/page-header';
import { Sidebar } from '../sidebar/sidebar';
import { SidebarGroup } from '../sidebar/sidebar-group';
import { SidebarItem } from '../sidebar/sidebar-item';
import { AppShell } from './app-shell';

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

describe('AppShell', () => {
  it('collapses and expands the desktop sidebar without unmounting it and shifts macOS titlebar inset', () => {
    const onOpenChange = vi.fn();

    act(() =>
      root.render(
        <AppShell
          titleBarInset="mac"
          initialWidth={1280}
          onSidebarOpenChange={onOpenChange}
          sidebar={
            <Sidebar header={<span>BatonAI</span>}>
              <SidebarGroup label="工作区" collapsible>
                <SidebarItem label="任务" active />
              </SidebarGroup>
            </Sidebar>
          }
        >
          <PageHeader title="任务" />
        </AppShell>,
      ),
    );

    const sidebarHeader = container.querySelector('[data-slot="sidebar-header"]');
    assert(sidebarHeader, 'Expected sidebar header on wide layout');
    expect(sidebarHeader.className).toContain('baton-drag-region');
    expect(sidebarHeader.className).toContain('pl-(--baton-mac-traffic-light-width)');

    const collapseButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="收起侧栏"]',
    );
    assert(collapseButton, 'Expected collapse button');
    act(() => collapseButton.click());

    expect(onOpenChange).toHaveBeenCalledWith(false);
    const sidebarAside = container.querySelector('[data-slot="app-shell-sidebar"]');
    assert(sidebarAside, 'Expected sidebar to stay mounted while collapsed');
    expect(sidebarAside.getAttribute('data-collapsed')).toBe('true');

    const pageHeader = container.querySelector('[data-slot="page-header"] header');
    assert(pageHeader, 'Expected page header');
    expect(pageHeader.className).toContain('baton-drag-region');
    expect(pageHeader.className).toContain('pl-(--baton-mac-traffic-light-width)');

    const expandButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="展开侧栏"]',
    );
    assert(expandButton, 'Expected expand button');
    act(() => expandButton.click());

    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(sidebarAside.getAttribute('data-collapsed')).toBeNull();
  });

  it('uses shell width so DetailLayout stays wide in a 1280px AppShell with sidebar open', () => {
    act(() =>
      root.render(
        <AppShell
          initialWidth={1280}
          sidebar={
            <Sidebar>
              <SidebarGroup label="工作区">
                <SidebarItem label="任务" active />
              </SidebarGroup>
            </Sidebar>
          }
        >
          <DetailLayout initialWidth={1020} inspector={<div>属性</div>}>
            <p>详情正文</p>
          </DetailLayout>
        </AppShell>,
      ),
    );

    const detail = container.querySelector('[data-slot="detail-layout"]');
    assert(detail, 'Expected detail layout');
    expect(detail.getAttribute('data-mode')).toBe('wide');
  });

  it('switches the sidebar to a single-header Sheet drawer under 768px and hides inline filters', () => {
    const onSelect = vi.fn();
    const onGroupToggle = vi.fn();

    act(() =>
      root.render(
        <AppShell
          initialWidth={390}
          sidebar={
            <Sidebar header={<span>BatonAI</span>}>
              <SidebarGroup label="工作区" collapsible onOpenChange={onGroupToggle}>
                <SidebarItem label="任务" attention onClick={onSelect} />
                <SidebarItem label="归档" disabled onClick={onSelect} />
                <SidebarItem label="文档" href="#docs" />
              </SidebarGroup>
            </Sidebar>
          }
        >
          <PageHeader title="任务" filters={<span>内联筛选</span>} />
        </AppShell>,
      ),
    );

    expect(container.querySelector('[data-slot="app-shell-sidebar"]')).toBeNull();
    expect(container.textContent).not.toContain('内联筛选');

    const openDrawerButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="打开导航"]',
    );
    assert(openDrawerButton, 'Expected mobile navigation trigger');
    act(() => openDrawerButton.click());

    const sheet = document.querySelector('[data-slot="sheet"]');
    assert(sheet, 'Expected navigation sheet drawer');
    expect(sheet.querySelectorAll('header')).toHaveLength(1);

    const groupToggle = [...sheet.querySelectorAll<HTMLButtonElement>('button')].find(
      (button) => button.textContent === '工作区',
    );
    assert(groupToggle, 'Expected collapsible group toggle');
    act(() => groupToggle.click());
    expect(onGroupToggle).toHaveBeenCalledWith(false);
    act(() => groupToggle.click());
    expect(onGroupToggle).toHaveBeenCalledWith(true);

    const navItem = [...sheet.querySelectorAll<HTMLButtonElement>('button')].find((button) =>
      button.textContent?.includes('任务'),
    );
    assert(navItem, 'Expected nav item inside sheet');
    expect(navItem.getAttribute('aria-description')).toBe('需要关注');
    act(() => navItem.click());

    expect(onSelect).toHaveBeenCalledOnce();
    expect(document.querySelector('[data-slot="sheet"]')).toBeNull();
  });
});
