import { Dialog as Primitive } from 'radix-ui';
import { type ComponentProps, memo, type ReactElement, type ReactNode } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { X } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import {
  centeredModalStyle,
  modalBackdropStyle,
  modalBodyStyle,
  modalFooterStyle,
  modalSurfaceStyle,
} from '../shared/overlay-styles';

export interface DialogProps extends Omit<ComponentProps<typeof Primitive.Root>, 'children'> {
  trigger?: ReactElement;
  title: string;
  description?: string;
  footer?: ReactNode;
  children: ReactNode;
  busy?: boolean;
  placement?: 'center' | 'left' | 'right';
  width?: 'default' | 'wide' | 'viewport' | 'settings';
  backdrop?: 'default' | 'blur';
  /** Body padding: 'none' removes modal body padding/scroll wrapper for custom layouts like drawers. */
  padding?: 'default' | 'none';
  /** Visually hide the default modal header (title remains accessible to screen readers). */
  hideHeader?: boolean;
  onOpenAutoFocus?: ComponentProps<typeof Primitive.Content>['onOpenAutoFocus'];
  onCloseAutoFocus?: ComponentProps<typeof Primitive.Content>['onCloseAutoFocus'];
}

const placements = {
  center: centeredModalStyle,
  left: 'inset-y-0 left-0 w-full max-w-sm motion-safe:animate-[baton-sheet-in-left_var(--baton-duration-panel)_var(--baton-ease-panel)]',
  right:
    'inset-y-0 right-0 w-full max-w-sm motion-safe:animate-[baton-sheet-in-right_var(--baton-duration-panel)_var(--baton-ease-panel)]',
};

export const Dialog = memo(function Dialog({
  trigger,
  title,
  description,
  footer,
  children,
  busy = false,
  placement = 'center',
  width = 'default',
  backdrop = 'default',
  padding = 'default',
  hideHeader = false,
  onOpenChange,
  onOpenAutoFocus,
  onCloseAutoFocus,
  ...props
}: DialogProps) {
  const changeOpen = usePersistCallback((open: boolean) => {
    if (open || !busy) {
      onOpenChange?.(open);
    }
  });
  const preventDismiss = usePersistCallback((event: Event) => {
    if (busy) {
      event.preventDefault();
    }
  });
  const descriptionProps = description ? {} : { 'aria-describedby': undefined };

  return (
    <Primitive.Root {...props} onOpenChange={changeOpen}>
      {trigger && <Primitive.Trigger asChild>{trigger}</Primitive.Trigger>}
      <Primitive.Portal>
        <Primitive.Overlay
          className={cn(modalBackdropStyle, backdrop === 'blur' && 'bg-scrim/25 backdrop-blur-sm')}
        />
        <Primitive.Content
          {...descriptionProps}
          data-slot={placement === 'center' ? 'dialog' : 'sheet'}
          className={cn(
            modalSurfaceStyle,
            placements[placement],
            placement === 'center' && width === 'wide' && 'max-w-2xl',
            placement === 'center' && width === 'viewport' && 'max-w-none',
            placement === 'center' &&
              width === 'settings' &&
              'h-(--baton-settings-dialog-height) max-h-(--baton-settings-dialog-max-height) max-w-5xl',
          )}
          onOpenAutoFocus={onOpenAutoFocus}
          onCloseAutoFocus={onCloseAutoFocus}
          onEscapeKeyDown={preventDismiss}
          onInteractOutside={preventDismiss}
        >
          {hideHeader ? (
            <>
              <Primitive.Title className="sr-only">{title}</Primitive.Title>
              {description && (
                <Primitive.Description className="sr-only">{description}</Primitive.Description>
              )}
            </>
          ) : (
            <header className="flex shrink-0 items-start justify-between gap-3 px-5 pt-5 pr-14 pb-3">
              <div className="min-w-0">
                <Primitive.Title className="text-heading font-medium">{title}</Primitive.Title>
                {description && (
                  <Primitive.Description className="mt-1 text-label text-muted-foreground">
                    {description}
                  </Primitive.Description>
                )}
              </div>
            </header>
          )}
          <div
            className={
              padding === 'none' ? 'flex min-h-0 flex-1 flex-col overflow-hidden' : modalBodyStyle
            }
          >
            {children}
          </div>
          {footer && <footer className={modalFooterStyle}>{footer}</footer>}
          {!hideHeader && (
            <div className="absolute top-4 right-4">
              <Primitive.Close asChild>
                <Button variant="ghost" size="icon-xs" disabled={busy} aria-label="关闭">
                  <X aria-hidden="true" />
                </Button>
              </Primitive.Close>
            </div>
          )}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
});
