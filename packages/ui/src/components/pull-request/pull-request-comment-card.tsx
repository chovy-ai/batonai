import { memo, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Pencil, Trash2 } from '../../icons';
import { Button } from '../button/button';
import { PullRequestActorAvatar } from './pull-request-actor-avatar';
import { PullRequestMarkdown } from './pull-request-markdown';
import {
  PullRequestMarkdownEditor,
  type PullRequestMarkdownEditorLabels,
} from './pull-request-markdown-editor';
import { formatRelativeTime, type PullRequestActorView } from './pull-request-presentation';

export interface PullRequestCommentCardLabels {
  readonly edit: string;
  readonly delete: string;
  readonly confirmDelete: string;
  readonly writeTab: string;
  readonly previewTab: string;
  readonly save: string;
  readonly cancel: string;
  readonly placeholder: string;
  readonly emptyPreview: string;
}

export interface PullRequestCommentCardProps {
  readonly commentId: number;
  readonly author?: PullRequestActorView;
  readonly body: string;
  readonly createdAt?: string;
  readonly canModify?: boolean;
  readonly busy?: boolean;
  readonly locale?: string;
  readonly labels: PullRequestCommentCardLabels;
  readonly onUpdate?: (commentId: number, nextBody: string) => Promise<boolean> | boolean;
  readonly onDelete?: (commentId: number) => Promise<boolean> | boolean;
}

function renderCommentActions(params: {
  readonly canEdit: boolean;
  readonly canDelete: boolean;
  readonly confirmingDelete: boolean;
  readonly busy: boolean;
  readonly labels: PullRequestCommentCardLabels;
  readonly onStartEdit: () => void;
  readonly onDeleteClick: () => void;
  readonly onDeleteBlur: () => void;
}) {
  if (!params.canEdit && !params.canDelete) {
    return null;
  }
  return (
    <div className="flex shrink-0 items-center gap-1">
      {params.canEdit ? (
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label={params.labels.edit}
          disabled={params.busy}
          onClick={params.onStartEdit}
        >
          <Pencil aria-hidden className="size-3" />
        </Button>
      ) : null}
      {params.canDelete ? (
        <Button
          size={params.confirmingDelete ? 'xs' : 'icon-xs'}
          variant={params.confirmingDelete ? 'destructive' : 'ghost'}
          aria-label={params.confirmingDelete ? params.labels.confirmDelete : params.labels.delete}
          disabled={params.busy}
          onClick={params.onDeleteClick}
          onBlur={params.onDeleteBlur}
        >
          <Trash2 aria-hidden className="size-3" />
          {params.confirmingDelete ? <span>{params.labels.confirmDelete}</span> : null}
        </Button>
      ) : null}
    </div>
  );
}

export const PullRequestCommentCard = memo(function PullRequestCommentCard({
  commentId,
  author,
  body,
  createdAt = '',
  canModify = false,
  busy = false,
  locale = 'en-US',
  labels,
  onUpdate,
  onDelete,
}: PullRequestCommentCardProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(body);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const editorLabels = useMemo<PullRequestMarkdownEditorLabels>(
    () => ({
      writeTab: labels.writeTab,
      previewTab: labels.previewTab,
      placeholder: labels.placeholder,
      emptyPreview: labels.emptyPreview,
      submit: labels.save,
      cancel: labels.cancel,
    }),
    [labels],
  );

  const handleStartEdit = usePersistCallback(() => {
    setDraft(body);
    setEditing(true);
    setConfirmingDelete(false);
  });

  const handleCancelEdit = usePersistCallback(() => {
    setDraft(body);
    setEditing(false);
  });

  const handleSaveEdit = usePersistCallback(async () => {
    if (!onUpdate) {
      return;
    }
    const ok = await onUpdate(commentId, draft.trim());
    if (ok !== false) {
      setEditing(false);
    }
  });

  const handleDeleteClick = usePersistCallback(async () => {
    if (!onDelete) {
      return;
    }
    if (!confirmingDelete) {
      setConfirmingDelete(true);
      return;
    }
    setConfirmingDelete(false);
    await onDelete(commentId);
  });

  const handleDeleteBlur = usePersistCallback(() => {
    setConfirmingDelete(false);
  });

  const timeLabel = formatRelativeTime(createdAt, locale);
  const canEdit = canModify && !editing && Boolean(onUpdate);
  const canDelete = canModify && !editing && Boolean(onDelete);

  return (
    <article className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3">
      <header className="flex items-center justify-between gap-2 text-xs">
        <div className="flex min-w-0 items-center gap-2">
          <PullRequestActorAvatar actor={author} />
          <span className="truncate font-medium text-foreground">{author?.login ?? 'ghost'}</span>
          {timeLabel ? <span className="shrink-0 text-muted-foreground">{timeLabel}</span> : null}
        </div>
        {renderCommentActions({
          canEdit,
          canDelete,
          confirmingDelete,
          busy,
          labels,
          onStartEdit: handleStartEdit,
          onDeleteClick: handleDeleteClick,
          onDeleteBlur: handleDeleteBlur,
        })}
      </header>
      {editing ? (
        <PullRequestMarkdownEditor
          value={draft}
          busy={busy}
          autoFocus
          labels={editorLabels}
          onChange={setDraft}
          onSubmit={handleSaveEdit}
          onCancel={handleCancelEdit}
        />
      ) : (
        <PullRequestMarkdown text={body} />
      )}
    </article>
  );
});
