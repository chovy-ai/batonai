import { memo, type ReactNode, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ExternalLink, FileCode2 } from '../../icons';
import { Button } from '../button/button';
import { visiblePullRequestBody } from '../markdown/markdown-pr-extensions';
import { PullRequestEditButton } from './pull-request-edit-button';
import { PullRequestMarkdown } from './pull-request-markdown';
import {
  PullRequestMarkdownEditor,
  type PullRequestMarkdownEditorLabels,
} from './pull-request-markdown-editor';
import { PullRequestMetaLine } from './pull-request-meta-line';
import { formatRelativeTime } from './pull-request-presentation';
import type {
  PullRequestTimelineConversationEntryView,
  PullRequestTimelineLabels,
} from './pull-request-timeline-types';

export interface PullRequestTimelineConversationCardProps {
  readonly entry: PullRequestTimelineConversationEntryView;
  readonly repoBaseUrl?: string;
  readonly showPath?: boolean;
  readonly resolveAction?: ReactNode;
  readonly busy?: boolean;
  readonly locale?: string;
  readonly labels: PullRequestTimelineLabels;
  readonly onUpdateComment?: (commentId: number, body: string) => Promise<boolean> | boolean;
  readonly onOpenExternal?: (url: string) => void;
}

export const PullRequestTimelineConversationCard = memo(
  function PullRequestTimelineConversationCard({
    entry,
    repoBaseUrl,
    showPath = true,
    resolveAction = null,
    busy = false,
    locale = 'en-US',
    labels,
    onUpdateComment,
    onOpenExternal,
  }: PullRequestTimelineConversationCardProps) {
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState(entry.body);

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
      setDraft(entry.body);
      setEditing(true);
    });
    const handleCancelEdit = usePersistCallback(() => setEditing(false));
    const handleSaveEdit = usePersistCallback(async () => {
      if (!entry.commentId || !onUpdateComment) {
        return;
      }
      const ok = await onUpdateComment(entry.commentId, draft.trim());
      if (ok !== false) {
        setEditing(false);
      }
    });
    const handleOpenExternal = usePersistCallback(() => {
      if (entry.htmlUrl) {
        onOpenExternal?.(entry.htmlUrl);
      }
    });

    const canEdit = Boolean(entry.canEdit && entry.commentId && onUpdateComment && !editing);
    const visible = visiblePullRequestBody(entry.body);
    const timeText = formatRelativeTime(entry.timestamp, locale);

    return (
      <article className="group py-2">
        <div className="px-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <div className="min-w-0 flex-1">
              <h2 className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-xs">
                <span className="font-semibold text-foreground">
                  {entry.actor?.login ?? 'ghost'}
                </span>
                <span className="text-muted-foreground">
                  {entry.kind === 'review' ? labels.reviewed : labels.commented}
                </span>
                {entry.reviewStateLabel ? (
                  <span className="text-3xs font-medium text-muted-foreground">
                    {entry.reviewStateLabel}
                  </span>
                ) : null}
              </h2>
              <PullRequestMetaLine className="mt-1 flex-wrap text-2xs text-muted-foreground">
                {timeText ? <span>{timeText}</span> : null}
                {showPath && entry.path ? (
                  <span className="inline-flex min-w-0 items-center gap-1">
                    <FileCode2 aria-hidden className="size-3 shrink-0" />
                    <span className="truncate font-mono">{entry.path}</span>
                  </span>
                ) : null}
              </PullRequestMetaLine>
            </div>
            {canEdit ? (
              <PullRequestEditButton
                aria-label={labels.edit}
                disabled={busy}
                onClick={handleStartEdit}
              />
            ) : null}
            {resolveAction}
            {entry.htmlUrl && onOpenExternal ? (
              <Button
                size="icon-xs"
                variant="ghost-muted"
                className="-mr-1 shrink-0"
                aria-label={labels.openOnHost}
                onClick={handleOpenExternal}
              >
                <ExternalLink aria-hidden className="size-3" />
              </Button>
            ) : null}
          </div>
        </div>
        {editing ? (
          <div className="px-2 pt-3 pb-2">
            <PullRequestMarkdownEditor
              value={draft}
              repoBaseUrl={repoBaseUrl}
              busy={busy}
              autoFocus
              minRows={4}
              labels={editorLabels}
              onChange={setDraft}
              onSubmit={handleSaveEdit}
              onCancel={handleCancelEdit}
            />
          </div>
        ) : visible ? (
          <div className="px-2 pt-3 pb-2">
            <PullRequestMarkdown text={visible} repoBaseUrl={repoBaseUrl} />
          </div>
        ) : null}
      </article>
    );
  },
);
