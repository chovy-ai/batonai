import { type MouseEvent, memo, useId, useLayoutEffect, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { X } from '../../icons';
import { cn } from '../../lib/cn';
import { AlertDialog } from '../alert-dialog/alert-dialog';
import { Button } from '../button/button';
import { Dialog } from '../dialog/dialog';
import type { SettingsDialogProps } from './settings-dialog-types';
import { SettingsNavigation } from './settings-navigation';

export type { SettingsDialogProps, SettingsSectionLink } from './settings-dialog-types';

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
  navigationHeader,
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
  const requestClose = usePersistCallback(() => requestOpen(false));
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
        backdrop="settings"
        hideHeader
      >
        <div
          data-slot="settings-dialog"
          className="agent-config-surface flex min-h-0 flex-1 flex-col md:flex-row"
        >
          <SettingsNavigation
            label={resolvedTitle}
            groups={groups}
            section={section}
            onSelect={select}
            header={
              navigationHeader ?? (
                <div className="grid gap-1">
                  <strong className="truncate text-task-body">
                    {description ?? resolvedTitle}
                  </strong>
                  <span className="text-task-chip text-muted-foreground">{resolvedTitle}</span>
                </div>
              )
            }
            footer={t('settingsEscape')}
          />
          <section
            key={section}
            aria-labelledby={headingId}
            className={cn(
              'baton-scrollbar min-h-0 min-w-0 flex-1 overflow-auto overscroll-contain bg-card ring-shadow-left',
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
              <div
                className={cn(
                  'mx-auto w-full max-w-204 px-5 md:px-10',
                  contentWidth === 'full' ? 'py-6' : 'py-6.5',
                )}
              >
                <div
                  className={cn(
                    'flex min-h-6 flex-wrap items-center gap-x-3 gap-y-1 pr-8 text-title font-semibold',
                    contentWidth === 'full' ? 'mb-4' : 'mb-5',
                  )}
                >
                  <h2 id={headingId}>{heading}</h2>
                  {sectionStatus}
                </div>
                {children}
              </div>
            )}
          </section>
        </div>
        <div className="absolute top-4 right-4 rounded-md bg-hover">
          <Button variant="subtle" size="icon-sm" aria-label={t('close')} onClick={requestClose}>
            <X aria-hidden="true" />
          </Button>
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
