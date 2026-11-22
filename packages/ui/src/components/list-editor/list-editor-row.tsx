import { type MouseEventHandler, memo } from 'react';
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
  return (
    <>
      <code className="min-w-0 flex-1 font-mono text-caption/5 wrap-anywhere">{item}</code>
      {!readOnly && (
        <div className="flex shrink-0 gap-0.5">
          <Button
            aria-label={`编辑第 ${index + 1} 项`}
            size="icon-sm"
            variant="ghost"
            data-index={index}
            onClick={onEdit}
            disabled={disabled}
          >
            <Pencil aria-hidden="true" />
          </Button>
          <Button
            aria-label={`删除第 ${index + 1} 项`}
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
