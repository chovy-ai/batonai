import { type ChangeEvent, memo, type ReactNode, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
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
  variant?: 'card' | 'file';
  fileActions?: ReactNode;
  previewFormat?: 'markdown' | 'text';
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
  variant = 'card',
  fileActions,
  previewFormat = 'markdown',
}: MarkdownEditorProps) {
  const t = useTranslator(uiMessages);
  const [mode, setMode] = useState<string>(defaultMode);
  const file = variant === 'file';
  const change = usePersistCallback((event: ChangeEvent<HTMLTextAreaElement>) =>
    onChange(event.currentTarget.value),
  );
  const items = useMemo(() => {
    const edit = {
      value: 'edit',
      label: t('markdownEditorEdit'),
      content: (
        <Textarea
          aria-label={label}
          value={value}
          onChange={change}
          readOnly={readOnly}
          maxLength={maxLength}
          rows={rows}
          variant={file ? 'markdown-file' : 'markdown'}
          spellCheck={false}
        />
      ),
    };
    const preview = {
      value: 'preview',
      label: t('markdownEditorPreview'),
      content: (
        <div className={file ? 'px-4 py-3' : 'min-h-112 px-4 py-3'}>
          {previewFormat === 'text' ? (
            <pre className="whitespace-pre-wrap break-all font-mono text-label/6">{value}</pre>
          ) : (
            <ConversationMarkdown text={value} appearance="document" />
          )}
        </div>
      ),
    };
    return file ? [preview, edit] : [edit, preview];
  }, [label, value, readOnly, maxLength, rows, file, previewFormat, t]);

  const charCount = [...value].length;

  return (
    <div
      data-slot="markdown-editor"
      className={
        file
          ? 'flex min-h-0 flex-1 flex-col'
          : 'rounded-xl ring-shadow bg-card has-focus-visible:ring-shadow-composer-active'
      }
    >
      <Tabs
        label={label}
        items={items}
        value={mode}
        onValueChange={setMode}
        appearance="segmented"
        layout={file ? 'fill' : undefined}
        toolbarStart={
          file && <code className="block truncate text-caption text-muted-foreground">{label}</code>
        }
        toolbarEnd={
          file
            ? fileActions
            : showCount && (
                <span className="pr-1 text-caption text-muted-foreground tabular-nums">
                  {maxLength === undefined
                    ? charCount === 1
                      ? t('markdownEditorCharCountOne')
                      : t('markdownEditorCharCount', { count: charCount })
                    : `${value.length} / ${maxLength}`}
                </span>
              )
        }
      />
      {actions && (
        <div className="sticky bottom-0 flex min-h-12 flex-wrap items-center justify-end gap-2 rounded-b-xl ring-shadow-divider-top bg-card px-2 py-2">
          {actions}
        </div>
      )}
    </div>
  );
});
