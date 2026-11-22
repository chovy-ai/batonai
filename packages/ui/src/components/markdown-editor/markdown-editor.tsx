import { type ChangeEvent, memo, type ReactNode, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ConversationMarkdown } from '../conversation-transcript/conversation-markdown';
import { Tabs } from '../tabs/tabs';
import { Textarea } from '../textarea/textarea';

export interface MarkdownEditorProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  actions?: ReactNode;
  maxLength?: number;
  readOnly?: boolean;
  rows?: number;
  defaultMode?: 'edit' | 'preview';
  showCount?: boolean;
}

export const MarkdownEditor = memo(function MarkdownEditor({
  label,
  value,
  onChange,
  actions,
  maxLength,
  readOnly,
  rows = 18,
  defaultMode = 'edit',
  showCount = true,
}: MarkdownEditorProps) {
  const [mode, setMode] = useState<string>(defaultMode);
  const change = usePersistCallback((event: ChangeEvent<HTMLTextAreaElement>) =>
    onChange(event.currentTarget.value),
  );
  const items = useMemo(
    () => [
      {
        value: 'edit',
        label: '编辑',
        content: (
          <Textarea
            aria-label={label}
            value={value}
            onChange={change}
            readOnly={readOnly}
            maxLength={maxLength}
            rows={rows}
            variant="markdown"
            spellCheck={false}
          />
        ),
      },
      {
        value: 'preview',
        label: '预览',
        content: (
          <div className="min-h-112 px-4 py-3">
            <ConversationMarkdown text={value} appearance="document" />
          </div>
        ),
      },
    ],
    [label, value, readOnly, maxLength, rows],
  );

  return (
    <div
      data-slot="markdown-editor"
      className="rounded-xl border border-border bg-card has-focus-visible:border-ring"
    >
      <Tabs
        label={label}
        items={items}
        value={mode}
        onValueChange={setMode}
        appearance="segmented"
        toolbarEnd={
          showCount && (
            <span className="pr-1 text-caption text-muted-foreground tabular-nums">
              {maxLength === undefined
                ? `${[...value].length} 个字符`
                : `${value.length} / ${maxLength}`}
            </span>
          )
        }
      />
      {actions && (
        <div className="sticky bottom-0 flex min-h-12 flex-wrap items-center justify-end gap-2 rounded-b-xl border-t border-border bg-card px-2 py-2">
          {actions}
        </div>
      )}
    </div>
  );
});
