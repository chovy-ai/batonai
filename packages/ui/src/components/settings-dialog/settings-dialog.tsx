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
  children: ReactNode;
}

export const SettingsDialog = memo(function SettingsDialog({
  open,
  onOpenChange,
  trigger,
  title = '设置',
  description,
  groups,
  section,
  onSectionChange,
  dirty = false,
  onDiscard,
  contentWidth = 'standard',
  children,
}: SettingsDialogProps) {
  const headingId = useId();
  const opener = useRef<HTMLElement | null>(null);
  const [pending, setPending] = useState<{ from: string; to: string | null }>();
  const transition = open && pending?.from === section ? pending : undefined;
  useLayoutEffect(() => {
    if (!open) {
      setPending(undefined);
    }
  }, [open]);
  const current = groups.flatMap((group) => group.sections).find((item) => item.id === section);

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
  const cancel = usePersistCallback((nextOpen: boolean) => {
    if (!nextOpen) {
      setPending(undefined);
    }
  });
  const discard = usePersistCallback(() => {
    setPending(undefined);
    if (!transition) {
      return;
    }
    if (dirty) {
      onDiscard?.();
    }
    if (transition.to === null) {
      onOpenChange(false);
    } else {
      onSectionChange(transition.to);
    }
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

  return (
    <>
      <Dialog
        title={title}
        description={description}
        open={open}
        onOpenChange={requestOpen}
        onOpenAutoFocus={rememberFocus}
        onCloseAutoFocus={restoreFocus}
        trigger={trigger}
        width="settings"
        padding="none"
      >
        <div
          data-slot="settings-dialog"
          className="flex min-h-0 flex-1 flex-col border-t border-border sm:flex-row"
        >
          <nav
            aria-label={title}
            className="baton-scrollbar flex max-h-32 shrink-0 gap-2 overflow-auto border-b border-border bg-background p-2 sm:block sm:max-h-none sm:w-48 sm:border-r sm:border-b-0 sm:p-3"
          >
            {groups.map((group) => (
              <div key={group.id} className="shrink-0 sm:mb-4">
                <p className="px-2 py-1 text-caption font-medium text-muted-foreground">
                  {group.label}
                </p>
                <ul className="flex gap-0.5 sm:flex-col">
                  {group.sections.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        data-section={item.id}
                        aria-current={section === item.id ? 'true' : undefined}
                        onClick={select}
                        className="flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-label whitespace-nowrap hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring aria-current:bg-selection aria-current:font-medium"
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
              'baton-scrollbar min-h-0 min-w-0 flex-1 overflow-auto overscroll-contain',
              contentWidth === 'split' && 'flex flex-col',
            )}
          >
            {contentWidth === 'split' ? (
              <>
                <h2 id={headingId} className="sr-only">
                  {current?.label ?? title}
                </h2>
                {children}
              </>
            ) : (
              <div
                className={cn(
                  'mx-auto w-full p-5 sm:p-6',
                  contentWidth === 'standard' ? 'max-w-3xl' : 'max-w-5xl',
                )}
              >
                <h2 id={headingId} className="mb-4 text-section font-semibold">
                  {current?.label ?? title}
                </h2>
                {children}
              </div>
            )}
          </section>
        </div>
      </Dialog>
      <AlertDialog
        open={Boolean(transition)}
        onOpenChange={cancel}
        title="丢弃未保存的改动？"
        description="离开后，本次改动将丢失。"
        confirmLabel="丢弃"
        variant="destructive"
        onConfirm={discard}
      />
    </>
  );
});
