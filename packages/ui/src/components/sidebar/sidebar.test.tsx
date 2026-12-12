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
import { SidebarTrigger } from './sidebar-trigger';

it('renders controlled sidebar and toggles open state via SidebarTrigger', async () => {
  const onOpenChange = vi.fn();
  const { container } = await renderUi(
    <SidebarProvider open onOpenChange={onOpenChange}>
      <Sidebar>
        <SidebarHeader>头部</SidebarHeader>
        <SidebarContent>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton isActive>对话一</SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarContent>
        <SidebarFooter>状态</SidebarFooter>
      </Sidebar>
      <SidebarInset>
        <SidebarTrigger />
      </SidebarInset>
    </SidebarProvider>,
  );
  const sidebar = container.querySelector('[data-slot="sidebar"]');
  assert(sidebar);
  expect(sidebar.getAttribute('data-state')).toBe('expanded');
  const trigger = container.querySelector<HTMLButtonElement>('[data-slot="sidebar-trigger"]');
  assert(trigger);
  trigger.click();
  expect(onOpenChange).toHaveBeenCalledWith(false);
});
