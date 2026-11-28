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
import { CommandDialogFooter } from './command-dialog-footer';
import { commandPaletteDialogStyle } from './command-palette-dialog-style';
import { projectPickerDialogStyle } from './project-picker-dialog-style';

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
  | 'density'
>;

export interface CommandDialogProps extends ForwardedCommandProps {
  appearance?: 'default' | 'conversation' | 'project';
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
  appearance = 'default',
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

  const compact = commandProps.density === 'compact';
  const palette = compact && appearance === 'default';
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
            'top-[12dvh] max-h-[calc(88dvh-1rem)] translate-y-0 rounded-(--baton-radius-command) bg-command-surface shadow-command after:pointer-events-none after:absolute after:inset-0 after:rounded-(--baton-radius-command) after:shadow-command-inset',
            palette
              ? commandPaletteDialogStyle
              : compact
                ? '[&_[cmdk-group-heading]]:flex [&_[cmdk-group-heading]]:h-6 [&_[cmdk-group-heading]]:items-center [&_[cmdk-group-heading]]:py-0 [&_[cmdk-group-items]]:gap-0! [&_[cmdk-item]]:h-7 [&_[cmdk-item]]:min-h-7 [&_[cmdk-item]]:py-0 max-w-[580px] [&_[data-slot=command-search]]:h-8.5 [&_[data-slot=command-search]]:gap-2 [&_[data-slot=command-search]]:ring-shadow-divider-bottom [&_[data-slot=command-search]]:bg-transparent [&_[data-slot=command-search]]:px-3.5 [&_[cmdk-input]]:h-full [&_[cmdk-input]]:text-caption [&_[cmdk-list]]:min-h-0 [&_[cmdk-list]]:px-1.5 [&_[cmdk-list]]:pt-0.5 [&_[cmdk-list]]:pb-1 [&_[cmdk-list][data-empty=true]]:p-0'
                : 'max-w-(--baton-width-command-dialog) [&_[data-slot=command-search]]:h-12 [&_[data-slot=command-search]]:gap-2 [&_[data-slot=command-search]]:ring-shadow-divider-bottom [&_[data-slot=command-search]]:bg-transparent [&_[data-slot=command-search]]:pr-4 [&_[data-slot=command-search]]:pl-4.5 [&_[cmdk-input]]:h-full [&_[cmdk-input]]:text-body max-sm:[&_[cmdk-input]]:text-section [&_[cmdk-list]]:min-h-0 [&_[cmdk-list]]:px-2 [&_[cmdk-list]]:pt-0.5 [&_[cmdk-list]]:pb-2 [&_[cmdk-list][data-empty=true]]:p-0',
            '[&_[data-slot=command-list-viewport][data-scrollable=true]]:min-h-0 [&_[data-slot=command-list-viewport][data-scrollable=true]]:max-h-96',
            '[&_[cmdk-list]:not([data-viewport-scroll=true])]:max-h-96',
            appearance === 'project' && projectPickerDialogStyle,
            appearance === 'conversation' &&
              'baton-conversation max-w-[394px] rounded-(--baton-radius-sheet) bg-popover [&_[cmdk-list]]:min-h-0 [&_[cmdk-list]]:px-2 [&_[cmdk-list]]:pt-0 [&_[cmdk-list]]:pb-[13px] [&_[cmdk-item]]:h-8.5 [&_[cmdk-item]]:min-h-8.5 [&_[cmdk-item]]:mb-1 [&_[cmdk-item]]:text-stream-action [&_[cmdk-item]]:ps-2 [&_[cmdk-item]]:pe-1.5 [&_[cmdk-item]]:text-subtle-foreground [&_[cmdk-item]>span]:translate-y-[0.3px] [&_[cmdk-item][data-selected=true]]:font-semibold [&_[cmdk-item][data-selected=true]]:text-foreground [&_[cmdk-item][data-value=load-earlier]]:h-10 [&_[cmdk-item][data-value=load-earlier]]:mb-1.75 [&_[cmdk-item][data-value=load-earlier]]:ps-1.5 [&_[cmdk-item][data-value=load-earlier]>span]:translate-y-[1.3px] [&_[cmdk-item][data-value=load-earlier]_[data-slot=command-item-label]]:-translate-y-[0.5px] [&_[cmdk-item][data-value=load-earlier]]:gap-1.75 [&_[cmdk-item][data-value=load-earlier]]:font-medium [&_[cmdk-item][data-value=load-earlier]]:text-accent-subtle [&_[cmdk-item][data-value=load-earlier]]:rounded-none [&_[cmdk-item][data-value=load-earlier]]:ring-shadow-divider-bottom [&_[cmdk-item][data-value=load-earlier]_svg]:size-3.5 [&_[cmdk-item][data-value=load-earlier]_svg]:text-link [&_[data-slot=command-search]]:h-11 [&_[data-slot=command-search]>span:first-child]:size-3.5 [&_[data-slot=command-search]_svg]:size-3.5 [&_[data-slot=command-search]]:pb-0 [&_[data-slot=command-search]]:ring-shadow-divider [&_[cmdk-input]]:text-label [&_[cmdk-input]]:-translate-y-px [&_[cmdk-input]]:placeholder:text-faint-foreground [&_[data-slot=command-shortcut]]:font-mono [&_[data-slot=command-shortcut]]:text-stream-timestamp [&_[data-slot=command-shortcut]]:translate-y-0 [&_[data-slot=command-shortcut]]:text-faint-foreground [&_[cmdk-item][data-selected=true]_[data-slot=command-shortcut]]:text-muted-foreground [&_[data-slot=command-item-label]]:-translate-y-[1.5px]',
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
            searchHint={palette ? <Kbd size="palette">ESC</Kbd> : undefined}
            autoFocus
          />
          <CommandDialogFooter
            compact={compact}
            palette={palette}
            project={appearance === 'project'}
            conversation={appearance === 'conversation'}
            subtle={footerSurface === 'subtle'}
            onBack={onBack}
            backLabel={backLabel}
          >
            {footer}
          </CommandDialogFooter>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
});
