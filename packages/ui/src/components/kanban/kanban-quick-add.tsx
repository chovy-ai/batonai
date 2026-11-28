import {
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
  memo,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Plus } from '../../icons';
import { cn } from '../../lib/cn';
import { Input } from '../input/input';

export interface KanbanQuickAddProps {
  triggerLabel?: string;
  triggerAriaLabel?: string;
  identifierHint?: string;
  placeholder?: string;
  inputLabel?: string;
  hint?: string;
  disabled?: boolean;
  onSubmit: (title: string) => void | Promise<void>;
  className?: string;
}

export const KanbanQuickAdd = memo(function KanbanQuickAdd({
  triggerLabel,
  triggerAriaLabel,
  identifierHint,
  placeholder,
  inputLabel,
  hint,
  disabled = false,
  onSubmit,
  className,
}: KanbanQuickAddProps) {
  const t = useTranslator(uiMessages);
  const errorId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const restoreFocus = useRef(false);
  const formRef = useRef<HTMLFormElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
    } else if (restoreFocus.current) {
      restoreFocus.current = false;
      triggerRef.current?.focus();
    }
  }, [open]);

  const handleCancel = usePersistCallback(() => {
    if (submitting) {
      return;
    }
    setOpen(false);
    setTitle('');
    setError('');
  });

  useEffect(() => {
    if (!open) {
      return;
    }
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target;
      if (target instanceof Node && !formRef.current?.contains(target) && !title.trim() && !error) {
        handleCancel();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [error, open, title]);

  const handleOpen = usePersistCallback(() => {
    setError('');
    setOpen(true);
  });

  const handleChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setTitle(event.currentTarget.value);
    if (error) {
      setError('');
    }
  });

  const submitTitle = usePersistCallback(async () => {
    if (submitting) {
      return;
    }
    const trimmed = title.trim();
    if (!trimmed) {
      setError(t('kanbanQuickAddEmptyError'));
      inputRef.current?.focus();
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await onSubmit(trimmed);
      restoreFocus.current = true;
      setTitle('');
      setOpen(false);
    } catch (caught) {
      const message =
        caught instanceof Error && caught.message
          ? caught.message
          : t('kanbanQuickAddCreateFailed');
      setError(message);
    } finally {
      setSubmitting(false);
    }
  });

  const handleFormSubmit = usePersistCallback((event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submitTitle();
  });

  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape' && !event.nativeEvent.isComposing && !submitting) {
      restoreFocus.current = true;
      event.preventDefault();
      handleCancel();
    }
  });

  if (!open) {
    return (
      <button
        type="button"
        ref={triggerRef}
        aria-label={triggerAriaLabel}
        disabled={disabled}
        data-slot="kanban-quick-add"
        onClick={handleOpen}
        className={cn(
          'flex h-8 w-full items-center gap-2 rounded-lg px-2 py-1 text-caption font-medium text-muted-foreground outline-none transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50',
          className,
        )}
      >
        <Plus aria-hidden="true" className="size-3.5 shrink-0" />
        <span>{triggerLabel ?? t('kanbanQuickAddTrigger')}</span>
      </button>
    );
  }

  return (
    <form
      ref={formRef}
      data-slot="kanban-quick-add"
      data-open="true"
      onSubmit={handleFormSubmit}
      className={cn(
        'overflow-hidden rounded-lg bg-popover shadow-menu forced-colors:border forced-colors:border-border',
        className,
      )}
    >
      <div className="flex flex-col gap-1.5 p-2.5">
        {identifierHint && (
          <span className="font-mono text-micro text-muted-foreground">{identifierHint}</span>
        )}
        <Input
          ref={inputRef}
          size="sm"
          value={title}
          disabled={submitting}
          aria-label={inputLabel ?? t('kanbanQuickAddInputLabel')}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          aria-busy={submitting || undefined}
          placeholder={placeholder ?? t('kanbanQuickAddPlaceholder')}
          autoComplete="off"
          onChange={handleChange}
          onKeyDown={handleKeyDown}
        />
        {error && (
          <p id={errorId} role="alert" className="text-caption text-destructive">
            {error}
          </p>
        )}
      </div>
      <div className="ring-shadow-divider-top bg-muted px-3 py-1.5 text-micro text-muted-foreground">
        {submitting ? t('kanbanQuickAddCreating') : (hint ?? t('kanbanQuickAddHint'))}
      </div>
    </form>
  );
});
