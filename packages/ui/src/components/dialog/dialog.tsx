import { Dialog as Primitive } from 'radix-ui';
import { type ComponentProps, memo, type ReactElement, type ReactNode } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { X } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import {
  modalBackdropStyle,
  modalBodyStyle,
  modalFooterStyle,
  modalSurfaceStyle,
} from '../shared/overlay-styles';
import { layouts, placements } from './dialog-layout';

export interface DialogProps extends Omit<ComponentProps<typeof Primitive.Root>, 'children'> {
  trigger?: ReactElement;
  title: string;
  description?: string;
  footer?: ReactNode;
  children: ReactNode;
  busy?: boolean;
  placement?: 'center' | 'left' | 'right';
  width?:
    | 'default'
    | 'compact'
    | 'wide'
    | 'viewport'
    | 'settings'
    | 'avatar'
    | 'create-manual'
    | 'create-agent';
  backdrop?: 'default' | 'blur' | 'task' | 'settings';
  /** Body padding: 'none' removes modal body padding/scroll wrapper for custom layouts like drawers. */
  padding?: 'default' | 'none';
  /** Visually hide the default modal header (title remains accessible to screen readers). */
  hideHeader?: boolean;
  initialFocus?: 'first-control' | 'dialog';
  onOpenAutoFocus?: ComponentProps<typeof Primitive.Content>['onOpenAutoFocus'];
  onCloseAutoFocus?: ComponentProps<typeof Primitive.Content>['onCloseAutoFocus'];
}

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
  initialFocus = 'first-control',
  onOpenAutoFocus,
  onCloseAutoFocus,
  ...props
}: DialogProps) {
  const t = useTranslator(uiMessages);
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
  const focus = usePersistCallback((event: Event) => {
    onOpenAutoFocus?.(event);
    if (
      initialFocus === 'dialog' &&
      !event.defaultPrevented &&
      event.target instanceof HTMLElement
    ) {
      event.preventDefault();
      event.target.focus({ preventScroll: true });
    }
  });
  const layout = layouts[width];
  const descriptionProps = description ? {} : { 'aria-describedby': undefined };

  return (
    <Primitive.Root {...props} onOpenChange={changeOpen}>
      {trigger && <Primitive.Trigger asChild>{trigger}</Primitive.Trigger>}
      <Primitive.Portal>
        <Primitive.Overlay
          className={cn(
            modalBackdropStyle,
            backdrop === 'settings' && 'bg-(--baton-agent-scrim) backdrop-blur-none',
            backdrop === 'task' &&
              'top-(--baton-titlebar-height) left-(--baton-rail-width) right-(--baton-shell-gutter) bottom-(--baton-shell-gutter) rounded-(--baton-radius-sheet) bg-(--baton-task-modal-scrim) backdrop-blur-none',
            placement !== 'center' && backdrop !== 'blur' && 'bg-scrim backdrop-blur-none',
          )}
        />
        <Primitive.Content
          {...descriptionProps}
          data-slot={placement === 'center' ? 'dialog' : 'sheet'}
          className={cn(
            modalSurfaceStyle,
            backdrop === 'settings' && 'agent-config-surface shadow-agent-settings',
            backdrop === 'task' && 'task-board-surface',
            placements[placement],
            placement === 'center' && layout.surface,
            backdrop === 'task' &&
              placement === 'center' &&
              'left-(--baton-task-modal-center-x) top-(--baton-task-modal-center-y)',
          )}
          onOpenAutoFocus={focus}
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
            <header
              className={cn('flex shrink-0 items-start justify-between gap-3 pr-14', layout.header)}
            >
              <div className="min-w-0">
                <Primitive.Title className={cn('font-medium', layout.title)}>
                  {title}
                </Primitive.Title>
                {description && (
                  <Primitive.Description
                    className={cn('mt-1 text-muted-foreground', layout.description)}
                  >
                    {description}
                  </Primitive.Description>
                )}
              </div>
            </header>
          )}
          <div
            className={
              padding === 'none'
                ? 'flex min-h-0 flex-1 flex-col overflow-hidden'
                : cn(modalBodyStyle, layout.body)
            }
          >
            {children}
          </div>
          {footer && <footer className={cn(modalFooterStyle, layout.footer)}>{footer}</footer>}
          {!hideHeader && (
            <div className={cn('absolute', layout.close)}>
              <Primitive.Close asChild>
                <Button variant="ghost" size="icon-sm" disabled={busy} aria-label={t('close')}>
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
