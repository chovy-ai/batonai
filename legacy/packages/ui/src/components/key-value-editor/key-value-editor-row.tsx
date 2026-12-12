import { type ChangeEvent, memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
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
  const t = useTranslator(uiMessages);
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
    <li className="flex min-w-0 flex-wrap items-center gap-2 px-4 py-3">
      <div className="w-2/5 min-w-24">
        <Input
          appearance="code"
          placeholder="KEY"
          aria-label={t('keyValueKeyLabel', { index: index + 1 })}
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
          placeholder={t('keyValueValuePlaceholder')}
          aria-label={t('keyValueValueLabel', { index: index + 1 })}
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
              aria-label={hidden ? t('keyValueShowValue') : t('keyValueHideValue')}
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
          aria-label={t('keyValueDeleteRow', {
            target: row.key || t('keyValueRowIndex', { index: index + 1 }),
          })}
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
