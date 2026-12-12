import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { CircleX, TriangleAlert } from '../../icons';
import { Button } from '../button/button';
import { Spinner } from '../spinner/spinner';
import type { EditorHandle, EditorStatus } from './code-editor-runtime';

export interface CodeEditorProps {
  label: string;
  value: string;
  onChange?: (value: string) => void;
  onSave?: () => void;
  maxBytes?: number;
  readOnly?: boolean;
  showStatus?: boolean;
}

function limitLabel(maxBytes: number): string {
  return maxBytes % 1024 === 0 ? `${maxBytes / 1024} KB` : `${maxBytes} B`;
}

const initialStatus: EditorStatus = { errors: 0, warnings: 0, line: 1, column: 1 };

export const CodeEditor = memo(function CodeEditor({
  label,
  value,
  onChange,
  onSave,
  maxBytes,
  readOnly = false,
  showStatus = true,
}: CodeEditorProps) {
  const t = useTranslator(uiMessages);
  const host = useRef<HTMLDivElement>(null);
  const instance = useRef<EditorHandle | undefined>(undefined);
  const [status, setStatus] = useState(initialStatus);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [_attempt, retry] = useState(0);
  const effectiveReadOnly = readOnly || !onChange;
  const bytes = useMemo(() => new TextEncoder().encode(value).length, [value]);
  const currentOptions = usePersistCallback(() => ({ value, label, readOnly: effectiveReadOnly }));
  const change = usePersistCallback((text: string) => onChange?.(text));
  const save = usePersistCallback(() => onSave?.());
  const reload = usePersistCallback(() => {
    setState('loading');
    retry((value) => value + 1);
  });

  useEffect(() => {
    let cancelled = false;
    void import('./code-editor-runtime')
      .then(({ mountCodeEditor }) => {
        if (!cancelled && host.current) {
          instance.current = mountCodeEditor(
            host.current,
            currentOptions(),
            change,
            setStatus,
            save,
          );
          setState('ready');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setState('error');
        }
      });
    return () => {
      cancelled = true;
      instance.current?.dispose();
      instance.current = undefined;
    };
  }, []);

  useEffect(() => {
    instance.current?.update({ label, value, readOnly: effectiveReadOnly });
  }, [label, value, effectiveReadOnly]);

  return (
    <div
      data-slot="code-editor"
      data-state={state}
      className="flex h-full min-h-48 min-w-0 flex-col bg-card"
    >
      <div className="relative min-h-0 flex-1">
        <div ref={host} className="absolute inset-0" />
        {state === 'loading' && (
          <div
            role="status"
            className="absolute inset-0 grid place-content-center text-muted-foreground"
          >
            <span className="sr-only">{t('codeEditorLoading')}</span>
            <Spinner />
          </div>
        )}
        {state === 'error' && (
          <div className="absolute inset-0 grid place-content-center justify-items-center gap-2 text-label">
            <p role="alert">{t('codeEditorLoadFailed')}</p>
            <Button onClick={reload} size="sm">
              {t('retry')}
            </Button>
          </div>
        )}
      </div>
      {showStatus && (
        <footer className="flex min-h-8 flex-wrap items-center gap-x-2 ring-shadow-top px-3 py-1 font-mono text-micro text-muted-foreground tabular-nums">
          <span>Markdown</span>
          <span className="inline-flex items-center gap-1">
            <CircleX size={12} aria-hidden="true" />{' '}
            <span className="sr-only">{t('codeEditorYamlErrors')}</span> {status.errors}
          </span>
          <span className="inline-flex items-center gap-1">
            <TriangleAlert size={12} aria-hidden="true" />{' '}
            <span className="sr-only">{t('codeEditorYamlWarnings')}</span> {status.warnings}
          </span>
          <span className="ml-auto">
            {t('codeEditorCursorPosition', { line: status.line, column: status.column })}
          </span>
          <span
            data-over-limit={(maxBytes !== undefined && bytes > maxBytes) || undefined}
            className="data-over-limit:text-destructive"
          >
            {`${bytes} B${maxBytes === undefined ? '' : ` / ${limitLabel(maxBytes)}`}`}
          </span>
        </footer>
      )}
    </div>
  );
});
