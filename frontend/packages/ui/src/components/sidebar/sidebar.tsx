import { type ComponentProps, memo, useMemo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { cn } from '../../lib/cn';
import { Sheet } from '../sheet/sheet';
import { SheetDescription } from '../sheet/sheet-description';
import { SheetHeader } from '../sheet/sheet-header';
import { SheetPopup } from '../sheet/sheet-popup';
import { SheetTitle } from '../sheet/sheet-title';
import { useSidebar } from './sidebar-context';

export interface SidebarProps extends ComponentProps<'aside'> {
  readonly side?: 'left' | 'right';
}

export const Sidebar = memo(function Sidebar({
  side = 'left',
  className,
  style,
  children,
  ...props
}: SidebarProps) {
  const {
    isMobile,
    open,
    openMobile,
    setOpenMobile,
    state,
    width,
    sidebarRef,
    innerRef,
    titlebarStyle,
  } = useSidebar();
  const t = useTranslator(uiMessages);

  const asideStyle = useMemo(() => ({ ...style, width: open ? width : 0 }), [open, style, width]);
  const innerStyle = useMemo(() => ({ width }), [width]);
  const sheetPopupStyle = useMemo(
    () => (style ? { ...titlebarStyle, ...style } : titlebarStyle),
    [style, titlebarStyle],
  );

  if (isMobile) {
    return (
      <Sheet open={openMobile} onOpenChange={setOpenMobile}>
        <SheetPopup
          keepMounted
          side={side}
          showCloseButton={false}
          data-app-sidebar=""
          data-mobile="true"
          data-sidebar="sidebar"
          data-slot="sidebar"
          style={sheetPopupStyle}
          className={cn(
            'surface-grain w-72 max-w-[calc(100vw-var(--spacing)*3)] bg-sidebar p-0 text-sidebar-foreground',
            className,
          )}
        >
          <SheetHeader className="sr-only">
            <SheetTitle>{props['aria-label'] ?? t('sidebar')}</SheetTitle>
            <SheetDescription>{t('sidebarSheetDescription')}</SheetDescription>
          </SheetHeader>
          <div
            className={cn(
              'flex h-full w-full flex-col overflow-hidden pt-safe pb-safe',
              side === 'left' ? 'pl-safe' : 'pr-safe',
            )}
          >
            {children}
          </div>
        </SheetPopup>
      </Sheet>
    );
  }

  return (
    <aside
      ref={sidebarRef}
      data-app-sidebar=""
      data-sidebar="sidebar"
      data-slot="sidebar"
      data-state={state}
      data-side={side}
      style={asideStyle}
      aria-hidden={!open}
      inert={!open || undefined}
      className={cn(
        'surface-grain relative flex h-full shrink-0 flex-col bg-sidebar text-sidebar-foreground transition-[width] duration-150 ease-out motion-reduce:transition-none',
        open
          ? side === 'left'
            ? 'border-r border-sidebar-border'
            : 'border-l border-sidebar-border'
          : 'overflow-hidden border-0',
        className,
      )}
      {...props}
    >
      <div
        ref={innerRef}
        data-slot="sidebar-inner"
        className="relative flex h-full min-h-0 flex-col"
        style={innerStyle}
      >
        {children}
      </div>
    </aside>
  );
});
