import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import { memo, type ReactNode } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { X } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { DialogBackdrop } from '../dialog/dialog-backdrop';
import { DialogPortal } from '../dialog/dialog-portal';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';

export interface SettingsDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly rootLabel: string;
  readonly sectionLabel: string;
  readonly closeLabel: string;
  readonly closeTooltip?: string;
  readonly sidebar: ReactNode;
  readonly headerActions?: ReactNode;
  readonly children: ReactNode;
  readonly className?: string;
}

export const SettingsDialog = memo(function SettingsDialog({
  open,
  onOpenChange,
  rootLabel,
  sectionLabel,
  closeLabel,
  closeTooltip,
  sidebar,
  headerActions,
  children,
  className,
}: SettingsDialogProps) {
  const handleClose = usePersistCallback(() => {
    onOpenChange(false);
  });

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPortal>
        <DialogBackdrop className="z-50" />
        <DialogPrimitive.Viewport
          data-slot="settings-dialog-viewport"
          className="fixed inset-0 z-50 flex items-center justify-center [-webkit-app-region:no-drag] sm:p-6 lg:p-10"
        >
          <DialogPrimitive.Popup
            aria-label={rootLabel}
            data-slot="settings-dialog-popup"
            className={cn(
              'relative flex size-full min-h-0 min-w-0 overflow-hidden bg-background text-foreground outline-none',
              'transition-[opacity,scale] duration-150 ease-out data-starting-style:scale-[0.985] data-starting-style:opacity-0 data-ending-style:scale-[0.985] data-ending-style:opacity-0',
              'sm:max-h-[min(60rem,88dvh)] sm:max-w-[76rem] sm:rounded-2xl sm:border sm:border-border sm:shadow-2xl',
              className,
            )}
          >
            {sidebar}
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
              <header className="flex h-12 shrink-0 items-center gap-3 border-b border-border ps-5 pe-2">
                <nav aria-label={rootLabel} className="flex min-w-0 items-center gap-2 text-sm">
                  <span className="shrink-0 font-medium text-muted-foreground">{rootLabel}</span>
                  <span aria-hidden className="text-icon-muted">
                    /
                  </span>
                  <span className="truncate font-medium text-foreground">{sectionLabel}</span>
                </nav>
                <div className="ms-auto flex shrink-0 items-center gap-1">
                  {headerActions}
                  <SharedTooltipTrigger label={closeTooltip ?? closeLabel} side="bottom">
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={closeLabel}
                      onClick={handleClose}
                    >
                      <X className="size-4" />
                    </Button>
                  </SharedTooltipTrigger>
                </div>
              </header>
              <div
                data-slot="settings-dialog-body"
                className="min-h-0 flex-1 overflow-y-auto px-5 pt-6 pb-12 sm:px-6"
              >
                <div className="mx-auto flex w-full max-w-4xl flex-col gap-8">{children}</div>
              </div>
            </div>
          </DialogPrimitive.Popup>
        </DialogPrimitive.Viewport>
      </DialogPortal>
    </DialogPrimitive.Root>
  );
});
