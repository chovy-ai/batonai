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
  const { isMobile, open, openMobile, toggleSidebar } = useSidebar();
  const t = useTranslator(uiMessages);
  const isOpen = isMobile ? openMobile : open;

  const handleClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    onClick?.(event);
    toggleSidebar();
  });

  const button = (
    <Button
      data-sidebar="trigger"
      data-slot="sidebar-trigger"
      variant="ghost"
      size="icon"
      aria-label={isOpen ? t('sidebarToggle') : t('sidebarShow')}
      aria-pressed={isOpen}
      onClick={handleClick}
      className={cn(
        'pointer-events-auto size-(--baton-workspace-titlebar-control-size)! [-webkit-app-region:no-drag]',
        className,
      )}
      {...props}
    >
      {isOpen ? <PanelLeftClose className="size-4" /> : <PanelLeft className="size-4" />}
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
      className={cn(
        'pointer-events-none absolute top-[var(--baton-workspace-controls-top)] left-[var(--baton-workspace-controls-left)] z-50 flex h-(--baton-workspace-topbar-height) items-center',
        isMobile && openMobile && 'hidden',
      )}
    >
      {trigger}
    </div>
  );
});
