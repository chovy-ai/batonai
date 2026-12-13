import { type ChangeEvent, type KeyboardEvent, memo, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Button } from '../button/button';
import { Input } from '../input/input';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { toastManager } from '../toast/toast-store';
import { PullRequestEditButton } from './pull-request-edit-button';

export interface PullRequestTitleEditorProps {
  readonly pullRequestKey?: string;
  readonly title: string;
  readonly editable?: boolean;
  readonly busy?: boolean;
  readonly editLabel: string;
  readonly saveLabel: string;
  readonly savingLabel?: string;
  readonly cancelLabel: string;
  readonly inputAriaLabel?: string;
  readonly errorTitle?: string;
  readonly errorDescription?: string;
  readonly defaultEditing?: boolean;
  readonly onSave: (nextTitle: string) => Promise<boolean> | boolean;
}

export const PullRequestTitleEditor = memo(function PullRequestTitleEditor({
  pullRequestKey = 'default',
  title,
  editable = true,
  busy = false,
  editLabel,
  saveLabel,
  savingLabel = 'Saving…',
  cancelLabel,
  inputAriaLabel,
  errorTitle = 'The title could not be saved',
  errorDescription = 'The host refused the new title.',
  defaultEditing = false,
  onSave,
}: PullRequestTitleEditorProps) {
  const [titleScope, setTitleScope] = useState<{
    readonly key: string;
    readonly text: string;
  } | null>(() => (defaultEditing ? { key: pullRequestKey, text: title } : null));
  const [saving, setSaving] = useState(false);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const draft = titleScope?.key === pullRequestKey ? titleScope.text : null;

  useEffect(() => {
    setTitleScope((current) =>
      current && current.key === pullRequestKey && defaultEditing ? current : null,
    );
  }, [pullRequestKey, defaultEditing]);

  const closeEditor = usePersistCallback(() => {
    flushSync(() => setTitleScope(null));
    editButtonRef.current?.focus({ preventScroll: true });
  });

  const handleStartEdit = usePersistCallback(() => {
    setTitleScope({ key: pullRequestKey, text: title });
  });

  const handleChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setTitleScope({ key: pullRequestKey, text: event.currentTarget.value });
  });

  const handleSubmit = usePersistCallback(async () => {
    if (draft === null || saving || busy) {
      return;
    }
    const trimmed = draft.trim();
    if (trimmed.length === 0 || trimmed === title) {
      closeEditor();
      return;
    }
    setSaving(true);
    closeEditor();
    try {
      const ok = await onSave(trimmed);
      if (ok === false) {
        setTitleScope({ key: pullRequestKey, text: trimmed });
        toastManager.add({
          type: 'error',
          title: errorTitle,
          description: errorDescription,
        });
      }
    } catch (error) {
      setTitleScope({ key: pullRequestKey, text: trimmed });
      toastManager.add({
        type: 'error',
        title: errorTitle,
        description: error instanceof Error ? error.message : errorDescription,
      });
    } finally {
      setSaving(false);
    }
  });

  const handleContainerKeyDown = usePersistCallback((event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key !== 'Escape' || event.nativeEvent.isComposing || event.keyCode === 229) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    closeEditor();
  });

  const handleInputKeyDown = usePersistCallback((event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      void handleSubmit();
    }
  });

  const handleFormSubmit = usePersistCallback((event: { preventDefault: () => void }) => {
    event.preventDefault();
    void handleSubmit();
  });

  if (draft === null) {
    return (
      <div className="group flex min-h-7 min-w-0 items-center gap-1 sm:min-h-6">
        <SharedTooltipTrigger label={title}>
          <h1 className="min-w-0 flex-1 truncate text-base font-semibold leading-snug text-foreground">
            {title}
          </h1>
        </SharedTooltipTrigger>
        {editable ? (
          <PullRequestEditButton
            ref={editButtonRef}
            aria-label={editLabel}
            disabled={busy || saving}
            onClick={handleStartEdit}
          />
        ) : null}
      </div>
    );
  }

  return (
    <form className="space-y-2" onSubmit={handleFormSubmit} onKeyDown={handleContainerKeyDown}>
      <Input
        autoFocus
        size="sm"
        disabled={saving || busy}
        value={draft}
        aria-label={inputAriaLabel ?? editLabel}
        onChange={handleChange}
        onKeyDown={handleInputKeyDown}
      />
      <div className="flex justify-end gap-2">
        <Button size="xs" variant="ghost" disabled={saving || busy} onClick={closeEditor}>
          {cancelLabel}
        </Button>
        <Button
          size="xs"
          variant="outline"
          disabled={saving || busy || draft.trim().length === 0}
          onClick={handleSubmit}
        >
          {saving ? savingLabel : saveLabel}
        </Button>
      </div>
    </form>
  );
});
