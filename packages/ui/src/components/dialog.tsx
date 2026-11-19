import { Dialog as Primitive } from 'radix-ui';
import { type ComponentProps, memo, type ReactElement, type ReactNode } from 'react';
import { usePersistCallback } from '../hooks/use-persist-callback';
import { X } from '../icons';
import { cn } from '../lib/cn';
import { Button } from './button';
import { modalBackdropStyle, modalSurfaceStyle } from './overlay-styles';

export interface DialogProps extends Omit<ComponentProps<typeof Primitive.Root>, 'children'> {
  trigger: ReactElement;
  title: string;
  description?: string;
  footer?: ReactNode;
  children: ReactNode;
  busy?: boolean;
  placement?: 'center' | 'left' | 'right';
}

const placements = {
  center:
    'top-1/2 left-1/2 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-xl',
  left: 'inset-y-0 left-0 w-full max-w-sm',
  right: 'inset-y-0 right-0 w-full max-w-sm',
};

export const Dialog = memo(function Dialog({
  trigger,
  title,
  description,
  footer,
  children,
  busy = false,
  placement = 'center',
  onOpenChange,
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
      <Primitive.Trigger asChild>{trigger}</Primitive.Trigger>
      <Primitive.Portal>
        <Primitive.Overlay className={modalBackdropStyle} />
        <Primitive.Content
          {...descriptionProps}
          data-slot={placement === 'center' ? 'dialog' : 'sheet'}
          className={cn(modalSurfaceStyle, placements[placement])}
          onEscapeKeyDown={preventDismiss}
          onInteractOutside={preventDismiss}
        >
          <header className="flex shrink-0 items-start justify-between gap-3 px-5 pt-5 pr-14 pb-3">
            <div className="min-w-0">
              <Primitive.Title className="text-heading font-semibold">{title}</Primitive.Title>
              {description && (
                <Primitive.Description className="mt-1 text-label text-muted-foreground">
                  {description}
                </Primitive.Description>
              )}
            </div>
          </header>
          <div className="min-h-0 flex-1 overflow-auto px-5 py-2">{children}</div>
          {footer && (
            <footer className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-border px-5 py-3">
              {footer}
            </footer>
          )}
          <div className="absolute top-4 right-4">
            <Primitive.Close asChild>
              <Button variant="ghost" size="icon-xs" disabled={busy} aria-label="关闭">
                <X aria-hidden="true" />
              </Button>
            </Primitive.Close>
          </div>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
});
