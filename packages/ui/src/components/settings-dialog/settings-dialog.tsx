import {
  type MouseEvent,
  memo,
  type ReactElement,
  type ReactNode,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { cn } from '../../lib/cn';
import { AlertDialog } from '../alert-dialog/alert-dialog';
import { Dialog } from '../dialog/dialog';

export interface SettingsSectionLink {
  id: string;
  label: string;
  icon?: ReactNode;
}

export interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger?: ReactElement;
  title?: string;
  description?: string;
  groups: readonly { id: string; label: string; sections: readonly SettingsSectionLink[] }[];
  section: string;
  onSectionChange: (section: string) => void;
  dirty?: boolean;
  onDiscard?: () => void;
  contentWidth?: 'standard' | 'full' | 'split';
  sectionStatus?: ReactNode;
  children: ReactNode;
}

export const SettingsDialog = memo(function SettingsDialog({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  groups,
  section,
  onSectionChange,
  dirty = false,
  onDiscard,
  contentWidth = 'standard',
  sectionStatus,
  children,
}: SettingsDialogProps) {
  const t = useTranslator(uiMessages);
  const resolvedTitle = title ?? t('settingsTitle');
  const headingId = useId();
  const opener = useRef<HTMLElement | null>(null);
  const [pending, setPending] = useState<{ from: string; to: string | null }>();
  const transition = open && pending?.from === section ? pending : undefined;
  useLayoutEffect(() => {
    if (!open) {
      setPending(undefined);
    }
  }, [open]);
  const heading =
    groups.flatMap((g) => g.sections).find((item) => item.id === section)?.label ?? resolvedTitle;
  const requestOpen = usePersistCallback((nextOpen: boolean) => {
    if (!nextOpen && dirty) {
      setPending({ from: section, to: null });
      return;
    }
    setPending(undefined);
    onOpenChange(nextOpen);
  });
  const select = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const target = event.currentTarget.dataset.section;
    if (!target || target === section) {
      return;
    }
    if (dirty) {
      setPending({ from: section, to: target });
    } else {
      onSectionChange(target);
    }
  });
  const cancel = usePersistCallback(() => setPending(undefined));
  const discard = usePersistCallback(() => {
    setPending(undefined);
    if (!transition) {
      return;
    }
    if (dirty) {
      onDiscard?.();
    }
    transition.to === null ? onOpenChange(false) : onSectionChange(transition.to);
  });
  const rememberFocus = usePersistCallback(() => {
    if (!trigger && document.activeElement instanceof HTMLElement) {
      opener.current = document.activeElement;
    }
  });
  const restoreFocus = usePersistCallback((event: Event) => {
    if (!trigger && opener.current?.isConnected) {
      event.preventDefault();
      opener.current.focus({ preventScroll: true });
    }
  });
  const widthClass = contentWidth === 'standard' ? 'max-w-3xl' : 'max-w-5xl';

  return (
    <>
      <Dialog
        title={resolvedTitle}
        description={description}
        open={open}
        onOpenChange={requestOpen}
        onOpenAutoFocus={rememberFocus}
        onCloseAutoFocus={restoreFocus}
        trigger={trigger}
        width="settings"
        initialFocus="dialog"
        padding="none"
        backdrop="blur"
      >
        <div
          data-slot="settings-dialog"
          className="flex min-h-0 flex-1 flex-col border-t border-border md:flex-row"
        >
          <nav
            aria-label={resolvedTitle}
            className="baton-scrollbar flex max-h-32 shrink-0 gap-2 overflow-auto border-b border-border bg-sidebar px-3 py-2 md:block md:max-h-none md:w-48 md:border-r md:border-b-0 md:py-3"
          >
            {groups.map((group) => (
              <div key={group.id} className="shrink-0 md:mb-4">
                <p className="hidden px-2.5 pb-1 text-micro font-medium md:block text-muted-foreground">
                  {group.label}
                </p>
                <ul className="flex gap-0.5 md:flex-col">
                  {group.sections.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        data-section={item.id}
                        aria-current={section === item.id ? 'true' : undefined}
                        onClick={select}
                        className="flex h-8 w-full items-center gap-2 rounded-md px-2.5 text-left text-body whitespace-nowrap text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring aria-current:bg-selection aria-current:font-medium aria-current:text-foreground aria-current:hover:bg-selection-hover"
                      >
                        {item.icon}
                        {item.label}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
          <section
            key={section}
            aria-labelledby={headingId}
            className={cn(
              'baton-scrollbar min-h-0 min-w-0 flex-1 overflow-auto overscroll-contain bg-card',
              contentWidth === 'split' && 'flex flex-col',
            )}
          >
            {contentWidth === 'split' ? (
              <>
                <h2 id={headingId} className="sr-only">
                  {heading}
                </h2>
                {children}
              </>
            ) : (
              <div className={cn('mx-auto w-full p-5 sm:p-6', widthClass)}>
                <div className="mb-6 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-section font-medium">
                  <h2 id={headingId}>{heading}</h2>
                  {sectionStatus}
                </div>
                {children}
              </div>
            )}
          </section>
        </div>
      </Dialog>
      <AlertDialog
        open={Boolean(transition)}
        onOpenChange={cancel}
        title={t('settingsDiscardTitle')}
        description={t('settingsDiscardDescription')}
        confirmLabel={t('discard')}
        variant="destructive"
        onConfirm={discard}
      />
    </>
  );
});
