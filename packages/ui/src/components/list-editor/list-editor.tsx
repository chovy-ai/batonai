import {
  type ChangeEvent,
  type KeyboardEvent,
  type MouseEvent,
  memo,
  type ReactNode,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Plus } from '../../icons';
import { Button } from '../button/button';
import { Input } from '../input/input';
import { ListEditorRow } from './list-editor-row';

export interface ListEditorProps {
  label: string;
  items: readonly string[];
  onChange: (items: readonly string[]) => void;
  addLabel?: string;
  title?: string;
  description?: ReactNode;
  placeholder?: string;
  empty?: ReactNode;
  readOnly?: boolean;
  /** Includes uncommitted input in the surrounding form's navigation guard. */
  onDraftDirtyChange?: (dirty: boolean) => void;
}

export const ListEditor = memo(function ListEditor({
  label,
  items,
  onChange,
  addLabel,
  title,
  description,
  placeholder,
  empty,
  readOnly = false,
  onDraftDirtyChange,
}: ListEditorProps) {
  const t = useTranslator(uiMessages);
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<{ index: number; value: string; original?: string }>();
  const edit = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const index = Number(event.currentTarget.dataset.index);
    const original = items[index];
    setDraft({ index, value: original ?? '', original });
  });
  const cancel = usePersistCallback(() => {
    setDraft(undefined);
    onDraftDirtyChange?.(false);
  });
  const change = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    if (!draft) {
      return;
    }
    const value = event.currentTarget.value;
    setDraft({ ...draft, value });
    onDraftDirtyChange?.(value !== (draft.original ?? ''));
  });
  const remove = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const index = Number(event.currentTarget.dataset.index);
    onChange(items.filter((_, candidate) => candidate !== index));
  });
  const save = usePersistCallback(() => {
    if (!draft?.value.trim()) {
      return;
    }
    if (draft.original === undefined) {
      onChange([...items, draft.value]);
    } else if (items[draft.index] === draft.original) {
      onChange(items.map((item, index) => (index === draft.index ? draft.value : item)));
    }
    cancel();
  });
  const onKeyDown = usePersistCallback((event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) {
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      save();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      cancel();
    }
  });
  const editing = !readOnly && draft;
  const editIndex = editing ? editing.index : undefined;
  useLayoutEffect(() => {
    if (editIndex !== undefined) {
      input.current?.focus();
    }
  }, [editIndex]);
  const editor = editing && (
    <div className="grid min-w-0 flex-1 gap-2 rounded-lg border border-border bg-card p-2.5">
      <div className="min-w-28 flex-1">
        <Input
          appearance="code"
          ref={input}
          aria-label={label}
          value={draft.value}
          onChange={change}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          autoComplete="off"
        />
      </div>
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={cancel}>
          {t('cancel')}
        </Button>
        <Button size="sm" onClick={save} disabled={!draft.value.trim()}>
          {t('done')}
        </Button>
      </div>
    </div>
  );
  const occurrences = new Map<string, number>();

  return (
    <fieldset aria-label={label} data-slot="list-editor" className="min-w-0 space-y-4">
      {(title || description || !readOnly) && (
        <div className="flex flex-wrap items-end justify-between gap-2">
          {(title || description) && (
            <div className="grid gap-1">
              {title && <h3 className="text-body font-medium">{title}</h3>}
              {description && (
                <div className="text-caption text-muted-foreground">{description}</div>
              )}
            </div>
          )}
          {!readOnly && (
            <Button
              size="sm"
              variant="outline"
              data-index={items.length}
              onClick={edit}
              disabled={Boolean(editing)}
            >
              <Plus aria-hidden="true" />
              {addLabel ?? t('add')}
            </Button>
          )}
        </div>
      )}
      <div className="grid gap-2 rounded-xl border border-border bg-card p-3">
        {items.length > 0 ? (
          <ol className="grid gap-2">
            {items.map((item, index) => {
              const occurrence = (occurrences.get(item) ?? 0) + 1;
              occurrences.set(item, occurrence);
              return (
                <li
                  key={JSON.stringify([item, occurrence])}
                  className="flex min-w-0 items-center gap-3 rounded-lg bg-muted/50 px-3 py-2.5 hover:bg-muted/70"
                >
                  <span className="w-5 text-center text-micro font-medium text-muted-foreground tabular-nums">
                    {index + 1}
                  </span>
                  {editing && draft.index === index ? (
                    editor
                  ) : (
                    <ListEditorRow
                      item={item}
                      index={index}
                      readOnly={readOnly}
                      disabled={Boolean(editing)}
                      onEdit={edit}
                      onRemove={remove}
                    />
                  )}
                </li>
              );
            })}
          </ol>
        ) : (
          empty
        )}
        {editing && draft.original === undefined && editor}
      </div>
    </fieldset>
  );
});
