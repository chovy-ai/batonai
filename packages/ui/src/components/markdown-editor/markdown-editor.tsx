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
  rows = 8,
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
            variant="code"
          />
        ),
      },
      {
        value: 'preview',
        label: '预览',
        content: (
          <div className="min-h-20 px-3 py-2">
            <ConversationMarkdown text={value} />
          </div>
        ),
      },
    ],
    [label, value, readOnly, maxLength, rows],
  );

  return (
    <div data-slot="markdown-editor">
      <Tabs label={label} items={items} value={mode} onValueChange={setMode} />
      {(showCount || actions) && (
        <div className="flex min-h-8 flex-wrap items-center justify-end gap-2">
          {showCount && (
            <span className="mr-auto text-caption text-muted-foreground tabular-nums">
              {maxLength === undefined
                ? `${value.length} 个字符`
                : `${value.length} / ${maxLength}`}
            </span>
          )}
          {actions}
        </div>
      )}
    </div>
  );
});
