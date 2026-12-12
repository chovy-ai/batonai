import { usePersistCallback } from '@batonai/ui';
import { Button, Input, Textarea } from '@batonai/ui/components';
import { type FormEvent, type KeyboardEvent, memo, useEffect, useRef, useState } from 'react';

interface KanbanExampleDetailEditorProps {
  kind: 'title' | 'description';
  value: string;
  readOnly: boolean;
  onSave: (value: string) => void;
}

export const KanbanExampleDetailEditor = memo(function KanbanExampleDetailEditor({
  kind,
  value,
  readOnly,
  onSave,
}: KanbanExampleDetailEditorProps) {
  const isTitle = kind === 'title';
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const field = useRef<HTMLFormElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  const label = isTitle ? '任务标题' : '任务描述';
  const begin = usePersistCallback(() => {
    setDraft(value);
    setEditing(true);
  });
  const stop = usePersistCallback(() => {
    returnFocus.current = true;
    setEditing(false);
  });
  const save = usePersistCallback((restoreFocus: boolean = true) => {
    const next = draft.trim();
    if (isTitle && !next) {
      return;
    }
    if (next !== value) {
      onSave(next);
    }
    returnFocus.current = restoreFocus;
    setEditing(false);
  });
  const submit = usePersistCallback((event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    save();
  });
  const keys = usePersistCallback((event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      stop();
    }
    if (!isTitle && (event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault();
      save();
    }
  });
  useEffect(() => {
    if (editing) {
      field.current?.querySelector<HTMLElement>('input,textarea')?.focus();
    } else if (returnFocus.current) {
      returnFocus.current = false;
      trigger.current?.focus();
    }
  }, [editing]);

  if (editing) {
    return (
      <form ref={field} onSubmit={submit} onKeyDown={keys} className="grid gap-2">
        {isTitle ? (
          <div className="[&>input]:text-display [&>input]:font-semibold">
            <Input
              aria-label={label}
              appearance="plain"
              value={draft}
              onChange={(event) => setDraft(event.currentTarget.value)}
              onBlur={() => save(false)}
            />
          </div>
        ) : (
          <>
            <Textarea
              aria-label={label}
              variant="plain"
              rows={4}
              value={draft}
              onChange={(event) => setDraft(event.currentTarget.value)}
            />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={stop}>
                取消
              </Button>
              <Button size="sm" type="submit">
                保存描述
              </Button>
            </div>
          </>
        )}
      </form>
    );
  }

  if (isTitle) {
    return (
      <h1 className="text-display font-semibold wrap-break-word [&>button]:h-auto [&>button]:justify-start [&>button]:px-0 [&>button]:text-display [&>button]:leading-8 [&>button]:font-semibold [&>button]:whitespace-normal">
        {readOnly ? (
          value
        ) : (
          <Button ref={trigger} variant="ghost" onClick={begin} aria-label={`编辑标题，${value}`}>
            {value}
          </Button>
        )}
      </h1>
    );
  }
  return readOnly ? (
    <p className="text-body whitespace-pre-wrap">{value || '暂无描述'}</p>
  ) : (
    <div className="[&>button]:h-auto [&>button]:min-h-5 [&>button]:justify-start [&>button]:px-0 [&>button]:text-body [&>button]:font-normal [&>button]:whitespace-pre-wrap">
      <Button
        ref={trigger}
        variant="ghost"
        onClick={begin}
        aria-label={`编辑描述，${value || '添加描述'}`}
      >
        {value || '添加描述'}
      </Button>
    </div>
  );
});
