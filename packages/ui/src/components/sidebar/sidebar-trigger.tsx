import { type ComponentProps, type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { PanelLeft, PanelLeftClose } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { useSidebar } from './sidebar-context';

export const SidebarTrigger = memo(function SidebarTrigger({
  className,
  onClick,
  ...props
}: ComponentProps<typeof Button>) {
  const { open, toggleSidebar } = useSidebar();
  const t = useTranslator(uiMessages);

  const handleClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    onClick?.(event);
    toggleSidebar();
  });

  return (
    <Button
      data-slot="sidebar-trigger"
      variant="ghost"
      size="icon-sm"
      aria-label={open ? t('sidebarToggle') : t('sidebarShow')}
      onClick={handleClick}
      className={cn('size-7', className)}
      {...props}
    >
      {open ? <PanelLeftClose className="size-4" /> : <PanelLeft className="size-4" />}
    </Button>
  );
});
