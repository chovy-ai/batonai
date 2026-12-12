import type { ToastObject } from '@base-ui/react/toast';
import { Toast } from '@base-ui/react/toast';
import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Check, CircleAlert, CircleCheck, Copy, Info, TriangleAlert, X } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { Spinner } from '../spinner/spinner';
import type { ScopedToastData } from './toast-store';

const TOAST_ICONS = {
  error: CircleAlert,
  info: Info,
  loading: Spinner,
  success: CircleCheck,
  warning: TriangleAlert,
} as const;

const TOAST_ICON_TONES: Record<keyof typeof TOAST_ICONS, string> = {
  error: 'text-destructive',
  info: 'text-info-foreground',
  loading: 'text-muted-foreground',
  success: 'text-success-foreground',
  warning: 'text-warning-foreground',
};

function resolveToastIcon(type: string | undefined) {
  if (!type || !(type in TOAST_ICONS)) {
    return null;
  }
  const key = type as keyof typeof TOAST_ICONS;
  return { Icon: TOAST_ICONS[key], tone: TOAST_ICON_TONES[key] };
}

interface ToastItemProps {
  readonly toast: ToastObject<ScopedToastData>;
}

export const ToastItem = memo(function ToastItem({ toast }: ToastItemProps) {
  const t = useTranslator(uiMessages);
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  const details = toast.data?.expandableDetails;
  const copyText = toast.data?.copyText;
  const iconInfo = resolveToastIcon(toast.type);

  const handleToggleDetails = usePersistCallback(() => {
    setExpanded((prev) => !prev);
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
      className="pointer-events-auto relative flex w-full flex-col gap-1.5 rounded-lg border bg-popover p-3 text-popover-foreground shadow-lg shadow-scrim/25 transition-all"
    >
      <div className="flex items-start gap-2.5">
        {iconInfo ? (
          <iconInfo.Icon aria-hidden className={cn('mt-0.5 size-4 shrink-0', iconInfo.tone)} />
        ) : null}
        <div className="min-w-0 flex-1 space-y-0.5">
          {toast.title ? (
            <Toast.Title className="text-sm font-medium leading-snug">{toast.title}</Toast.Title>
          ) : null}
          {toast.description ? (
            <Toast.Description className="text-xs leading-relaxed text-muted-foreground">
              {toast.description}
            </Toast.Description>
          ) : null}
        </div>
        <Toast.Close
          aria-label={t('toastDismiss')}
          className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <X className="size-3.5" />
        </Toast.Close>
      </div>
      {details || copyText ? (
        <div className="flex flex-wrap items-center gap-2 pl-6">
          {details ? (
            <Button variant="ghost" size="xs" onClick={handleToggleDetails}>
              {expanded ? t('hideDetails') : t('showDetails')}
            </Button>
          ) : null}
          {copyText ? (
            <Button variant="ghost" size="xs" onClick={handleCopy}>
              {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
              {copied ? t('toastErrorCopied') : t('toastCopyError')}
            </Button>
          ) : null}
        </div>
      ) : null}
      {details && expanded ? (
        <pre className="max-h-40 overflow-auto rounded-md border bg-muted/60 p-2 font-mono text-2xs text-foreground">
          {details}
        </pre>
      ) : null}
    </Toast.Root>
  );
});
