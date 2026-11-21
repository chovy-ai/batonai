import { memo, type ReactNode, useMemo, useRef } from 'react';
import { useContainerWidth } from '../../hooks/use-container-width';
import { cn } from '../../lib/cn';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import {
  AppShellContext,
  type AppShellContextValue,
  type TitleBarInset,
} from './app-shell-context';

const compactBreakpoint = 768;

export interface AppShellProps {
  /** Fixed left icon rail (`IconRail`). Always shown, never collapses. */
  rail: ReactNode;
  /** Top tab strip (`TabBar`), placed in the 40px top bar after the window controls. */
  tabBar: ReactNode;
  /** The current tab's page, rendered inside the rounded content card. */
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
 * App frame: a 40px top bar that doubles as the window drag region, a fixed icon rail
 * on the left, and a rounded content card. The active tab merges into the card's top
 * border, so the top bar paints above the card, which tucks 1px under it.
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
          data-titlebar={titleBarInset}
          className={cn(
            'grid min-h-0 w-full grid-cols-[var(--baton-rail-width)_minmax(0,1fr)] grid-rows-[var(--baton-titlebar-height)_minmax(0,1fr)] overflow-hidden bg-background text-foreground',
            height === 'viewport' ? 'h-dvh' : 'h-full',
          )}
        >
          <div
            data-slot="app-shell-titlebar"
            className={cn(
              'baton-drag-region relative z-10 col-span-2 flex min-w-0 items-stretch pr-2',
              titleBarInset === 'mac' ? 'pl-(--baton-mac-traffic-light-width)' : 'pl-2',
            )}
          >
            {tabBar}
          </div>
          <div data-slot="app-shell-rail" className="flex min-h-0 justify-center">
            {rail}
          </div>
          <ContentElement
            data-slot="app-shell-panel"
            className="relative -mt-px mr-2 mb-2 flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-card"
          >
            {children}
          </ContentElement>
        </div>
      </AppShellContext.Provider>
    </TooltipProvider>
  );
});
