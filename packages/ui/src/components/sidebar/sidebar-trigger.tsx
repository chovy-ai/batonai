import { type ComponentProps, type MouseEvent, memo, type ReactNode } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { PanelLeft, PanelLeftClose } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { useSidebar } from './sidebar-context';

export interface SidebarTriggerProps extends ComponentProps<typeof Button> {
  readonly floating?: boolean;
  readonly tooltipLabel?: ReactNode;
}

export const SidebarTrigger = memo(function SidebarTrigger({
  floating = false,
  tooltipLabel,
  className,
  onClick,
  ...props
}: SidebarTriggerProps) {
  const { open, toggleSidebar } = useSidebar();
  const t = useTranslator(uiMessages);

  const handleClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    onClick?.(event);
    toggleSidebar();
  });

  const button = (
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

  const trigger = tooltipLabel ? (
    <SharedTooltipTrigger label={tooltipLabel} side="bottom">
      {button}
    </SharedTooltipTrigger>
  ) : (
    button
  );

  if (!floating) {
    return trigger;
  }

  return (
    <div
      data-slot="sidebar-floating-trigger"
      className="absolute top-0 left-[var(--baton-workspace-controls-left)] z-50 flex h-(--baton-workspace-topbar-height) items-center [-webkit-app-region:no-drag]"
    >
      {trigger}
    </div>
  );
});
