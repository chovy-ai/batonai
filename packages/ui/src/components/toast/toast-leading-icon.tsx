import type { ToastObject } from '@base-ui/react/toast';
import { memo } from 'react';
import { CircleAlert, CircleCheck, Info, TriangleAlert } from '../../icons';
import { cn } from '../../lib/cn';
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
  info: 'text-info',
  loading: 'text-muted-foreground opacity-80',
  success: 'text-success',
  warning: 'text-warning',
};

function resolveToastIcon(type: string | undefined) {
  if (!type || !(type in TOAST_ICONS)) {
    return null;
  }
  const key = type as keyof typeof TOAST_ICONS;
  return { Icon: TOAST_ICONS[key], tone: TOAST_ICON_TONES[key] };
}

export const ToastLeadingIcon = memo(function ToastLeadingIcon({
  toast,
}: {
  readonly toast: ToastObject<ScopedToastData>;
}) {
  if (toast.data?.leadingIcon) {
    return (
      <div className="flex h-lh w-4 shrink-0 items-center justify-center" data-slot="toast-icon">
        {toast.data.leadingIcon}
      </div>
    );
  }
  const iconInfo = resolveToastIcon(toast.type);
  if (!iconInfo) {
    return null;
  }
  return (
    <div className="flex h-lh w-4 shrink-0 items-center justify-center" data-slot="toast-icon">
      <iconInfo.Icon aria-hidden className={cn('size-4 shrink-0', iconInfo.tone)} />
    </div>
  );
});
