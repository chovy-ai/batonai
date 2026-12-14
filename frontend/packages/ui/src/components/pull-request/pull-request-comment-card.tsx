import { memo, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { visiblePullRequestBody } from '../markdown/markdown-pr-extensions';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { PullRequestCommentBody } from './pull-request-comment-body';
import { PullRequestCommentCardActions } from './pull-request-comment-card-actions';
import {
  formatCommentLocation,
  type PullRequestCommentCardLabels,
  type PullRequestCommentCardProps,
} from './pull-request-comment-card-types';
import { PullRequestCommentIdentity } from './pull-request-comment-identity';
import {
  PullRequestMarkdownEditor,
  type PullRequestMarkdownEditorLabels,
} from './pull-request-markdown-editor';
import { PullRequestReviewOutcomeBadge } from './pull-request-review-outcome-badge';

export type { PullRequestCommentCardLabels, PullRequestCommentCardProps };

export const PullRequestCommentCard = memo(function PullRequestCommentCard({
  commentId,
  scopeKey = '',
  author,
  body,
  createdAt = '',
  updatedAt,
  htmlUrl,
  repoBaseUrl,
  outcome,
  outcomeLabel,
  reviewStateLabel,
  locationPath,
  locationLine,
  isOutdated = false,
  headerActions,
  canModify = false,
  busy = false,
  locale = 'en-US',
  labels,
  onUpdate,
  onDelete,
  onOpenExternal,
}: PullRequestCommentCardProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(body);

  const editorLabels = useMemo<PullRequestMarkdownEditorLabels>(
    () => ({
      writeTab: labels.writeTab,
      previewTab: labels.previewTab,
      placeholder: labels.placeholder,
      emptyPreview: labels.emptyPreview,
      submit: labels.save,
      saving: labels.saving,
      cancel: labels.cancel,
    }),
    [labels],
  );

  const handleStartEdit = usePersistCallback(() => {
    setDraft(body);
    setEditing(true);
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

  const handleDelete = usePersistCallback(() => {
    if (onDelete) {
      void onDelete(commentId);
    }
  });

  const canEdit = canModify && !editing && Boolean(onUpdate);
  const canDelete = canModify && !editing && Boolean(onDelete);
  const visible = visiblePullRequestBody(body);
  const locationLabel = formatCommentLocation(locationPath, locationLine);
  const showBodyRow = !editing && (visible !== null || canEdit || canDelete);

  return (
    <article className="group rounded-lg border border-border/60 bg-background">
      <header className="flex flex-wrap items-baseline gap-2 rounded-t-lg bg-muted/25 px-3 py-2.5">
        <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <PullRequestCommentIdentity
            author={author}
            createdAt={createdAt}
            updatedAt={updatedAt}
            htmlUrl={htmlUrl}
            locale={locale}
            openProfileLabel={labels.openProfile}
            openOnHostLabel={labels.openOnHost}
            editedLabel={labels.edited}
            onOpenExternal={onOpenExternal}
          />
          {outcome && outcomeLabel ? (
            <PullRequestReviewOutcomeBadge outcome={outcome} label={outcomeLabel} />
          ) : null}
          {!outcome && reviewStateLabel ? <span>{reviewStateLabel}</span> : null}
        </div>
        {headerActions}
      </header>
      {locationLabel ? (
        <div className="mt-2 flex min-w-0 items-center gap-2 px-3 text-xs text-muted-foreground">
          <SharedTooltipTrigger label={locationLabel}>
            <span className="truncate font-mono">{locationLabel}</span>
          </SharedTooltipTrigger>
          {isOutdated ? <span className="shrink-0">{labels.outdated ?? 'Outdated'}</span> : null}
        </div>
      ) : null}
      {editing ? (
        <PullRequestMarkdownEditor
          className="px-3 py-3"
          value={draft}
          repoBaseUrl={repoBaseUrl}
          busy={busy}
          autoFocus
          labels={editorLabels}
          onChange={setDraft}
          onSubmit={handleSaveEdit}
          onCancel={handleCancelEdit}
        />
      ) : null}
      {showBodyRow ? (
        <div className="flex items-start gap-1 px-3 py-3">
          {visible !== null ? (
            <PullRequestCommentBody
              expandedKey={`${scopeKey}:comment:${commentId}`}
              className="min-w-0 flex-1"
              text={visible}
              repoBaseUrl={repoBaseUrl}
              showFullLabel={labels.showFullComment}
              showLessLabel={labels.showLess}
            />
          ) : (
            <span className="min-w-0 flex-1" />
          )}
          <PullRequestCommentCardActions
            scopeKey={`${scopeKey}:${commentId}`}
            canEdit={canEdit}
            canDelete={canDelete}
            busy={busy}
            editLabel={labels.edit}
            deleteLabel={labels.delete}
            confirmDeleteLabel={labels.confirmDelete}
            onStartEdit={handleStartEdit}
            onDelete={handleDelete}
          />
        </div>
      ) : null}
    </article>
  );
});
