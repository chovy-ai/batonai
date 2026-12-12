import assert from 'node:assert/strict';
import { expect, it, vi } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { Sidebar } from './sidebar';
import { SidebarContent } from './sidebar-content';
import { SidebarFooter } from './sidebar-footer';
import { SidebarHeader } from './sidebar-header';
import { SidebarInset } from './sidebar-inset';
import { SidebarMenu } from './sidebar-menu';
import { SidebarMenuButton } from './sidebar-menu-button';
import { SidebarMenuItem } from './sidebar-menu-item';
import { SidebarProvider } from './sidebar-provider';
import { SidebarRail } from './sidebar-rail';
import { SidebarTrigger } from './sidebar-trigger';

it('renders controlled sidebar, toggles open state, and resets width on rail double-click', async () => {
  const onOpenChange = vi.fn();
  const onWidthChange = vi.fn();
  const { container } = await renderUi(
    <SidebarProvider
      open
      width={340}
      onOpenChange={onOpenChange}
      onWidthChange={onWidthChange}
      controlsLeftInset="84px"
    >
      <SidebarTrigger floating />
      <Sidebar>
        <SidebarHeader withControlsInset>头部</SidebarHeader>
        <SidebarContent>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton isActive>对话一</SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarContent>
        <SidebarFooter>状态</SidebarFooter>
        <SidebarRail />
      </Sidebar>
      <SidebarInset>主体</SidebarInset>
    </SidebarProvider>,
  );
  const sidebar = container.querySelector('[data-slot="sidebar"]');
  assert(sidebar);
  expect(sidebar.getAttribute('data-state')).toBe('expanded');
  expect(sidebar.className).toContain('surface-grain');

  const inset = container.querySelector('[data-slot="sidebar-inset"]');
  assert(inset);
  expect(inset.className).toContain('surface-grain');

  const rail = container.querySelector<HTMLButtonElement>('[data-slot="sidebar-rail"]');
  assert(rail);
  rail.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
  expect(onWidthChange).toHaveBeenCalledWith(256);

  const trigger = container.querySelector<HTMLButtonElement>('[data-slot="sidebar-trigger"]');
  assert(trigger);
  trigger.click();
  expect(onOpenChange).toHaveBeenCalledWith(false);
});

it('sets inert and mounts SidebarRestoreHandle when collapsed', async () => {
  const onOpenChange = vi.fn();
  const { container } = await renderUi(
    <SidebarProvider open={false} onOpenChange={onOpenChange}>
      <Sidebar>
        <SidebarContent>内容</SidebarContent>
      </Sidebar>
      <SidebarInset>主体</SidebarInset>
    </SidebarProvider>,
  );
  const sidebar = container.querySelector('[data-slot="sidebar"]');
  assert(sidebar);
  expect(sidebar.getAttribute('data-state')).toBe('collapsed');
  expect(sidebar.hasAttribute('inert')).toBe(true);

  const restore = container.querySelector<HTMLButtonElement>(
    '[data-slot="sidebar-restore-handle"]',
  );
  assert(restore);
  restore.click();
  expect(onOpenChange).toHaveBeenCalledWith(true);
});
