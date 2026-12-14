import {
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
  memo,
  useMemo,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { Textarea } from '../textarea/textarea';
import { Toggle } from '../toggle-group/toggle';
import { ToggleGroup } from '../toggle-group/toggle-group';
import { PullRequestMarkdown } from './pull-request-markdown';

export interface PullRequestMarkdownEditorLabels {
  readonly writeTab: string;
  readonly previewTab: string;
  readonly modeAriaLabel?: string;
  readonly placeholder: string;
  readonly emptyPreview: string;
  readonly submit: string;
  readonly saving?: string;
  readonly cancel?: string;
}

export interface PullRequestMarkdownEditorProps {
  readonly value: string;
  readonly repoBaseUrl?: string;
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
  repoBaseUrl,
  busy = false,
  allowEmptySubmit = false,
  autoFocus = false,
  minRows = 6,
  labels,
  onChange,
  onSubmit,
  onCancel,
  className,
}: PullRequestMarkdownEditorProps) {
  const [mode, setMode] = useState<'write' | 'preview'>('write');

  const modeValue = useMemo(() => [mode], [mode]);

  const handleModeChange = usePersistCallback((next: string[]) => {
    const selected = next[0];
    if (selected === 'write' || selected === 'preview') {
      setMode(selected);
    }
  });

  const handleChange = usePersistCallback((event: ChangeEvent<HTMLTextAreaElement>) => {
    onChange(event.currentTarget.value);
  });

  const canSubmit = !busy && (allowEmptySubmit || value.trim().length > 0);

  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLFormElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      return;
    }
    if (
      event.key === 'Enter' &&
      (event.metaKey || event.ctrlKey) &&
      !event.shiftKey &&
      !event.altKey
    ) {
      event.preventDefault();
      event.stopPropagation();
      if (canSubmit && !event.repeat) {
        onSubmit();
      }
      return;
    }
    if (event.key === 'Escape' && !busy && onCancel) {
      event.preventDefault();
      event.stopPropagation();
      onCancel();
    }
  });

  const handleFormSubmit = usePersistCallback((event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (canSubmit) {
      onSubmit();
    }
  });

  return (
    <form
      className={cn('space-y-2', className)}
      onSubmit={handleFormSubmit}
      onKeyDown={handleKeyDown}
    >
      <ToggleGroup
        aria-label={labels.modeAriaLabel ?? labels.writeTab}
        variant="segmented"
        value={modeValue}
        disabled={busy}
        onValueChange={handleModeChange}
      >
        <Toggle value="write">{labels.writeTab}</Toggle>
        <Toggle value="preview">{labels.previewTab}</Toggle>
      </ToggleGroup>
      {mode === 'preview' ? (
        <div className="rounded-lg border border-border/60 px-3 py-2">
          {value.trim() ? (
            <PullRequestMarkdown text={value} repoBaseUrl={repoBaseUrl} />
          ) : (
            <p className="text-xs text-muted-foreground">{labels.emptyPreview}</p>
          )}
        </div>
      ) : (
        <Textarea
          value={value}
          rows={minRows}
          disabled={busy}
          autoFocus={autoFocus}
          placeholder={labels.placeholder}
          aria-label={labels.placeholder}
          onChange={handleChange}
          className="resize-y text-sm"
        />
      )}
      <div className="flex justify-end gap-2">
        {onCancel && labels.cancel ? (
          <Button size="xs" variant="ghost" disabled={busy} onClick={onCancel}>
            {labels.cancel}
          </Button>
        ) : null}
        <Button size="xs" variant="outline" disabled={!canSubmit} onClick={onSubmit}>
          {busy && labels.saving ? labels.saving : labels.submit}
        </Button>
      </div>
    </form>
  );
});
