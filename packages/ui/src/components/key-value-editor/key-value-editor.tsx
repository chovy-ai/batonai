import { type ChangeEvent, memo, type ReactNode, useId, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Plus } from '../../icons';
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
}: KeyValueEditorProps) {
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
    <section aria-label={label} data-slot="key-value-editor" className="space-y-3">
      {!readOnly && !bulk && (
        <div className="flex flex-wrap justify-end gap-2">
          {allowBulk && (
            <Button size="sm" variant="outline" onClick={start}>
              批量编辑
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={add}>
            <Plus aria-hidden="true" />
            添加
          </Button>
        </div>
      )}
      {bulk && !readOnly ? (
        <>
          <p id={noteId} className="text-caption text-muted-foreground">
            批量编辑时，值以明文显示。
          </p>
          <Textarea
            aria-label={`${label}（.env）`}
            aria-describedby={errorLine ? `${noteId} ${errorId}` : noteId}
            aria-invalid={Boolean(errorLine)}
            value={bulk.text}
            onChange={edit}
            rows={7}
            variant="code"
            spellCheck={false}
            autoComplete="off"
          />
          {errorLine && (
            <p id={errorId} role="alert" className="text-label text-destructive">
              {`检查第 ${errorLine} 行。每行需要一个不重复的键和一个值，例如 KEY=value。`}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" onClick={closeBulk}>
              取消
            </Button>
            <Button size="sm" onClick={apply}>
              完成
            </Button>
          </div>
        </>
      ) : rows.length > 0 ? (
        <ul className="space-y-2">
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
    </section>
  );
});
