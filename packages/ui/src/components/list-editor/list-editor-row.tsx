import { type MouseEventHandler, memo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Pencil, Trash } from '../../icons';
import { Button } from '../button/button';

export const ListEditorRow = memo(function ListEditorRow({
  item,
  index,
  readOnly,
  disabled,
  onEdit,
  onRemove,
}: {
  item: string;
  index: number;
  readOnly: boolean;
  disabled: boolean;
  onEdit: MouseEventHandler<HTMLButtonElement>;
  onRemove: MouseEventHandler<HTMLButtonElement>;
}) {
  const t = useTranslator(uiMessages);
  return (
    <>
      <code className="min-w-0 flex-1 font-mono text-caption/5 wrap-anywhere">{item}</code>
      {!readOnly && (
        <div className="flex shrink-0 gap-0.5">
          <Button
            aria-label={t('listEditorEditItem', { index: index + 1 })}
            size="icon-sm"
            variant="ghost"
            data-index={index}
            onClick={onEdit}
            disabled={disabled}
          >
            <Pencil aria-hidden="true" />
          </Button>
          <Button
            aria-label={t('listEditorDeleteItem', { index: index + 1 })}
            size="icon-sm"
            variant="ghost"
            data-index={index}
            onClick={onRemove}
            disabled={disabled}
          >
            <Trash aria-hidden="true" />
          </Button>
        </div>
      )}
    </>
  );
});
