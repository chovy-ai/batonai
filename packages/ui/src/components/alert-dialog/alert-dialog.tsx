import { AlertDialog as Primitive } from 'radix-ui';
import { memo, type ReactElement, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import {
  centeredModalStyle,
  modalBackdropStyle,
  modalBodyStyle,
  modalFooterStyle,
  modalSurfaceStyle,
  modalTitleStyle,
} from '../shared/overlay-styles';
import { Spinner } from '../spinner/spinner';

interface AlertDialogProps {
  trigger?: ReactElement;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  pendingLabel?: string;
  variant?: 'default' | 'destructive';
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  busy?: boolean;
  error?: string;
  onCloseAutoFocus?: (event: Event) => void;
}

export const AlertDialog = memo(function AlertDialog({
  trigger,
  title,
  description,
  confirmLabel,
  cancelLabel,
  pendingLabel,
  variant = 'default',
  open,
  onOpenChange,
  onConfirm,
  busy = false,
  error,
  onCloseAutoFocus,
}: AlertDialogProps) {
  const t = useTranslator(uiMessages);
  const resolvedCancelLabel = cancelLabel ?? t('cancel');
  const resolvedPendingLabel = pendingLabel ?? t('processing');
  const openerRef = useRef<HTMLElement | null>(null);
  const changeOpen = usePersistCallback((nextOpen: boolean) => {
    if (!busy || nextOpen) {
      onOpenChange(nextOpen);
    }
  });
  const preventDismiss = usePersistCallback((event: KeyboardEvent) => {
    if (busy) {
      event.preventDefault();
    }
  });

  const rememberFocus = usePersistCallback(() => {
    if (!trigger && document.activeElement instanceof HTMLElement) {
      openerRef.current = document.activeElement;
    }
  });
  const restoreFocus = usePersistCallback((event: Event) => {
    onCloseAutoFocus?.(event);
    const opener = openerRef.current;
    if (!event.defaultPrevented && !trigger && opener?.isConnected) {
      event.preventDefault();
      opener.focus({ preventScroll: true });
    }
  });

  return (
    <Primitive.Root open={open} onOpenChange={changeOpen}>
      {trigger && <Primitive.Trigger asChild>{trigger}</Primitive.Trigger>}
      <Primitive.Portal>
        <Primitive.Overlay className={modalBackdropStyle} />
        <Primitive.Content
          onEscapeKeyDown={preventDismiss}
          onOpenAutoFocus={rememberFocus}
          onCloseAutoFocus={restoreFocus}
          data-slot="alert-dialog"
          className={cn(modalSurfaceStyle, centeredModalStyle)}
        >
          <header className="shrink-0 px-5 pt-5 pb-3">
            <Primitive.Title className={modalTitleStyle}>{title}</Primitive.Title>
          </header>
          <div className={modalBodyStyle}>
            <Primitive.Description className="text-body text-muted-foreground">
              {description}
            </Primitive.Description>
            {error && (
              <p role="alert" className="mt-3 text-label text-destructive">
                {error}
              </p>
            )}
          </div>
          <footer className={modalFooterStyle}>
            <Primitive.Cancel asChild>
              <Button variant="ghost" disabled={busy}>
                {resolvedCancelLabel}
              </Button>
            </Primitive.Cancel>
            <Button variant={variant} disabled={busy} aria-busy={busy} onClick={onConfirm}>
              {busy && <Spinner size="sm" />}
              {busy ? resolvedPendingLabel : confirmLabel}
            </Button>
          </footer>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
});
