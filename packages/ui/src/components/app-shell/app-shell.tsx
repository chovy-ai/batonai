import { memo, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { useContainerWidth } from '../../hooks/use-container-width';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { Sheet } from '../sheet/sheet';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import {
  AppShellContext,
  type AppShellContextValue,
  type TitleBarInset,
} from './app-shell-context';

const compactBreakpoint = 768;

export interface AppShellProps {
  sidebar: ReactNode;
  children: ReactNode;
  /** Accessible title for the navigation drawer on compact widths (< 768px). Default '导航'. */
  sidebarLabel?: string;
  /** Controlled sidebar open state for desktop widths (>= 768px). */
  sidebarOpen?: boolean;
  /** Uncontrolled initial sidebar open state on desktop widths. Default true. */
  defaultSidebarOpen?: boolean;
  /** Called when the user toggles the desktop sidebar. */
  onSidebarOpenChange?: (open: boolean) => void;
  /** Reserve safe space and drag region for macOS hiddenInset titlebar. Default 'none'. */
  titleBarInset?: TitleBarInset;
  /** 'viewport' fills dvh for full app windows; 'container' fills parent height (e.g. previews). Default 'viewport'. */
  height?: 'viewport' | 'container';
  /** Fallback width before ResizeObserver runs (useful for SSR/tests). Default 1280. */
  initialWidth?: number;
}

export const AppShell = memo(function AppShell({
  sidebar,
  children,
  sidebarLabel = '导航',
  sidebarOpen: controlledOpen,
  defaultSidebarOpen = true,
  onSidebarOpenChange,
  titleBarInset = 'none',
  height = 'viewport',
  initialWidth = 1280,
}: AppShellProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const width = useContainerWidth(rootRef, initialWidth);
  const isCompact = width < compactBreakpoint;

  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultSidebarOpen);
  const [mobileOpen, setMobileOpen] = useState(false);

  const desktopOpen = controlledOpen ?? uncontrolledOpen;

  useEffect(() => {
    if (!isCompact) {
      setMobileOpen(false);
    }
  }, [isCompact]);

  const setDesktopOpen = usePersistCallback((next: boolean) => {
    if (controlledOpen === undefined) {
      setUncontrolledOpen(next);
    }
    onSidebarOpenChange?.(next);
  });

  const toggleSidebar = usePersistCallback(() => {
    if (isCompact) {
      setMobileOpen((previous) => !previous);
      return;
    }
    setDesktopOpen(!desktopOpen);
  });

  const closeSidebar = usePersistCallback(() => {
    if (isCompact) {
      setMobileOpen(false);
      return;
    }
    setDesktopOpen(false);
  });

  const handleMobileOpenChange = usePersistCallback((next: boolean) => {
    setMobileOpen(next);
  });

  const sidebarVisible = !isCompact && desktopOpen;
  const needsTrafficLightInset = titleBarInset === 'mac' && !sidebarVisible;
  const flushMacPanel = !isCompact && !sidebarVisible && titleBarInset === 'mac';

  const contextValue = useMemo<AppShellContextValue>(
    () => ({
      shellWidth: width,
      isCompact,
      sidebarOpen: isCompact ? mobileOpen : desktopOpen,
      sidebarVisible,
      titleBarInset,
      needsTrafficLightInset,
      toggleSidebar,
      closeSidebar,
    }),
    [
      width,
      isCompact,
      mobileOpen,
      desktopOpen,
      sidebarVisible,
      titleBarInset,
      needsTrafficLightInset,
    ],
  );

  return (
    <TooltipProvider>
      <AppShellContext.Provider value={contextValue}>
        <div
          ref={rootRef}
          data-slot="app-shell"
          data-layout={isCompact ? 'compact' : 'wide'}
          data-titlebar={titleBarInset}
          className={cn(
            'flex min-h-0 w-full overflow-hidden bg-background text-foreground',
            height === 'viewport' ? 'h-dvh' : 'h-full',
          )}
        >
          {!isCompact && (
            <aside
              data-slot="app-shell-sidebar"
              data-collapsed={!desktopOpen || undefined}
              aria-label={sidebarLabel}
              aria-hidden={!desktopOpen || undefined}
              inert={!desktopOpen}
              className={cn(
                'flex h-full shrink-0 flex-col overflow-hidden bg-background motion-safe:transition-[width,opacity] motion-safe:duration-(--baton-duration-panel) motion-safe:ease-panel',
                desktopOpen ? 'w-(--baton-sidebar-width) opacity-100' : 'w-0 opacity-0',
              )}
            >
              <div className="flex h-full w-(--baton-sidebar-width) min-h-0 flex-col">
                {sidebar}
              </div>
            </aside>
          )}
          <div
            data-slot="app-shell-frame"
            className={cn(
              'flex min-h-0 min-w-0 flex-1 flex-col',
              !isCompact && !flushMacPanel && 'p-2',
              sidebarVisible && 'pl-0',
            )}
          >
            <div
              data-slot="app-shell-panel"
              className={cn(
                'relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-card text-card-foreground',
                !isCompact && !flushMacPanel && 'rounded-xl border border-border shadow-card',
              )}
            >
              {children}
            </div>
          </div>
          {isCompact && (
            <Sheet
              side="left"
              open={mobileOpen}
              onOpenChange={handleMobileOpenChange}
              title={sidebarLabel}
              padding="none"
              hideHeader
            >
              {sidebar}
            </Sheet>
          )}
        </div>
      </AppShellContext.Provider>
    </TooltipProvider>
  );
});
