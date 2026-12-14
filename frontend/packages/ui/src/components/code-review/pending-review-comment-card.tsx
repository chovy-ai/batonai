import { type ChangeEvent, type KeyboardEvent, memo, type PointerEvent, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { MessageSquare, Pencil, Trash2 } from '../../icons';
import { Button } from '../button/button';
import { PullRequestMarkdown } from '../pull-request/pull-request-markdown';
import { Textarea } from '../textarea/textarea';
import { isCommentSubmitShortcut } from './comment-submit-shortcut';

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

  const handlePointerDown = usePersistCallback((event: PointerEvent<HTMLDivElement>) => {
    event.stopPropagation();
  });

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
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      event.stopPropagation();
      return;
    }
    if (isCommentSubmitShortcut(event, draft, false)) {
      event.preventDefault();
      handleSave();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      handleCancel();
    }
  });

  const handleRemove = usePersistCallback(() => {
    onRemove(id);
  });

  return (
    <div
      contentEditable={false}
      onPointerDown={handlePointerDown}
      className="mx-3 my-2 rounded-xl border border-dashed border-border/70 bg-background p-3 font-sans text-sm text-foreground shadow-sm"
    >
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <MessageSquare aria-hidden className="size-3.5 shrink-0" />
        <span className="truncate">{pendingBadgeLabel}</span>
        {!editing ? (
          <div className="ms-auto flex shrink-0 items-center gap-0.5">
            <Button size="icon-xs" variant="ghost" aria-label={editLabel} onClick={handleStartEdit}>
              <Pencil aria-hidden className="size-3.5" />
            </Button>
            <Button size="icon-xs" variant="ghost" aria-label={deleteLabel} onClick={handleRemove}>
              <Trash2 aria-hidden className="size-3.5" />
            </Button>
          </div>
        ) : null}
      </div>
      {editing ? (
        <div className="mt-2 flex flex-col gap-2 caret-foreground">
          <Textarea
            value={draft}
            rows={2}
            size="sm"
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
        <div className="mt-2 text-sm leading-relaxed">
          <PullRequestMarkdown text={body} />
        </div>
      )}
    </div>
  );
});
