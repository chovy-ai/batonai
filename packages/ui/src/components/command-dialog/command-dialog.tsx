import { Dialog as Primitive } from 'radix-ui';
import { memo, type ReactElement, type ReactNode, useEffect, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { cn } from '../../lib/cn';
import { Command, type CommandProps } from '../command/command';
import { Kbd } from '../kbd/kbd';
import {
  centeredModalStyle,
  modalBackdropStyle,
  modalSurfaceStyle,
} from '../shared/overlay-styles';

const navigationKeys = ['ArrowUp', 'ArrowDown'] as const;

type ForwardedCommandProps = Pick<
  CommandProps,
  | 'options'
  | 'onSelect'
  | 'placeholder'
  | 'emptyText'
  | 'emptyContent'
  | 'selectedValue'
  | 'searchValue'
  | 'onSearchChange'
  | 'shouldFilter'
  | 'loading'
  | 'loadingText'
  | 'onBack'
  | 'backLabel'
  | 'listFooter'
  | 'shortcutVariant'
  | 'iconAlign'
>;

export interface CommandDialogProps extends ForwardedCommandProps {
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
  /** Footer surface treatment: 'transparent' shares the dialog canvas, 'subtle' adds a tinted footer band. Default 'transparent'. */
  footerSurface?: 'transparent' | 'subtle';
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
  onSelect,
  placeholder,
  onBack,
  backLabel,
  footerSurface = 'transparent',
  closeOnSelect = true,
  shortcut = true,
  footer,
  ...commandProps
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
            'top-[12dvh] max-h-[calc(88dvh-1rem)] max-w-(--baton-width-command-dialog) translate-y-0 rounded-(--baton-radius-command) bg-command-surface shadow-command after:pointer-events-none after:absolute after:inset-0 after:rounded-(--baton-radius-command) after:shadow-command-inset',
            '[&_[data-slot=command-search]]:h-12 [&_[data-slot=command-search]]:gap-2 [&_[data-slot=command-search]]:border-b [&_[data-slot=command-search]]:border-divider [&_[data-slot=command-search]]:bg-transparent [&_[data-slot=command-search]]:pr-4 [&_[data-slot=command-search]]:pl-4.5',
            '[&_[cmdk-input]]:h-full [&_[cmdk-input]]:text-body max-sm:[&_[cmdk-input]]:text-section',
            '[&_[data-slot=command-list-viewport][data-scrollable=true]]:min-h-0 [&_[data-slot=command-list-viewport][data-scrollable=true]]:max-h-96',
            '[&_[cmdk-list]]:min-h-0 [&_[cmdk-list]]:px-2 [&_[cmdk-list]]:pt-0.5 [&_[cmdk-list]]:pb-2 [&_[cmdk-list][data-empty=true]]:p-0',
            '[&_[cmdk-list]:not([data-viewport-scroll=true])]:max-h-96',
          )}
        >
          <Primitive.Title className="sr-only">{resolvedTitle}</Primitive.Title>
          {description && (
            <Primitive.Description className="sr-only">{description}</Primitive.Description>
          )}
          <Command
            {...commandProps}
            label={resolvedTitle}
            onSelect={handleSelect}
            placeholder={resolvedPlaceholder}
            onBack={onBack}
            backLabel={backLabel}
            autoFocus
          />
          <footer
            className={cn(
              'flex min-h-10 shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-t border-divider py-2 pr-4.5 pl-4 text-meta text-muted-foreground',
              footerSurface === 'subtle' && 'bg-command-footer',
            )}
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <span className="flex items-center gap-1.75">
                <Kbd size="md" keys={navigationKeys} /> {t('commandDialogNavigate')}
              </span>
              <span className="flex items-center gap-1.75">
                <Kbd size="md">Enter</Kbd> {t('commandDialogSelect')}
              </span>
              {onBack && (
                <span className="flex items-center gap-1.75">
                  <Kbd size="md">Backspace</Kbd> {backLabel ?? t('commandDialogBack')}
                </span>
              )}
              <span className="flex items-center gap-1.75">
                <Kbd size="md">Esc</Kbd> {t('close')}
              </span>
            </div>
            {footer && <div className="flex shrink-0 items-center gap-2">{footer}</div>}
          </footer>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
});
