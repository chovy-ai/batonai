import { Toast } from '@base-ui/react/toast';
import { memo, type ReactNode } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from '../../icons';
import { cn } from '../../lib/cn';
import { usePortalContainer } from '../overlay-support/use-portal-container';
import { anchoredToastManager, type ScopedToastData } from './toast-store';

const ANCHORED_ICONS = {
  error: { Icon: CircleAlert, tone: 'text-destructive' },
  info: { Icon: Info, tone: 'text-info' },
  success: { Icon: CircleCheck, tone: 'text-success' },
  warning: { Icon: TriangleAlert, tone: 'text-warning' },
} as const;

const AnchoredToastList = memo(function AnchoredToastList() {
  const { toasts } = Toast.useToastManager<ScopedToastData>();
  const t = useTranslator(uiMessages);
  const portalContainer = usePortalContainer();

  return (
    <Toast.Portal container={portalContainer} data-slot="toast-portal-anchored">
      <Toast.Viewport
        aria-label={undefined}
        data-slot="toast-viewport-anchored"
        className="outline-none"
        role="none"
      >
        {toasts.map((toast) => {
          const isTooltip = toast.data?.tooltipStyle ?? !toast.description;
          const iconInfo =
            toast.type && toast.type in ANCHORED_ICONS
              ? ANCHORED_ICONS[toast.type as keyof typeof ANCHORED_ICONS]
              : null;

          return (
            <Toast.Positioner
              key={toast.id}
              toast={toast}
              sideOffset={toast.positionerProps?.sideOffset ?? 4}
              className="z-150 max-w-[min(--spacing(64),var(--available-width))]"
              data-slot="toast-positioner"
            >
              <Toast.Root
                toast={toast}
                data-slot="toast-popup"
                className={cn(
                  'dropdown-glass relative overflow-visible text-balance text-popover-foreground shadow-xl shadow-scrim/25 transition-[scale,opacity] data-ending-style:scale-98 data-starting-style:scale-98 data-ending-style:opacity-0 data-starting-style:opacity-0',
                  isTooltip ? 'rounded-md text-xs' : 'rounded-lg text-sm',
                )}
              >
                {isTooltip ? (
                  <Toast.Content className="pointer-events-auto flex items-center gap-1.5 px-2.5 py-1">
                    {iconInfo ? (
                      <iconInfo.Icon
                        aria-hidden
                        className={cn('size-3.5 shrink-0', iconInfo.tone)}
                      />
                    ) : null}
                    <Toast.Title data-slot="toast-title">{toast.title}</Toast.Title>
                  </Toast.Content>
                ) : (
                  <>
                    <div className="absolute -top-1.5 -right-1.5 z-20">
                      <Toast.Close
                        aria-label={t('toastDismiss')}
                        data-slot="toast-close"
                        className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border/60 bg-popover/92 text-muted-foreground shadow-sm outline-none backdrop-blur-sm transition-[color,background-color,box-shadow] hover:bg-popover hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                      >
                        <X className="size-3" strokeWidth={2.25} />
                      </Toast.Close>
                    </div>
                    <Toast.Content className="pointer-events-auto flex flex-col gap-0.5 py-2.5 pl-3 pr-5">
                      <div className="flex items-start gap-2">
                        {iconInfo ? (
                          <iconInfo.Icon
                            aria-hidden
                            className={cn('mt-0.5 size-4 shrink-0', iconInfo.tone)}
                          />
                        ) : null}
                        <Toast.Title
                          className="min-w-0 wrap-break-word font-medium leading-snug"
                          data-slot="toast-title"
                        >
                          {toast.title}
                        </Toast.Title>
                      </div>
                      <Toast.Description
                        className="min-w-0 select-text wrap-break-word text-xs leading-relaxed text-muted-foreground"
                        data-slot="toast-description"
                      >
                        {toast.description}
                      </Toast.Description>
                    </Toast.Content>
                  </>
                )}
              </Toast.Root>
            </Toast.Positioner>
          );
        })}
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
