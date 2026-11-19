import { AlertDialog as Primitive } from 'radix-ui';
import { memo, type ReactElement } from 'react';
import { usePersistCallback } from '../hooks/use-persist-callback';
import { cn } from '../lib/cn';
import { Button } from './button';
import { modalBackdropStyle, modalSurfaceStyle } from './overlay-styles';
import { Spinner } from './spinner';

interface AlertDialogProps {
  trigger: ReactElement;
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
}

export const AlertDialog = memo(function AlertDialog({
  trigger,
  title,
  description,
  confirmLabel,
  cancelLabel = '取消',
  pendingLabel = '处理中…',
  variant = 'default',
  open,
  onOpenChange,
  onConfirm,
  busy = false,
  error,
}: AlertDialogProps) {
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

  return (
    <Primitive.Root open={open} onOpenChange={changeOpen}>
      <Primitive.Trigger asChild>{trigger}</Primitive.Trigger>
      <Primitive.Portal>
        <Primitive.Overlay className={modalBackdropStyle} />
        <Primitive.Content
          onEscapeKeyDown={preventDismiss}
          data-slot="alert-dialog"
          className={cn(
            modalSurfaceStyle,
            'top-1/2 left-1/2 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-xl p-5',
          )}
        >
          <Primitive.Title className="text-heading font-semibold">{title}</Primitive.Title>
          <Primitive.Description className="mt-2 text-body text-muted-foreground">
            {description}
          </Primitive.Description>
          {error && (
            <p role="alert" className="mt-3 text-label text-destructive">
              {error}
            </p>
          )}
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Primitive.Cancel asChild>
              <Button variant="outline" disabled={busy}>
                {cancelLabel}
              </Button>
            </Primitive.Cancel>
            <Button variant={variant} disabled={busy} aria-busy={busy} onClick={onConfirm}>
              {busy && <Spinner size="sm" />}
              {busy ? pendingLabel : confirmLabel}
            </Button>
          </div>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
});
