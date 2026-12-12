import { type ChangeEvent, type KeyboardEvent, memo, useEffect, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check, Pencil, X } from '../../icons';
import { Button } from '../button/button';
import { Input } from '../input/input';

export interface PullRequestTitleEditorProps {
  readonly title: string;
  readonly editable?: boolean;
  readonly busy?: boolean;
  readonly editLabel: string;
  readonly saveLabel: string;
  readonly cancelLabel: string;
  readonly onSave: (nextTitle: string) => Promise<boolean> | boolean;
}

export const PullRequestTitleEditor = memo(function PullRequestTitleEditor({
  title,
  editable = true,
  busy = false,
  editLabel,
  saveLabel,
  cancelLabel,
  onSave,
}: PullRequestTitleEditorProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(title);

  useEffect(() => {
    setDraft(title);
    setEditing(false);
  }, [title]);

  const handleStartEdit = usePersistCallback(() => {
    setDraft(title);
    setEditing(true);
  });

  const handleCancel = usePersistCallback(() => {
    setDraft(title);
    setEditing(false);
  });

  const handleSubmit = usePersistCallback(async () => {
    const trimmed = draft.trim();
    if (!trimmed || trimmed === title) {
      setEditing(false);
      return;
    }
    const ok = await onSave(trimmed);
    if (ok !== false) {
      setEditing(false);
    }
  });

  const handleChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setDraft(event.currentTarget.value);
  });

  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLInputElement>) => {
    const composing = event.nativeEvent.isComposing || event.keyCode === 229;
    if (composing) {
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      void handleSubmit();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      handleCancel();
    }
  });

  if (editing) {
    return (
      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        <Input
          value={draft}
          disabled={busy}
          autoFocus
          aria-label={editLabel}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          className="h-8 min-w-0 flex-1 text-base font-semibold"
        />
        <Button
          size="xs"
          variant="default"
          disabled={busy || draft.trim().length === 0}
          onClick={handleSubmit}
        >
          <Check aria-hidden className="size-3.5" />
          <span>{saveLabel}</span>
        </Button>
        <Button size="xs" variant="ghost" disabled={busy} onClick={handleCancel}>
          <X aria-hidden className="size-3.5" />
          <span>{cancelLabel}</span>
        </Button>
      </div>
    );
  }

  return (
    <div className="group flex min-w-0 items-start gap-1.5">
      <h2 className="min-w-0 flex-1 text-lg font-semibold leading-snug text-foreground">{title}</h2>
      {editable ? (
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={editLabel}
          disabled={busy}
          onClick={handleStartEdit}
          className="mt-0.5 shrink-0 opacity-70 transition-opacity hover:opacity-100"
        >
          <Pencil aria-hidden className="size-3.5" />
        </Button>
      ) : null}
    </div>
  );
});
