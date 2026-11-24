import assert from 'node:assert/strict';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DetailLayout } from '../detail-layout/detail-layout';
import { IconRail } from '../icon-rail/icon-rail';
import { IconRailItem } from '../icon-rail/icon-rail-item';
import { PageHeader } from '../page-header/page-header';
import { TabBar } from '../tab-bar/tab-bar';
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

const noop = () => {};

function renderShell(width: number, titleBarInset: 'none' | 'mac' = 'none') {
  act(() =>
    root.render(
      <AppShell
        titleBarInset={titleBarInset}
        initialWidth={width}
        rail={
          <IconRail footer={<IconRailItem label="设置" icon={<span />} />}>
            <IconRailItem label="对话" icon={<span />} active />
          </IconRail>
        }
        tabBar={
          <TabBar
            tabs={[{ id: 'chat', title: '对话' }]}
            activeId="chat"
            onSelect={noop}
            onClose={noop}
            onCloseOthers={noop}
          />
        }
      >
        <PageHeader title="对话" filters={<span>内联筛选</span>} />
      </AppShell>,
    ),
  );
}

describe('AppShell', () => {
  it('puts the tab bar in a drag-region top bar with the macOS traffic-light inset', () => {
    renderShell(1280, 'mac');

    const titlebar = container.querySelector('[data-slot="app-shell-titlebar"]');
    assert(titlebar, 'Expected the top bar');
    expect(titlebar.className).toContain('baton-drag-region');
    expect(titlebar.querySelector('[data-slot="app-shell-brand"]')?.className).toContain(
      'pl-(--baton-mac-traffic-light-width)',
    );
    expect(titlebar.querySelector('[role="tablist"]')).not.toBeNull();

    const rail = container.querySelector('[data-slot="app-shell-rail"]');
    expect(rail?.querySelector('nav[aria-label="功能入口"]')).not.toBeNull();

    const pageHeader = container.querySelector('[data-slot="page-header"] header');
    assert(pageHeader, 'Expected page header');
    expect(pageHeader.className).not.toContain('baton-drag-region');
  });

  it('keeps the rail visible and hides inline header filters under 768px', () => {
    renderShell(390);

    const shell = container.querySelector('[data-slot="app-shell"]');
    expect(shell?.getAttribute('data-layout')).toBe('compact');
    expect(shell?.getAttribute('data-navigation')).toBe('rail');
    expect(container.querySelector('[data-slot="icon-rail"]')).not.toBeNull();
    expect(container.textContent).not.toContain('内联筛选');

    const titlebar = container.querySelector('[data-slot="app-shell-titlebar"]');
    expect(titlebar?.className).not.toContain('pl-(--baton-mac-traffic-light-width)');
  });

  it('uses shell width so DetailLayout stays wide in a 1280px AppShell', () => {
    act(() =>
      root.render(
        <AppShell initialWidth={1280} rail={<IconRail>{null}</IconRail>} tabBar={null}>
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
});
