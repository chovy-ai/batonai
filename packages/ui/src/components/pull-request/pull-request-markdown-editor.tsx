import { type ChangeEvent, type KeyboardEvent, memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { Textarea } from '../textarea/textarea';
import { PullRequestMarkdown } from './pull-request-markdown';

export interface PullRequestMarkdownEditorLabels {
  readonly writeTab: string;
  readonly previewTab: string;
  readonly placeholder: string;
  readonly emptyPreview: string;
  readonly submit: string;
  readonly cancel?: string;
}

export interface PullRequestMarkdownEditorProps {
  readonly value: string;
  readonly busy?: boolean;
  readonly allowEmptySubmit?: boolean;
  readonly autoFocus?: boolean;
  readonly minRows?: number;
  readonly labels: PullRequestMarkdownEditorLabels;
  readonly onChange: (value: string) => void;
  readonly onSubmit: () => void;
  readonly onCancel?: () => void;
  readonly className?: string;
}

export const PullRequestMarkdownEditor = memo(function PullRequestMarkdownEditor({
  value,
  busy = false,
  allowEmptySubmit = false,
  autoFocus = false,
  minRows = 3,
  labels,
  onChange,
  onSubmit,
  onCancel,
  className,
}: PullRequestMarkdownEditorProps) {
  const [mode, setMode] = useState<'write' | 'preview'>('write');

  const handleSelectWrite = usePersistCallback(() => setMode('write'));
  const handleSelectPreview = usePersistCallback(() => setMode('preview'));
  const handleChange = usePersistCallback((event: ChangeEvent<HTMLTextAreaElement>) => {
    onChange(event.currentTarget.value);
  });

  const canSubmit = !busy && (allowEmptySubmit || value.trim().length > 0);

  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter' && canSubmit) {
      event.preventDefault();
      onSubmit();
    } else if (event.key === 'Escape' && onCancel) {
      event.preventDefault();
      onCancel();
    }
  });

  return (
    <div
      className={cn('flex flex-col gap-2 rounded-lg border border-border bg-card p-2.5', className)}
    >
      <div className="flex items-center gap-1 border-b border-border pb-1.5">
        <Button
          size="xs"
          variant={mode === 'write' ? 'secondary' : 'ghost'}
          onClick={handleSelectWrite}
        >
          {labels.writeTab}
        </Button>
        <Button
          size="xs"
          variant={mode === 'preview' ? 'secondary' : 'ghost'}
          onClick={handleSelectPreview}
        >
          {labels.previewTab}
        </Button>
      </div>
      {mode === 'write' ? (
        <Textarea
          value={value}
          rows={minRows}
          disabled={busy}
          autoFocus={autoFocus}
          placeholder={labels.placeholder}
          aria-label={labels.placeholder}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          className="min-h-20 resize-y text-sm"
        />
      ) : (
        <div className="min-h-20 rounded-md border border-border bg-background p-2.5">
          {value.trim() ? (
            <PullRequestMarkdown text={value} />
          ) : (
            <p className="text-xs text-muted-foreground">{labels.emptyPreview}</p>
          )}
        </div>
      )}
      <div className="flex items-center justify-end gap-1.5">
        {onCancel && labels.cancel ? (
          <Button size="xs" variant="ghost" disabled={busy} onClick={onCancel}>
            {labels.cancel}
          </Button>
        ) : null}
        <Button size="xs" variant="default" disabled={!canSubmit} onClick={onSubmit}>
          {labels.submit}
        </Button>
      </div>
    </div>
  );
});
