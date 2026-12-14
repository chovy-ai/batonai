import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Trash2 } from '../../icons';
import { Button } from '../button/button';
import { PullRequestEditButton } from './pull-request-edit-button';
import { useInlineActionConfirm } from './use-inline-action-confirm';

export interface PullRequestCommentCardActionsProps {
  readonly scopeKey: string;
  readonly canEdit: boolean;
  readonly canDelete: boolean;
  readonly busy: boolean;
  readonly editLabel: string;
  readonly deleteLabel: string;
  readonly confirmDeleteLabel: string;
  readonly onStartEdit: () => void;
  readonly onDelete: () => void;
}

export const PullRequestCommentCardActions = memo(function PullRequestCommentCardActions({
  scopeKey,
  canEdit,
  canDelete,
  busy,
  editLabel,
  deleteLabel,
  confirmDeleteLabel,
  onStartEdit,
  onDelete,
}: PullRequestCommentCardActionsProps) {
  const confirm = useInlineActionConfirm(scopeKey);
  const deleteArmed = confirm.isArmed('delete');

  const handleStartEdit = usePersistCallback(() => {
    confirm.disarm();
    onStartEdit();
  });

  const handleDeleteClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    confirm.trigger('delete', event.currentTarget, onDelete);
  });

  if (!canEdit && !canDelete) {
    return null;
  }

  return (
    <div className="flex shrink-0 items-center gap-0.5">
      {canEdit ? (
        <PullRequestEditButton aria-label={editLabel} disabled={busy} onClick={handleStartEdit} />
      ) : null}
      {canDelete ? (
        <span
          className={
            deleteArmed
              ? 'flex shrink-0 opacity-100'
              : 'flex shrink-0 opacity-0 transition-opacity pointer-coarse:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100 focus-within:opacity-100'
          }
        >
          <Button
            ref={confirm.getRef('delete')}
            size={deleteArmed ? 'xs' : 'icon-xs'}
            variant={deleteArmed ? 'destructive-outline' : 'ghost-muted'}
            aria-label={deleteArmed ? confirmDeleteLabel : deleteLabel}
            disabled={busy}
            onClick={handleDeleteClick}
            onBlur={confirm.disarm}
          >
            <Trash2 aria-hidden className="size-3" />
            {deleteArmed ? <span>{confirmDeleteLabel}</span> : null}
          </Button>
        </span>
      ) : null}
    </div>
  );
});
