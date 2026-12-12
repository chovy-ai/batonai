import { type ChangeEvent, memo, type ReactNode, useId, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { List, Plus, WrapText } from '../../icons';
import { Button } from '../button/button';
import { Textarea } from '../textarea/textarea';
import { formatEnvText, type KeyValueRow, parseEnvText } from './env-text';
import { KeyValueEditorRow } from './key-value-editor-row';

export interface KeyValueEditorProps {
  label: string;
  rows: readonly KeyValueRow[];
  onChange: (rows: readonly KeyValueRow[]) => void;
  /** Reports uncommitted text so the surrounding form can guard navigation and saving. */
  onBulkDirtyChange?: (dirty: boolean) => void;
  hideValues?: boolean;
  readOnly?: boolean;
  empty?: ReactNode;
  allowBulk?: boolean;
  description?: ReactNode;
  actions?: ReactNode;
}

export const KeyValueEditor = memo(function KeyValueEditor({
  label,
  rows,
  onChange,
  onBulkDirtyChange,
  hideValues = true,
  readOnly = false,
  empty,
  allowBulk = true,
  description,
  actions,
}: KeyValueEditorProps) {
  const t = useTranslator(uiMessages);
  const prefix = useId();
  const nextId = useRef(0);
  const [bulk, setBulk] = useState<{ initial: string; text: string }>();
  const [errorLine, setErrorLine] = useState<number>();
  const noteId = `${prefix}-note`;
  const errorId = `${prefix}-error`;
  const createId = () => `${prefix}-${nextId.current++}`;
  const add = usePersistCallback(() => onChange([...rows, { id: createId(), key: '', value: '' }]));
  const change = usePersistCallback((next: KeyValueRow) =>
    onChange(rows.map((row) => (row.id === next.id ? next : row))),
  );
  const remove = usePersistCallback((id: string) => onChange(rows.filter((row) => row.id !== id)));
  const start = usePersistCallback(() => {
    const text = formatEnvText(rows);
    setBulk({ initial: text, text });
  });
  const edit = usePersistCallback((event: ChangeEvent<HTMLTextAreaElement>) => {
    if (!bulk) {
      return;
    }
    const text = event.currentTarget.value;
    setBulk({ initial: bulk.initial, text });
    setErrorLine(undefined);
    onBulkDirtyChange?.(text !== bulk.initial);
  });
  const closeBulk = usePersistCallback(() => {
    setBulk(undefined);
    setErrorLine(undefined);
    onBulkDirtyChange?.(false);
  });
  const apply = usePersistCallback(() => {
    if (!bulk) {
      return;
    }
    if (bulk.text !== bulk.initial) {
      const parsed = parseEnvText(bulk.text);
      if ('invalidLine' in parsed) {
        setErrorLine(parsed.invalidLine);
        return;
      }
      const existing = new Map(rows.map((row) => [row.key, row.id]));
      onChange(
        parsed.entries.map((entry) => ({ ...entry, id: existing.get(entry.key) ?? createId() })),
      );
    }
    closeBulk();
  });

  return (
    <fieldset aria-label={label} data-slot="key-value-editor" className="min-w-0 space-y-4">
      {(description || !readOnly) && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          {description && (
            <div className="min-w-0 flex-1 text-caption text-muted-foreground">{description}</div>
          )}
          {!readOnly && (
            <div className="ml-auto flex shrink-0 gap-2">
              {allowBulk &&
                (bulk ? (
                  <Button size="sm" variant="outline" onClick={apply}>
                    <List aria-hidden="true" />
                    {t('keyValueRowByRow')}
                  </Button>
                ) : (
                  <Button size="sm" variant="outline" onClick={start}>
                    <WrapText aria-hidden="true" />
                    {t('keyValueBulkEdit')}
                  </Button>
                ))}
              {!bulk && (
                <Button size="sm" variant="outline" onClick={add}>
                  <Plus aria-hidden="true" />
                  {t('add')}
                </Button>
              )}
            </div>
          )}
        </div>
      )}
      {bulk && !readOnly ? (
        <div className="space-y-2">
          <Textarea
            aria-label={t('keyValueEnvLabel', { label })}
            aria-describedby={errorLine ? `${noteId} ${errorId}` : noteId}
            aria-invalid={Boolean(errorLine)}
            value={bulk.text}
            onChange={edit}
            rows={8}
            placeholder={t('keyValueEnvPlaceholder')}
            variant="env"
            spellCheck={false}
            autoComplete="off"
          />
          <p id={noteId} className="text-caption text-muted-foreground">
            {t('keyValueBulkNotice')}
          </p>
          {errorLine && (
            <p id={errorId} role="alert" className="text-label text-destructive">
              {t('keyValueBulkError', { line: errorLine })}
            </p>
          )}
        </div>
      ) : rows.length > 0 ? (
        <ul className="inset-dividers rounded-xl bg-group ring-shadow">
          {rows.map((row, index) => (
            <KeyValueEditorRow
              key={row.id}
              row={row}
              index={index}
              hideValues={hideValues}
              readOnly={readOnly}
              onChange={change}
              onRemove={remove}
            />
          ))}
        </ul>
      ) : (
        empty
      )}
      {(actions || bulk?.text !== bulk?.initial) && !readOnly && (
        <div className="flex justify-end gap-2">
          {bulk && bulk.text !== bulk.initial && (
            <Button size="sm" variant="ghost" onClick={closeBulk}>
              {t('cancel')}
            </Button>
          )}
          {actions}
        </div>
      )}
    </fieldset>
  );
});
