import { Dialog as Primitive } from 'radix-ui';
import { memo, type ReactElement, useEffect, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { Command, type CommandOption } from '../command/command';
import {
  centeredModalStyle,
  modalBackdropStyle,
  modalSurfaceStyle,
} from '../shared/overlay-styles';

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
}

export const CommandDialog = memo(function CommandDialog({
  open: controlledOpen,
  defaultOpen = false,
  onOpenChange,
  onCloseAutoFocus,
  trigger,
  title = '命令面板',
  description,
  options,
  onSelect,
  placeholder = '输入命令或搜索…',
  emptyText,
  selectedValue,
  searchValue,
  onSearchChange,
  shouldFilter,
  loading,
  loadingText,
  closeOnSelect = true,
  shortcut = true,
}: CommandDialogProps) {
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
        <Primitive.Overlay className={modalBackdropStyle} />
        <Primitive.Content
          {...descriptionProps}
          onCloseAutoFocus={onCloseAutoFocus}
          data-slot="command-dialog"
          className={cn(modalSurfaceStyle, centeredModalStyle, 'overflow-hidden p-0')}
        >
          <Primitive.Title className="sr-only">{title}</Primitive.Title>
          {description && (
            <Primitive.Description className="sr-only">{description}</Primitive.Description>
          )}
          <Command
            label={title}
            options={options}
            onSelect={handleSelect}
            placeholder={placeholder}
            emptyText={emptyText}
            selectedValue={selectedValue}
            searchValue={searchValue}
            onSearchChange={onSearchChange}
            shouldFilter={shouldFilter}
            loading={loading}
            loadingText={loadingText}
            autoFocus
          />
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
});
