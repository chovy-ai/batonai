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
  /** Left icon navigation (`IconRail`), fixed at narrow rail width across all breakpoints. */
  rail: ReactNode;
  /** Top window chrome controls (`ShellTopBar`), placed after the window controls. */
  topBar?: ReactNode;
  /** @deprecated Prefer `topBar`. Optional legacy slot kept for stories still showing tabs. */
  tabBar?: ReactNode;
  /** The current page, rendered inside the elevated workspace sheet beside the rail. */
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
 * Unified recessed desktop shell with a drag-region top bar, fixed icon rail,
 * and an elevated hairline-bordered workspace sheet.
 */
export const AppShell = memo(function AppShell({
  rail,
  topBar,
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
  const inset = titleBarInset === 'mac' ? 'pl-(--baton-mac-traffic-light-width)' : 'pl-2.5';
  const bar = topBar ?? tabBar;

  const contextValue = useMemo<AppShellContextValue>(
    () => ({ shellWidth: width, isCompact, titleBarInset }),
    [width, isCompact, titleBarInset],
  );

  return (
    <TooltipProvider>
      <AppShellContext.Provider value={contextValue}>
        <div
          ref={rootRef}
          data-slot="app-shell"
          data-layout={isCompact ? 'compact' : 'wide'}
          data-navigation="rail"
          data-titlebar={titleBarInset}
          className={cn(
            'group/shell grid min-h-0 w-full grid-cols-[var(--baton-rail-width)_minmax(0,1fr)] grid-rows-[var(--baton-titlebar-height)_minmax(0,1fr)] overflow-hidden bg-shell text-foreground',
            height === 'viewport' ? 'h-dvh' : 'h-full',
          )}
        >
          <div
            data-slot="app-shell-titlebar"
            className={cn(
              'baton-drag-region relative z-20 col-span-2 flex min-w-0 items-center pe-(--baton-shell-gutter)',
              inset,
            )}
          >
            <div className="flex h-full min-w-0 flex-1 items-center">{bar}</div>
          </div>
          <div data-slot="app-shell-rail" className="flex min-h-0 justify-center">
            {rail}
          </div>
          <ContentElement
            data-slot="app-shell-panel"
            className="relative isolate me-(--baton-shell-gutter) mb-(--baton-shell-gutter) flex min-h-0 min-w-0 flex-col overflow-hidden rounded-(--baton-radius-sheet) bg-background text-foreground after:pointer-events-none after:absolute after:inset-0 after:z-10 after:rounded-(--baton-radius-sheet) after:ring-shadow-workspace forced-colors:border forced-colors:border-shell"
          >
            {children}
          </ContentElement>
        </div>
      </AppShellContext.Provider>
    </TooltipProvider>
  );
});
