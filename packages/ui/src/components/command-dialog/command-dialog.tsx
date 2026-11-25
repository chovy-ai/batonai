import { Dialog as Primitive } from 'radix-ui';
import { memo, type ReactElement, type ReactNode, useEffect, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { cn } from '../../lib/cn';
import { Command, type CommandOption } from '../command/command';
import { Kbd } from '../kbd/kbd';
import {
  centeredModalStyle,
  modalBackdropStyle,
  modalSurfaceStyle,
} from '../shared/overlay-styles';

const navigationKeys = ['ArrowUp', 'ArrowDown'] as const;

export interface CommandDialogProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Allows controlled callers without a trigger to restore focus when closing. */
  onCloseAutoFocus?: (event: Event) => void;
  trigger?: ReactElement;
  /** Accessible dialog title (visually hidden). Default '命令面板'. */
  title?: string;
  /** Optional accessible dialog description (visually hidden). */
  description?: string;
  options: readonly CommandOption[];
  onSelect: (value: string) => void;
  placeholder?: string;
  emptyText?: string;
  selectedValue?: string;
  searchValue?: string;
  onSearchChange?: (search: string) => void;
  shouldFilter?: boolean;
  loading?: boolean;
  loadingText?: string;
  /** Automatically close the dialog after selecting an option. Default true. */
  closeOnSelect?: boolean;
  /** Bind global ⌘K / Ctrl+K shortcut to toggle the dialog. Default true. */
  shortcut?: boolean;
  /** Optional trailing content rendered in the footer bar (for example, a load-more action). */
  footer?: ReactNode;
}

export const CommandDialog = memo(function CommandDialog({
  open: controlledOpen,
  defaultOpen = false,
  onOpenChange,
  onCloseAutoFocus,
  trigger,
  title,
  description,
  options,
  onSelect,
  placeholder,
  emptyText,
  selectedValue,
  searchValue,
  onSearchChange,
  shouldFilter,
  loading,
  loadingText,
  closeOnSelect = true,
  shortcut = true,
  footer,
}: CommandDialogProps) {
  const t = useTranslator(uiMessages);
  const resolvedTitle = title ?? t('commandDialogTitle');
  const resolvedPlaceholder = placeholder ?? t('commandDialogPlaceholder');
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const open = controlledOpen ?? uncontrolledOpen;

  const setOpen = usePersistCallback((next: boolean) => {
    if (controlledOpen === undefined) {
      setUncontrolledOpen(next);
    }
    onOpenChange?.(next);
  });

  const handleSelect = usePersistCallback((value: string) => {
    onSelect(value);
    if (closeOnSelect) {
      setOpen(false);
    }
  });

  useEffect(() => {
    if (!shortcut) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        !event.shiftKey &&
        !event.repeat &&
        !event.isComposing &&
        event.key.toLowerCase() === 'k'
      ) {
        event.preventDefault();
        setOpen(!open);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shortcut, open]);

  const descriptionProps = description ? {} : { 'aria-describedby': undefined };

  return (
    <Primitive.Root open={open} onOpenChange={setOpen}>
      {trigger && <Primitive.Trigger asChild>{trigger}</Primitive.Trigger>}
      <Primitive.Portal>
        <Primitive.Overlay
          data-slot="command-dialog-overlay"
          className={cn(modalBackdropStyle, 'bg-(--baton-command-scrim)')}
        />
        <Primitive.Content
          {...descriptionProps}
          onCloseAutoFocus={onCloseAutoFocus}
          data-slot="command-dialog"
          className={cn(
            modalSurfaceStyle,
            centeredModalStyle,
            'top-[10dvh] max-h-[calc(90dvh-1rem)] max-w-xl translate-y-0 shadow-command',
            '[&_[data-slot=command-search]]:border-b-0 [&_[data-slot=command-search]]:bg-transparent [&_[data-slot=command-search]]:px-4',
            '[&_[cmdk-input]]:h-11 [&_[cmdk-input]]:text-section',
            '[&_[cmdk-list]]:min-h-0 [&_[cmdk-list]]:max-h-96 [&_[cmdk-list]]:px-2 [&_[cmdk-list]]:pt-0 [&_[cmdk-list]]:pb-2',
          )}
        >
          <Primitive.Title className="sr-only">{resolvedTitle}</Primitive.Title>
          {description && (
            <Primitive.Description className="sr-only">{description}</Primitive.Description>
          )}
          <Command
            label={resolvedTitle}
            options={options}
            onSelect={handleSelect}
            placeholder={resolvedPlaceholder}
            emptyText={emptyText}
            selectedValue={selectedValue}
            searchValue={searchValue}
            onSearchChange={onSearchChange}
            shouldFilter={shouldFilter}
            loading={loading}
            loadingText={loadingText}
            autoFocus
          />
          <footer className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-divider px-4 py-2 text-caption text-muted-foreground">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="flex items-center gap-1">
                <Kbd keys={navigationKeys} /> {t('commandDialogNavigate')}
              </span>
              <span className="flex items-center gap-1">
                <Kbd>Enter</Kbd> {t('commandDialogSelect')}
              </span>
              <span className="flex items-center gap-1">
                <Kbd>Esc</Kbd> {t('close')}
              </span>
            </div>
            {footer && <div className="flex shrink-0 items-center gap-2">{footer}</div>}
          </footer>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
});
