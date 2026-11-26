import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Avatar,
  Badge,
  Button,
  ConversationMarkdown,
  RelativeTime,
  Tooltip,
} from '@batonai/ui/components';
import { Check, Trash } from '@batonai/ui/icons';
import { memo } from 'react';
import type { Agent, IssueComment } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { AgentProviderIcon } from './agent-provider-icon';
import { formatUserDisplayName } from './issue-format';

export interface IssueCommentItemProps {
  readonly comment: IssueComment;
  readonly agent?: Agent;
  readonly compact?: boolean;
  readonly onResolve?: (commentId: string, resolved: boolean) => void;
  readonly onDelete?: (commentId: string) => void;
}

export const IssueCommentItem = memo(function IssueCommentItem({
  comment,
  agent,
  compact = false,
  onResolve,
  onDelete,
}: IssueCommentItemProps) {
  const t = useTranslator(taskBoardMessages);
  const resolved = Boolean(comment.resolvedAt);

  const authorName =
    comment.authorKind === 'agent'
      ? (agent?.name ?? comment.authorId ?? 'Agent')
      : comment.authorKind === 'system'
        ? t('systemAuthor')
        : formatUserDisplayName(comment.authorId, t('userAuthor'));

  const handleResolve = usePersistCallback(() => {
    onResolve?.(comment.commentId, !resolved);
  });

  const handleDelete = usePersistCallback(() => {
    onDelete?.(comment.commentId);
  });

  return (
    <article
      className={
        compact
          ? 'group flex flex-col gap-1 rounded-lg border border-border bg-card px-3 py-2.5'
          : 'group flex flex-col gap-1.5 rounded-lg border border-border bg-sidebar px-3.5 py-2.5'
      }
    >
      <header className="flex items-center justify-between gap-2 text-micro text-muted-foreground">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-caption font-semibold text-foreground">
            {comment.authorKind === 'agent' ? (
              <AgentProviderIcon provider={agent?.provider} size={compact ? 12 : 13} />
            ) : comment.authorKind === 'user' ? (
              <Avatar
                name={authorName}
                fallback={authorName.slice(0, 1)}
                size="2xs"
                tone="accent"
                decorative
              />
            ) : null}
            {authorName}
          </span>
          <RelativeTime value={comment.createdAt} />
          {resolved && (
            <Badge variant="success" size="xs">
              {t('commentResolved')}
            </Badge>
          )}
        </div>
        {(onResolve || onDelete) && (
          <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
            {onResolve && (
              <Tooltip content={resolved ? t('reopenComment') : t('resolveComment')}>
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label={resolved ? t('reopenComment') : t('resolveComment')}
                  onClick={handleResolve}
                >
                  <Check size={12} aria-hidden="true" />
                </Button>
              </Tooltip>
            )}
            {onDelete && (
              <Tooltip content={t('deleteComment')}>
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label={t('deleteComment')}
                  onClick={handleDelete}
                >
                  <Trash size={12} aria-hidden="true" />
                </Button>
              </Tooltip>
            )}
          </div>
        )}
      </header>
      <div className="text-caption leading-snug text-foreground/85">
        <ConversationMarkdown text={comment.content} appearance="compact" />
      </div>
    </article>
  );
});
