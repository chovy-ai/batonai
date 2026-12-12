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
import {
  buildSidebarTitlebarStyle,
  DEFAULT_SIDEBAR_MAX_WIDTH,
  DEFAULT_SIDEBAR_MIN_MAIN_WIDTH,
  DEFAULT_SIDEBAR_MIN_WIDTH,
  DEFAULT_SIDEBAR_WIDTH,
  moveFocusOutOfCollapsingSidebar,
  resolveSidebarState,
  SidebarContext,
  type SidebarContextValue,
} from './sidebar-context';
import { SidebarRestoreHandle } from './sidebar-restore-handle';
import { type SidebarKeyboardShortcuts, useSidebarShortcuts } from './use-sidebar-shortcuts';

export type { SidebarKeyboardShortcuts } from './use-sidebar-shortcuts';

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

export const SidebarProvider = memo(function SidebarProvider(props: SidebarProviderProps) {
  const {
    defaultOpen = true,
    open: openProp,
    onOpenChange,
    defaultWidth = DEFAULT_SIDEBAR_WIDTH,
    width: widthProp,
    minWidth = DEFAULT_SIDEBAR_MIN_WIDTH,
    maxWidth = DEFAULT_SIDEBAR_MAX_WIDTH,
    minMainWidth = DEFAULT_SIDEBAR_MIN_MAIN_WIDTH,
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
  const wrapperRef = useRef<HTMLDivElement | null>(null);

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
      moveFocusOutOfCollapsingSidebar(sidebarRef.current, wrapperRef.current);
    }
    if (openProp === undefined) {
      setUncontrolledOpen(next);
    }
    onOpenChange?.(next);
    if (!isMobile) {
      announceSidebarVisibility(next);
    }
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

  const state = resolveSidebarState({ isMobile, open, openMobile });

  const titlebarStyle = useMemo(
    () => buildSidebarTitlebarStyle(controlsLeftInset),
    [controlsLeftInset],
  );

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
      wrapperRef,
      titlebarStyle,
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
      titlebarStyle,
      state,
    ],
  );

  const mergedStyle = useMemo<CSSProperties>(
    () => ({ ...style, '--sidebar-width': `${width}px`, ...titlebarStyle }) as CSSProperties,
    [style, titlebarStyle, width],
  );

  return (
    <SidebarContext.Provider value={contextValue}>
      <div
        ref={wrapperRef}
        data-slot="sidebar-wrapper"
        data-state={state}
        data-sidebar-state={state}
        style={mergedStyle}
        className={cn(
          'group/sidebar-wrapper relative flex h-full min-h-0 w-full overflow-hidden bg-background text-foreground',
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
