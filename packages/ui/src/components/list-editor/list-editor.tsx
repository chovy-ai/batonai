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
import { Pencil, Plus, Trash } from '../../icons';
import { Button } from '../button/button';
import { Input } from '../input/input';

export interface ListEditorProps {
  label: string;
  items: readonly string[];
  onChange: (items: readonly string[]) => void;
  addLabel?: string;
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
  addLabel = '添加',
  placeholder,
  empty,
  readOnly = false,
  onDraftDirtyChange,
}: ListEditorProps) {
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
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
      <div className="min-w-28 flex-1">
        <Input
          ref={input}
          aria-label={label}
          value={draft.value}
          onChange={change}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          autoComplete="off"
        />
      </div>
      <Button size="xs" variant="outline" onClick={cancel}>
        取消
      </Button>
      <Button size="xs" onClick={save} disabled={!draft.value.trim()}>
        完成
      </Button>
    </div>
  );
  const occurrences = new Map<string, number>();

  return (
    <section aria-label={label} data-slot="list-editor" className="space-y-2">
      {items.length > 0 ? (
        <ol className="divide-y divide-border rounded-lg border border-border bg-card">
          {items.map((item, index) => {
            const occurrence = (occurrences.get(item) ?? 0) + 1;
            occurrences.set(item, occurrence);
            return (
              <li
                key={JSON.stringify([item, occurrence])}
                className="flex min-h-10 items-center gap-2 px-2 py-1"
              >
                <span className="w-5 text-center text-caption text-muted-foreground tabular-nums">
                  {index + 1}
                </span>
                {editing && draft.index === index ? (
                  editor
                ) : (
                  <>
                    <code className="min-w-0 flex-1 font-mono text-label wrap-anywhere">
                      {item}
                    </code>
                    {!readOnly && (
                      <>
                        <Button
                          aria-label={`编辑第 ${index + 1} 项`}
                          size="icon-xs"
                          variant="ghost"
                          data-index={index}
                          onClick={edit}
                          disabled={Boolean(editing)}
                        >
                          <Pencil aria-hidden="true" />
                        </Button>
                        <Button
                          aria-label={`删除第 ${index + 1} 项`}
                          size="icon-xs"
                          variant="ghost"
                          data-index={index}
                          onClick={remove}
                          disabled={Boolean(editing)}
                        >
                          <Trash aria-hidden="true" />
                        </Button>
                      </>
                    )}
                  </>
                )}
              </li>
            );
          })}
        </ol>
      ) : (
        empty
      )}
      {editing && draft.original === undefined && editor}
      {!readOnly && !editing && (
        <Button size="sm" variant="outline" data-index={items.length} onClick={edit}>
          <Plus aria-hidden="true" />
          {addLabel}
        </Button>
      )}
    </section>
  );
});
