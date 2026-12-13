import assert from 'node:assert/strict';
import { act } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { StandalonePage } from '../standalone-page/standalone-page';
import { StandalonePageHeader } from '../standalone-page/standalone-page-header';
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

const originalMatchMedia = window.matchMedia;

afterEach(() => {
  window.matchMedia = originalMatchMedia;
});

function mockMatchMedia(matchesQuery: (query: string) => boolean) {
  window.matchMedia = vi.fn((query: string) => ({
    matches: matchesQuery(query),
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })) as typeof window.matchMedia;
}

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

  const activeButton = container.querySelector('[data-slot="sidebar-menu-button"]');
  assert(activeButton);
  expect(activeButton.getAttribute('data-active')).toBe('true');

  const rail = container.querySelector<HTMLButtonElement>('[data-slot="sidebar-rail"]');
  assert(rail);
  expect(rail.tabIndex).toBe(-1);
  rail.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
  expect(onWidthChange).toHaveBeenCalledWith(256);

  const trigger = container.querySelector<HTMLButtonElement>('[data-slot="sidebar-trigger"]');
  assert(trigger);
  expect(trigger.getAttribute('aria-pressed')).toBe('true');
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
  expect(restore.tabIndex).toBe(-1);
  restore.click();
  expect(onOpenChange).toHaveBeenCalledWith(true);
});

it('resolves mobile state from openMobile and hides floating trigger when drawer opens', async () => {
  mockMatchMedia((query) => query.includes('max-width: 767px'));
  const { container } = await renderUi(
    <SidebarProvider open controlsLeftInset="84px">
      <SidebarTrigger floating />
      <Sidebar>
        <SidebarHeader withControlsInset>头部</SidebarHeader>
        <SidebarContent>抽屉内容</SidebarContent>
      </Sidebar>
      <SidebarInset>主体</SidebarInset>
    </SidebarProvider>,
  );

  const wrapper = container.querySelector('[data-slot="sidebar-wrapper"]');
  assert(wrapper);
  expect(wrapper.getAttribute('data-state')).toBe('collapsed');

  const floatingWrap = container.querySelector('[data-slot="sidebar-floating-trigger"]');
  assert(floatingWrap);
  expect(floatingWrap.className).not.toContain('hidden');

  const floatingTrigger = floatingWrap.querySelector<HTMLButtonElement>(
    '[data-slot="sidebar-trigger"]',
  );
  assert(floatingTrigger);
  expect(floatingTrigger.getAttribute('aria-pressed')).toBe('false');

  await act(async () => {
    floatingTrigger.click();
  });

  expect(wrapper.getAttribute('data-state')).toBe('expanded');
  expect(floatingWrap.className).toContain('hidden');

  const mobileSheet = document.body.querySelector('[data-mobile="true"][data-slot="sidebar"]');
  assert(mobileSheet);
  const inlineTrigger = mobileSheet.querySelector<HTMLButtonElement>(
    '[data-slot="sidebar-header"] [data-slot="sidebar-trigger"]',
  );
  assert(inlineTrigger);
  expect(inlineTrigger.getAttribute('aria-pressed')).toBe('true');
});

it('handles Mod+[ and Mod+] without hijacking macOS Alt+ArrowLeft in editable inputs', async () => {
  const onNavigateBack = vi.fn();
  const onNavigateForward = vi.fn();
  const { container } = await renderUi(
    <SidebarProvider
      shortcuts={{
        isMac: true,
        onNavigateBack,
        onNavigateForward,
      }}
    >
      <input data-testid="editor" />
    </SidebarProvider>,
  );

  const input = container.querySelector<HTMLInputElement>('input');
  assert(input);
  input.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'ArrowLeft', altKey: true, bubbles: true }),
  );
  expect(onNavigateBack).not.toHaveBeenCalled();

  window.dispatchEvent(new KeyboardEvent('keydown', { key: '[', metaKey: true, bubbles: true }));
  expect(onNavigateBack).toHaveBeenCalledTimes(1);

  window.dispatchEvent(new KeyboardEvent('keydown', { key: ']', metaKey: true, bubbles: true }));
  expect(onNavigateForward).toHaveBeenCalledTimes(1);
});

it('renders StandalonePage with optional drag region and StandalonePageHeader metadata', async () => {
  const { container } = await renderUi(
    <StandalonePage withDragRegion>
      <StandalonePageHeader
        brand="BatonAI"
        context="初始化任务"
        title="启动失败"
        description="请检查日志。"
      />
    </StandalonePage>,
  );
  expect(container.querySelector('[data-slot="standalone-page-drag-region"]')).not.toBeNull();
  expect(
    container.querySelector('[data-slot="standalone-page-header-meta"]')?.textContent,
  ).toContain('BatonAI');
  expect(container.querySelector('h1')?.textContent).toBe('启动失败');
});
