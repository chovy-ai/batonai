import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { FileText, X } from '../../icons';
import { Button } from '../button/button';
import type { ComposerAttachment } from './conversation-composer-types';

export const ComposerAttachments = memo(function ComposerAttachments({
  items,
  onRemove,
  onRestorePaste,
  readOnly,
}: {
  items: readonly ComposerAttachment[];
  onRemove?: (id: string) => void;
  onRestorePaste?: (id: string) => void;
  readOnly: boolean;
}) {
  const remove = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    onRemove?.(event.currentTarget.value);
  });
  const restore = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    onRestorePaste?.(event.currentTarget.value);
  });
  return (
    <ul aria-label="附件" className="flex min-w-0 flex-wrap gap-2 px-1 pt-1">
      {items.map(({ id, name, foldedPaste }) => (
        <li
          key={id}
          className="flex min-w-0 max-w-full items-center gap-1.5 rounded-md border border-border bg-muted px-2 text-caption"
        >
          <FileText className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="min-w-0 truncate">{name}</span>
          {foldedPaste && onRestorePaste && !readOnly && (
            <Button size="xs" variant="ghost" value={id} onClick={restore}>
              展开到输入框
            </Button>
          )}
          {onRemove && !readOnly && (
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={`移除附件 ${name}`}
              value={id}
              onClick={remove}
            >
              <X aria-hidden="true" />
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
});
