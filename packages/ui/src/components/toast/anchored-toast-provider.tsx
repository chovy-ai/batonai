import { Toast } from '@base-ui/react/toast';
import { memo, type ReactNode } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { anchoredToastManager, type ScopedToastData } from './toast-store';

const AnchoredToastList = memo(function AnchoredToastList() {
  const { toasts } = Toast.useToastManager<ScopedToastData>();
  const t = useTranslator(uiMessages);

  return (
    <Toast.Portal>
      <Toast.Viewport aria-label={t('toastRegion')} className="fixed z-150">
        {toasts.map((toast) => (
          <Toast.Positioner key={toast.id} toast={toast} sideOffset={6}>
            <Toast.Root
              toast={toast}
              className="rounded-md border bg-popover px-2.5 py-1 text-xs text-popover-foreground shadow-md shadow-scrim/25"
            >
              <Toast.Title>{toast.title}</Toast.Title>
            </Toast.Root>
          </Toast.Positioner>
        ))}
      </Toast.Viewport>
    </Toast.Portal>
  );
});

export const AnchoredToastProvider = memo(function AnchoredToastProvider({
  children,
}: {
  readonly children: ReactNode;
}) {
  return (
    <Toast.Provider toastManager={anchoredToastManager}>
      {children}
      <AnchoredToastList />
    </Toast.Provider>
  );
});
