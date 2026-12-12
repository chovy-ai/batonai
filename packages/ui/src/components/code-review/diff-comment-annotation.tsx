import { type ChangeEvent, type KeyboardEvent, memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Button } from '../button/button';
import { Textarea } from '../textarea/textarea';
import type { CodeReviewLineSide } from './code-review-view';

export interface DiffCommentAnnotationProps {
  readonly path: string;
  readonly lineNumber: number;
  readonly side: CodeReviewLineSide;
  readonly placeholder: string;
  readonly submitLabel: string;
  readonly cancelLabel: string;
  readonly onSubmit: (
    path: string,
    lineNumber: number,
    side: CodeReviewLineSide,
    body: string,
  ) => void;
  readonly onCancel: () => void;
}

export const DiffCommentAnnotation = memo(function DiffCommentAnnotation({
  path,
  lineNumber,
  side,
  placeholder,
  submitLabel,
  cancelLabel,
  onSubmit,
  onCancel,
}: DiffCommentAnnotationProps) {
  const [draft, setDraft] = useState('');

  const handleChange = usePersistCallback((event: ChangeEvent<HTMLTextAreaElement>) => {
    setDraft(event.currentTarget.value);
  });

  const handleSubmit = usePersistCallback(() => {
    const trimmed = draft.trim();
    if (!trimmed) {
      return;
    }
    onSubmit(path, lineNumber, side, trimmed);
    setDraft('');
  });

  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault();
      handleSubmit();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      onCancel();
    }
  });

  return (
    <div className="my-1.5 flex flex-col gap-2 rounded-lg border border-border bg-card p-3 font-sans text-foreground shadow-xs">
      <div className="text-2xs font-mono text-muted-foreground">
        {path}:{lineNumber}
      </div>
      <Textarea
        value={draft}
        rows={3}
        autoFocus
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        className="min-h-16 resize-y text-xs"
      />
      <div className="flex items-center justify-end gap-1.5">
        <Button size="xs" variant="ghost" onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button
          size="xs"
          variant="default"
          disabled={draft.trim().length === 0}
          onClick={handleSubmit}
        >
          {submitLabel}
        </Button>
      </div>
    </div>
  );
});
