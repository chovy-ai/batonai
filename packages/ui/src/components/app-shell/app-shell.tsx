import { memo, type ReactNode, useMemo, useRef } from 'react';
import { useContainerWidth } from '../../hooks/use-container-width';
import { Terminal } from '../../icons';
import { cn } from '../../lib/cn';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import {
  AppShellContext,
  type AppShellContextValue,
  type TitleBarInset,
} from './app-shell-context';

const compactBreakpoint = 768;
const sidebarBreakpoint = 900;

export interface AppShellProps {
  /** Left navigation (`IconRail`), which shows labels when the window has room. */
  rail: ReactNode;
  /** Top tab strip (`TabBar`), placed after the window controls. */
  tabBar: ReactNode;
  /** The current tab's page, rendered in the workspace beside the rail. */
  children: ReactNode;
  /** Leave room for the macOS hiddenInset traffic lights at the top-left. Default 'none'. */
  titleBarInset?: TitleBarInset;
  /** 'viewport' fills dvh for full app windows; 'container' fills parent height (e.g. previews). Default 'viewport'. */
  height?: 'viewport' | 'container';
  /** Use 'div' when the shell is embedded inside an existing main landmark. */
  contentElement?: 'main' | 'div';
  /** Fallback width before ResizeObserver runs (useful for SSR/tests). Default 1280. */
  initialWidth?: number;
}

/**
 * App frame with a window drag region, responsive navigation and a full-height workspace.
 */
export const AppShell = memo(function AppShell({
  rail,
  tabBar,
  children,
  titleBarInset = 'none',
  height = 'viewport',
  contentElement: ContentElement = 'main',
  initialWidth = 1280,
}: AppShellProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const width = useContainerWidth(rootRef, initialWidth);
  const isCompact = width < compactBreakpoint;
  const sidebar = width >= sidebarBreakpoint;
  const inset = titleBarInset === 'mac' ? 'pl-(--baton-mac-traffic-light-width)' : 'pl-3';

  const contextValue = useMemo<AppShellContextValue>(
    () => ({ shellWidth: width, isCompact }),
    [width, isCompact],
  );

  return (
    <TooltipProvider>
      <AppShellContext.Provider value={contextValue}>
        <div
          ref={rootRef}
          data-slot="app-shell"
          data-layout={isCompact ? 'compact' : 'wide'}
          data-navigation={sidebar ? 'sidebar' : 'rail'}
          data-titlebar={titleBarInset}
          className={cn(
            'group/shell grid min-h-0 w-full grid-rows-[var(--baton-titlebar-height)_minmax(0,1fr)] overflow-hidden bg-background text-foreground',
            sidebar
              ? 'grid-cols-[var(--baton-sidebar-width)_minmax(0,1fr)]'
              : 'grid-cols-[var(--baton-rail-width)_minmax(0,1fr)]',
            height === 'viewport' ? 'h-dvh' : 'h-full',
          )}
        >
          <div
            data-slot="app-shell-titlebar"
            className={cn(
              'baton-drag-region relative z-10 col-span-2 min-w-0 border-b border-border',
              sidebar ? 'grid grid-cols-subgrid' : cn('flex items-stretch pr-2', inset),
            )}
          >
            {sidebar && (
              <div
                data-slot="app-shell-brand"
                className={cn(
                  'flex min-w-0 items-center gap-2 border-e border-border bg-sidebar pe-3 text-body font-semibold select-none',
                  inset,
                )}
              >
                <Terminal className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="truncate">BatonAI</span>
              </div>
            )}
            <div className={cn('flex min-w-0 items-stretch', sidebar ? 'ps-1 pe-2' : 'flex-1')}>
              {tabBar}
            </div>
          </div>
          <div
            data-slot="app-shell-rail"
            className="flex min-h-0 justify-center border-e border-border bg-sidebar"
          >
            {rail}
          </div>
          <ContentElement
            data-slot="app-shell-panel"
            className="relative flex min-h-0 min-w-0 flex-col overflow-hidden bg-background text-foreground"
          >
            {children}
          </ContentElement>
        </div>
      </AppShellContext.Provider>
    </TooltipProvider>
  );
});
