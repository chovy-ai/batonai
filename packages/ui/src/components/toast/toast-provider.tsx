import { Toast } from '@base-ui/react/toast';
import { memo, type ReactNode } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { cn } from '../../lib/cn';
import { ToastItem } from './toast-item';
import { type ScopedToastData, shouldHideToastForScope, toastManager } from './toast-store';

export type ToastPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export interface ToastProviderProps {
  readonly children: ReactNode;
  readonly position?: ToastPosition;
  readonly activeScopeKey?: string;
}

const POSITION_CLASSES: Record<ToastPosition, string> = {
  'top-left': 'top-4 left-4 items-start',
  'top-center': 'top-4 left-1/2 -translate-x-1/2 items-center',
  'top-right': 'top-4 right-4 items-end',
  'bottom-left': 'bottom-4 left-4 items-start',
  'bottom-center': 'bottom-4 left-1/2 -translate-x-1/2 items-center',
  'bottom-right': 'bottom-4 right-4 items-end',
};

const ToastViewportList = memo(function ToastViewportList({
  position,
  activeScopeKey,
}: {
  readonly position: ToastPosition;
  readonly activeScopeKey?: string;
}) {
  const { toasts } = Toast.useToastManager<ScopedToastData>();
  const t = useTranslator(uiMessages);
  const visible = toasts.filter(
    (item) => !shouldHideToastForScope(item.data?.scopeKey, activeScopeKey),
  );

  return (
    <Toast.Portal>
      <Toast.Viewport
        aria-label={t('toastRegion')}
        data-slot="toast-viewport"
        className={cn(
          'pointer-events-none fixed z-140 flex w-96 max-w-[calc(100vw-2rem)] flex-col gap-2',
          POSITION_CLASSES[position],
        )}
      >
        {visible.map((toast) => (
          <ToastItem key={toast.id} toast={toast} />
        ))}
      </Toast.Viewport>
    </Toast.Portal>
  );
});

export const ToastProvider = memo(function ToastProvider({
  children,
  position = 'top-right',
  activeScopeKey,
}: ToastProviderProps) {
  return (
    <Toast.Provider toastManager={toastManager}>
      {children}
      <ToastViewportList position={position} activeScopeKey={activeScopeKey} />
    </Toast.Provider>
  );
});
