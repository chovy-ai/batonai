import { type ChangeEvent, type KeyboardEvent, memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Pencil, Trash2 } from '../../icons';
import { Badge } from '../badge/badge';
import { Button } from '../button/button';
import { PullRequestMarkdown } from '../pull-request/pull-request-markdown';
import { Textarea } from '../textarea/textarea';

export interface PendingReviewCommentCardProps {
  readonly id: string;
  readonly body: string;
  readonly pendingBadgeLabel: string;
  readonly editLabel: string;
  readonly deleteLabel: string;
  readonly saveLabel: string;
  readonly cancelLabel: string;
  readonly onUpdate: (id: string, nextBody: string) => void;
  readonly onRemove: (id: string) => void;
}

export const PendingReviewCommentCard = memo(function PendingReviewCommentCard({
  id,
  body,
  pendingBadgeLabel,
  editLabel,
  deleteLabel,
  saveLabel,
  cancelLabel,
  onUpdate,
  onRemove,
}: PendingReviewCommentCardProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(body);

  const handleStartEdit = usePersistCallback(() => {
    setDraft(body);
    setEditing(true);
  });

  const handleCancel = usePersistCallback(() => {
    setDraft(body);
    setEditing(false);
  });

  const handleChange = usePersistCallback((event: ChangeEvent<HTMLTextAreaElement>) => {
    setDraft(event.currentTarget.value);
  });

  const handleSave = usePersistCallback(() => {
    const trimmed = draft.trim();
    if (!trimmed) {
      return;
    }
    onUpdate(id, trimmed);
    setEditing(false);
  });

  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault();
      handleSave();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      handleCancel();
    }
  });

  const handleRemove = usePersistCallback(() => {
    onRemove(id);
  });

  return (
    <div className="my-1.5 flex flex-col gap-2 rounded-lg border border-border bg-warning-surface p-3 font-sans text-foreground">
      <div className="flex items-center justify-between gap-2 text-xs">
        <Badge size="sm" variant="warning">
          {pendingBadgeLabel}
        </Badge>
        {!editing ? (
          <div className="flex items-center gap-1">
            <Button size="icon-xs" variant="ghost" aria-label={editLabel} onClick={handleStartEdit}>
              <Pencil aria-hidden className="size-3" />
            </Button>
            <Button size="icon-xs" variant="ghost" aria-label={deleteLabel} onClick={handleRemove}>
              <Trash2 aria-hidden className="size-3" />
            </Button>
          </div>
        ) : null}
      </div>
      {editing ? (
        <div className="flex flex-col gap-2">
          <Textarea
            value={draft}
            rows={2}
            autoFocus
            aria-label={editLabel}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            className="min-h-14 resize-y text-xs"
          />
          <div className="flex justify-end gap-1.5">
            <Button size="xs" variant="ghost" onClick={handleCancel}>
              {cancelLabel}
            </Button>
            <Button
              size="xs"
              variant="default"
              disabled={draft.trim().length === 0}
              onClick={handleSave}
            >
              {saveLabel}
            </Button>
          </div>
        </div>
      ) : (
        <PullRequestMarkdown text={body} />
      )}
    </div>
  );
});
