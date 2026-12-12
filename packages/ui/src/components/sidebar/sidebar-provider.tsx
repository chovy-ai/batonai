import { type ComponentProps, type CSSProperties, memo, useMemo, useState } from 'react';
import { useMediaQuery } from '../../hooks/use-media-query';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { announceSidebarVisibility } from '../../lib/accessibility-announcements';
import { cn } from '../../lib/cn';
import { SidebarContext, type SidebarContextValue } from './sidebar-context';

const DEFAULT_SIDEBAR_WIDTH = 256;
const DEFAULT_MIN_WIDTH = 208;
const DEFAULT_MAX_WIDTH = 420;

export interface SidebarProviderProps extends ComponentProps<'div'> {
  readonly defaultOpen?: boolean;
  readonly open?: boolean;
  readonly onOpenChange?: (open: boolean) => void;
  readonly defaultWidth?: number;
  readonly width?: number;
  readonly minWidth?: number;
  readonly maxWidth?: number;
  readonly onWidthChange?: (width: number) => void;
}

export const SidebarProvider = memo(function SidebarProvider({
  defaultOpen = true,
  open: openProp,
  onOpenChange,
  defaultWidth = DEFAULT_SIDEBAR_WIDTH,
  width: widthProp,
  minWidth = DEFAULT_MIN_WIDTH,
  maxWidth = DEFAULT_MAX_WIDTH,
  onWidthChange,
  className,
  style,
  children,
  ...props
}: SidebarProviderProps) {
  const isMobile = useMediaQuery('max-md');
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const [openMobile, setOpenMobile] = useState(false);
  const [uncontrolledWidth, setUncontrolledWidth] = useState(defaultWidth);

  const open = openProp ?? uncontrolledOpen;
  const width = widthProp ?? uncontrolledWidth;

  const setOpen = usePersistCallback((next: boolean) => {
    if (openProp === undefined) {
      setUncontrolledOpen(next);
    }
    onOpenChange?.(next);
    announceSidebarVisibility(next);
  });

  const setWidth = usePersistCallback((next: number) => {
    const clamped = Math.max(minWidth, Math.min(maxWidth, Math.round(next)));
    if (widthProp === undefined) {
      setUncontrolledWidth(clamped);
    }
    onWidthChange?.(clamped);
  });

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
      minWidth,
      maxWidth,
      setWidth,
      state,
    }),
    [open, openMobile, isMobile, width, minWidth, maxWidth, state],
  );

  const mergedStyle = useMemo<CSSProperties>(
    () => ({
      ...style,
      ['--sidebar-width' as string]: `${width}px`,
    }),
    [style, width],
  );

  return (
    <SidebarContext.Provider value={contextValue}>
      <div
        data-slot="sidebar-wrapper"
        data-state={state}
        style={mergedStyle}
        className={cn(
          'group/sidebar-wrapper flex min-h-0 h-full w-full overflow-hidden bg-background text-foreground',
          className,
        )}
        {...props}
      >
        {children}
      </div>
    </SidebarContext.Provider>
  );
});
