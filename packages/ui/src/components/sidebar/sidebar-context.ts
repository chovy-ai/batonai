import { createContext, type RefObject, useContext } from 'react';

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
  readonly state: 'expanded' | 'collapsed';
}

export const SidebarContext = createContext<SidebarContextValue | null>(null);

export function useSidebar(): SidebarContextValue {
  const ctx = useContext(SidebarContext);
  if (!ctx) {
    throw new Error('useSidebar must be used within a SidebarProvider.');
  }
  return ctx;
}
