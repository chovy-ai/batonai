import { type CSSProperties, createContext, type RefObject, useContext } from 'react';

export const DEFAULT_SIDEBAR_WIDTH = 256;
export const DEFAULT_SIDEBAR_MIN_WIDTH = 208;
export const DEFAULT_SIDEBAR_MAX_WIDTH = 480;
export const DEFAULT_SIDEBAR_MIN_MAIN_WIDTH = 640;

export function buildSidebarTitlebarStyle(controlsLeftInset?: string): CSSProperties {
  const vars: Record<string, string> = {
    '--baton-workspace-titlebar-content-left':
      'calc(var(--baton-workspace-controls-left) + var(--baton-workspace-titlebar-control-size) + var(--baton-workspace-titlebar-control-gap))',
  };
  if (controlsLeftInset) {
    vars['--baton-workspace-controls-left'] = controlsLeftInset;
  }
  return vars as CSSProperties;
}

export type SidebarState = 'expanded' | 'collapsed';

export function resolveSidebarState(input: {
  readonly isMobile: boolean;
  readonly open: boolean;
  readonly openMobile: boolean;
}): SidebarState {
  return (input.isMobile ? input.openMobile : input.open) ? 'expanded' : 'collapsed';
}

export function moveFocusOutOfCollapsingSidebar(
  sidebar: HTMLElement | null,
  wrapper: HTMLElement | null,
): void {
  const active = typeof document === 'undefined' ? null : document.activeElement;
  if (!sidebar || !(active instanceof HTMLElement) || !sidebar.contains(active)) {
    return;
  }
  const root: ParentNode = wrapper ?? document;
  const trigger = Array.from(
    root.querySelectorAll<HTMLElement>('[data-slot="sidebar-trigger"]'),
  ).find((element) => !sidebar.contains(element));
  if (trigger) {
    trigger.focus({ preventScroll: true });
  } else {
    active.blur();
  }
}

export interface SidebarContextValue {
  readonly open: boolean;
  readonly setOpen: (open: boolean) => void;
  readonly openMobile: boolean;
  readonly setOpenMobile: (open: boolean) => void;
  readonly isMobile: boolean;
  readonly toggleSidebar: () => void;
  readonly width: number;
  readonly defaultWidth: number;
  readonly minWidth: number;
  readonly maxWidth: number;
  readonly setWidth: (width: number) => void;
  readonly resetWidth: () => void;
  readonly collapseOnResize: boolean;
  readonly sidebarRef: RefObject<HTMLElement | null>;
  readonly innerRef: RefObject<HTMLDivElement | null>;
  readonly wrapperRef: RefObject<HTMLDivElement | null>;
  readonly titlebarStyle: CSSProperties;
  readonly state: SidebarState;
}

export const SidebarContext = createContext<SidebarContextValue | null>(null);

export function useSidebarOptional(): SidebarContextValue | null {
  return useContext(SidebarContext);
}

export function useSidebar(): SidebarContextValue {
  const ctx = useContext(SidebarContext);
  if (!ctx) {
    throw new Error('useSidebar must be used within a SidebarProvider.');
  }
  return ctx;
}
