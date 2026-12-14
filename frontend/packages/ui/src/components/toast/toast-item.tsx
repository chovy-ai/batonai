import type { ToastObject } from '@base-ui/react/toast';
import { Toast } from '@base-ui/react/toast';
import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Check, Copy, X } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { buttonVariants } from '../button/button-variants';
import { ToastDetailsSection } from './toast-details-section';
import { ToastLeadingIcon } from './toast-leading-icon';
import { hasVisibleToastAction, type ScopedToastData } from './toast-store';

const CORNER_ORB_CLASS = cn(
  'inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border/60 bg-popover/92 text-muted-foreground shadow-sm outline-none backdrop-blur-sm',
  'transition-[color,background-color,box-shadow] hover:bg-popover hover:text-foreground',
  'focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background',
);

function resolveCopyText(toast: ToastObject<ScopedToastData>): string | undefined {
  if (toast.data?.copyText) {
    return toast.data.copyText;
  }
  if (
    toast.type === 'error' &&
    typeof toast.description === 'string' &&
    !toast.data?.hideCopyButton
  ) {
    return toast.description;
  }
  return undefined;
}

interface ToastItemProps {
  readonly toast: ToastObject<ScopedToastData>;
}

export const ToastItem = memo(function ToastItem({ toast }: ToastItemProps) {
  const t = useTranslator(uiMessages);
  const [copied, setCopied] = useState(false);

  const details = toast.data?.expandableDetails;
  const copyText = resolveCopyText(toast);
  const hasAction = hasVisibleToastAction(toast.actionProps);
  const stackedActionLayout = hasAction && toast.data?.actionLayout === 'stacked-end';
  const actionVariant = toast.data?.actionVariant ?? 'default';

  const handleCloseClick = usePersistCallback(() => {
    toast.data?.onClose?.();
  });

  const handleCopy = usePersistCallback(async () => {
    if (!copyText || typeof navigator === 'undefined' || !navigator.clipboard) {
      return;
    }
    try {
      await navigator.clipboard.writeText(copyText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard write failures are non-fatal for notifications.
    }
  });

  return (
    <Toast.Root
      data-slot="toast-root"
      toast={toast}
      className="dropdown-glass pointer-events-auto relative flex w-full flex-col gap-1.5 overflow-visible rounded-lg py-3 pl-3.5 pr-3.5 text-popover-foreground shadow-xl shadow-scrim/25 transition-[transform,opacity] duration-200 ease-out motion-reduce:transition-none data-ending-style:scale-98 data-starting-style:scale-98 data-ending-style:opacity-0 data-starting-style:opacity-0"
    >
      <div className="absolute -top-1.5 -right-1.5 z-20">
        <Toast.Close
          aria-label={t('toastDismiss')}
          data-slot="toast-close"
          className={CORNER_ORB_CLASS}
          onClick={handleCloseClick}
        >
          <X className="size-3" strokeWidth={2.25} />
        </Toast.Close>
      </div>
      <Toast.Content
        className={cn(
          'flex min-h-0 min-w-0 gap-2 text-sm',
          stackedActionLayout ? 'flex-col' : 'items-center justify-between',
        )}
      >
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 pr-4">
          <div className="flex min-w-0 items-start gap-2">
            <ToastLeadingIcon toast={toast} />
            {toast.title ? (
              <Toast.Title
                className="min-w-0 wrap-break-word text-sm font-medium leading-snug"
                data-slot="toast-title"
              >
                {toast.title}
              </Toast.Title>
            ) : null}
          </div>
          {toast.description ? (
            <Toast.Description
              className="min-w-0 select-text wrap-break-word text-xs leading-relaxed text-muted-foreground"
              data-slot="toast-description"
            >
              {toast.description}
            </Toast.Description>
          ) : null}
        </div>
        {hasAction || copyText ? (
          <div
            className={cn(
              'flex items-center gap-1.5',
              stackedActionLayout ? 'w-full flex-wrap justify-end' : 'shrink-0',
            )}
          >
            {copyText ? (
              <Button
                variant="ghost-muted"
                size="icon-micro"
                className="[--control-icon-color:currentColor] rounded-md text-muted-foreground/80 hover:bg-transparent hover:text-muted-foreground"
                aria-label={copied ? t('toastErrorCopied') : t('toastCopyError')}
                onClick={handleCopy}
              >
                {copied ? <Check className="size-3 text-success" /> : <Copy className="size-3" />}
              </Button>
            ) : null}
            {hasAction ? (
              <Toast.Action
                className={cn(buttonVariants({ size: 'xs', variant: actionVariant }), 'shrink-0')}
                data-slot="toast-action"
              >
                {toast.actionProps?.children}
              </Toast.Action>
            ) : null}
          </div>
        ) : null}
      </Toast.Content>
      {details ? <ToastDetailsSection details={details} /> : null}
    </Toast.Root>
  );
});
