import { type ComponentProps, memo } from 'react';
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
  children,
  ...props
}: SidebarProps) {
  const { isMobile, open, openMobile, setOpenMobile, state, width } = useSidebar();
  const t = useTranslator(uiMessages);

  if (isMobile) {
    return (
      <Sheet open={openMobile} onOpenChange={setOpenMobile}>
        <SheetPopup
          side={side}
          showCloseButton={false}
          data-app-sidebar=""
          data-slot="sidebar"
          className="w-72 bg-sidebar p-0 text-sidebar-foreground"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>{t('sidebar')}</SheetTitle>
            <SheetDescription>{t('sidebarSheetDescription')}</SheetDescription>
          </SheetHeader>
          <div className="flex h-full w-full flex-col overflow-hidden">{children}</div>
        </SheetPopup>
      </Sheet>
    );
  }

  return (
    <aside
      data-app-sidebar=""
      data-slot="sidebar"
      data-state={state}
      data-side={side}
      style={{ width: open ? width : 0 }}
      aria-hidden={!open}
      className={cn(
        'relative flex h-full shrink-0 flex-col overflow-hidden bg-sidebar text-sidebar-foreground transition-[width] duration-150 ease-out motion-reduce:transition-none',
        open
          ? side === 'left'
            ? 'border-r border-sidebar-border'
            : 'border-l border-sidebar-border'
          : 'border-0',
        className,
      )}
      {...props}
    >
      <div className="flex h-full min-h-0 flex-col overflow-hidden" style={{ width }}>
        {children}
      </div>
    </aside>
  );
});
