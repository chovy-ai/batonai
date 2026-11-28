import { type ChangeEvent, type KeyboardEvent, memo, useEffect, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';

export interface InlineTitleEditorProps {
  readonly initialTitle: string;
  readonly disabled?: boolean;
  readonly onCommit?: (nextTitle: string) => void;
  readonly onCancel?: () => void;
}

export const InlineTitleEditor = memo(function InlineTitleEditor({
  initialTitle,
  disabled,
  onCommit,
  onCancel,
}: InlineTitleEditorProps) {
  const t = useTranslator(uiMessages);
  const [draft, setDraft] = useState(initialTitle);
  const inputRef = useRef<HTMLInputElement>(null);
  const doneRef = useRef(false);

  useEffect(() => {
    const input = inputRef.current;
    if (input) {
      input.focus();
      input.select();
    }
  }, []);

  const handleChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setDraft(event.target.value);
  });

  const commit = usePersistCallback(() => {
    if (doneRef.current) {
      return;
    }
    doneRef.current = true;
    const trimmed = draft.trim();
    if (!trimmed || trimmed === initialTitle) {
      onCancel?.();
      return;
    }
    onCommit?.(trimmed);
  });

  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      commit();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      doneRef.current = true;
      onCancel?.();
    }
  });

  return (
    <input
      ref={inputRef}
      type="text"
      aria-label={t('conversationTitleLabel')}
      value={draft}
      disabled={disabled}
      onChange={handleChange}
      onBlur={commit}
      onKeyDown={handleKeyDown}
      className="h-5 w-full min-w-0 rounded-xs ring-shadow-control bg-card px-1.5 text-label font-medium text-foreground outline-none focus:outline-none focus-visible:outline-none focus-visible:ring-shadow-accent"
    />
  );
});
