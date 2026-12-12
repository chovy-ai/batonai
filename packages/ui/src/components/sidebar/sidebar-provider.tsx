import {
  type ComponentProps,
  type CSSProperties,
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useMediaQuery } from '../../hooks/use-media-query';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { announceSidebarVisibility } from '../../lib/accessibility-announcements';
import { cn } from '../../lib/cn';
import { SidebarContext, type SidebarContextValue } from './sidebar-context';
import { SidebarRestoreHandle } from './sidebar-restore-handle';
import { type SidebarKeyboardShortcuts, useSidebarShortcuts } from './use-sidebar-shortcuts';

export type { SidebarKeyboardShortcuts } from './use-sidebar-shortcuts';

const DEFAULT_SIDEBAR_WIDTH = 256;
const DEFAULT_MIN_WIDTH = 208;
const DEFAULT_MAX_WIDTH = 480;
const DEFAULT_MIN_MAIN_WIDTH = 640;

export interface SidebarProviderProps extends ComponentProps<'div'> {
  readonly defaultOpen?: boolean;
  readonly open?: boolean;
  readonly onOpenChange?: (open: boolean) => void;
  readonly defaultWidth?: number;
  readonly width?: number;
  readonly minWidth?: number;
  readonly maxWidth?: number;
  readonly minMainWidth?: number;
  readonly collapseOnResize?: boolean;
  readonly showRestoreHandle?: boolean;
  readonly controlsLeftInset?: string;
  readonly shortcuts?: SidebarKeyboardShortcuts;
  readonly onWidthChange?: (width: number) => void;
}

function moveFocusOutOfCollapsingSidebar(sidebar: HTMLElement | null): void {
  const active = typeof document === 'undefined' ? null : document.activeElement;
  if (!sidebar || !(active instanceof HTMLElement) || !sidebar.contains(active)) {
    return;
  }
  const trigger = document.querySelector<HTMLElement>('[data-slot="sidebar-trigger"]');
  if (trigger && !sidebar.contains(trigger)) {
    trigger.focus();
  } else {
    active.blur();
  }
}

export const SidebarProvider = memo(function SidebarProvider(props: SidebarProviderProps) {
  const {
    defaultOpen = true,
    open: openProp,
    onOpenChange,
    defaultWidth = DEFAULT_SIDEBAR_WIDTH,
    width: widthProp,
    minWidth = DEFAULT_MIN_WIDTH,
    maxWidth = DEFAULT_MAX_WIDTH,
    minMainWidth = DEFAULT_MIN_MAIN_WIDTH,
    collapseOnResize = true,
    showRestoreHandle = true,
    controlsLeftInset,
    shortcuts,
    onWidthChange,
    className,
    style,
    children,
    ...rest
  } = props;
  const isMobile = useMediaQuery('max-md');
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const [openMobile, setOpenMobile] = useState(false);
  const [uncontrolledWidth, setUncontrolledWidth] = useState(defaultWidth);
  const [viewportWidth, setViewportWidth] = useState<number | undefined>(() =>
    typeof window === 'undefined' ? undefined : window.innerWidth,
  );
  const sidebarRef = useRef<HTMLElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);

  useSidebarShortcuts(shortcuts);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    const handleResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const effectiveMaxWidth = useMemo(
    () =>
      viewportWidth === undefined
        ? maxWidth
        : Math.min(maxWidth, Math.max(minWidth, viewportWidth - minMainWidth)),
    [maxWidth, minMainWidth, minWidth, viewportWidth],
  );

  const open = openProp ?? uncontrolledOpen;
  const width = Math.max(
    minWidth,
    Math.min(effectiveMaxWidth, Math.round(widthProp ?? uncontrolledWidth)),
  );

  const setOpen = usePersistCallback((next: boolean) => {
    if (!next && open) {
      moveFocusOutOfCollapsingSidebar(sidebarRef.current);
    }
    if (openProp === undefined) {
      setUncontrolledOpen(next);
    }
    onOpenChange?.(next);
    announceSidebarVisibility(next);
  });

  const setWidth = usePersistCallback((next: number) => {
    const clamped = Math.max(minWidth, Math.min(effectiveMaxWidth, Math.round(next)));
    if (widthProp === undefined) {
      setUncontrolledWidth(clamped);
    }
    onWidthChange?.(clamped);
  });

  const resetWidth = usePersistCallback(() => setWidth(defaultWidth));
  const toggleSidebar = usePersistCallback(() => {
    if (isMobile) {
      setOpenMobile((prev) => !prev);
      return;
    }
    setOpen(!open);
  });

  const state: 'expanded' | 'collapsed' = open ? 'expanded' : 'collapsed';

  const contextValue = useMemo<SidebarContextValue>(
    () => ({
      open,
      setOpen,
      openMobile,
      setOpenMobile,
      isMobile,
      toggleSidebar,
      width,
      defaultWidth,
      minWidth,
      maxWidth: effectiveMaxWidth,
      setWidth,
      resetWidth,
      collapseOnResize,
      sidebarRef,
      innerRef,
      state,
    }),
    [
      open,
      openMobile,
      isMobile,
      width,
      defaultWidth,
      minWidth,
      effectiveMaxWidth,
      collapseOnResize,
      state,
    ],
  );

  const mergedStyle = useMemo<CSSProperties>(() => {
    const vars: Record<string, string> = {
      '--sidebar-width': `${width}px`,
      '--baton-workspace-titlebar-content-left':
        'calc(var(--baton-workspace-controls-left) + var(--baton-workspace-titlebar-control-size) + var(--baton-workspace-titlebar-control-gap))',
    };
    if (controlsLeftInset) {
      vars['--baton-workspace-controls-left'] = controlsLeftInset;
    }
    return { ...style, ...vars } as CSSProperties;
  }, [controlsLeftInset, style, width]);

  return (
    <SidebarContext.Provider value={contextValue}>
      <div
        data-slot="sidebar-wrapper"
        data-state={state}
        style={mergedStyle}
        className={cn(
          'group/sidebar-wrapper relative flex min-h-0 h-full w-full overflow-hidden bg-background text-foreground',
          className,
        )}
        {...rest}
      >
        {children}
        {showRestoreHandle ? <SidebarRestoreHandle /> : null}
      </div>
    </SidebarContext.Provider>
  );
});
