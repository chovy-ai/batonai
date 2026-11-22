import { type ChangeEvent, memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Eye, EyeOff, Trash } from '../../icons';
import { Button } from '../button/button';
import { Input } from '../input/input';
import type { KeyValueRow } from './env-text';

interface KeyValueEditorRowProps {
  row: KeyValueRow;
  index: number;
  hideValues: boolean;
  readOnly: boolean;
  onChange: (row: KeyValueRow) => void;
  onRemove: (id: string) => void;
}

export const KeyValueEditorRow = memo(function KeyValueEditorRow({
  row,
  index,
  hideValues,
  readOnly,
  onChange,
  onRemove,
}: KeyValueEditorRowProps) {
  const [revealed, setRevealed] = useState(false);
  const hidden = hideValues && !revealed;
  const toggle = usePersistCallback(() => setRevealed((value) => !value));
  const changeKey = usePersistCallback((event: ChangeEvent<HTMLInputElement>) =>
    onChange({ ...row, key: event.currentTarget.value }),
  );
  const changeValue = usePersistCallback((event: ChangeEvent<HTMLInputElement>) =>
    onChange({ ...row, value: event.currentTarget.value }),
  );
  const remove = usePersistCallback(() => onRemove(row.id));

  return (
    <li className="flex min-w-0 flex-wrap items-center gap-2">
      <div className="w-2/5 min-w-24">
        <Input
          appearance="code"
          placeholder="KEY"
          aria-label={`键 ${index + 1}`}
          value={row.key}
          onChange={changeKey}
          autoComplete="off"
          spellCheck={false}
          readOnly={readOnly}
        />
      </div>
      <div className="relative min-w-24 flex-1">
        <Input
          appearance={hideValues ? 'code-with-action' : 'code'}
          placeholder="值"
          aria-label={`值 ${index + 1}`}
          type={hidden ? 'password' : 'text'}
          value={row.value}
          onChange={changeValue}
          autoComplete="off"
          spellCheck={false}
          readOnly={readOnly}
        />
        {hideValues && (
          <span className="absolute top-1/2 right-0.5 -translate-y-1/2">
            <Button
              aria-label={hidden ? '显示值' : '隐藏值'}
              variant="ghost"
              size="icon-xs"
              onClick={toggle}
            >
              {hidden ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
            </Button>
          </span>
        )}
      </div>
      {!readOnly && (
        <Button
          aria-label={`删除 ${row.key || `第 ${index + 1} 行`}`}
          variant="ghost"
          size="icon-sm"
          onClick={remove}
        >
          <Trash aria-hidden="true" />
        </Button>
      )}
    </li>
  );
});
