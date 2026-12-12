import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Avatar,
  Badge,
  Button,
  ConversationMarkdown,
  DropdownMenu,
  type MenuEntry,
  RelativeTime,
  TaskCommentCard,
  TaskPill,
  Tooltip,
} from '@batonai/ui/components';
import { Check, Ellipsis, Link, Trash } from '@batonai/ui/icons';
import { memo, useMemo } from 'react';
import type { Agent, IssueComment } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { AgentProviderIcon } from './agent-provider-icon';
import { formatUserDisplayName } from './issue-format';

export interface IssueCommentItemProps {
  readonly comment: IssueComment;
  readonly agent?: Agent;
  readonly compact?: boolean;
  readonly agents?: ReadonlyMap<string, Agent>;
  readonly onResolve?: (commentId: string, resolved: boolean) => void;
  readonly onDelete?: (commentId: string) => void;
}

export const IssueCommentItem = memo(function IssueCommentItem({
  comment,
  agent,
  agents,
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

  const mentionAgent = [...(agents?.values() ?? [])].find((value) =>
    comment.content.startsWith(`@${value.name} `),
  );
  const text = mentionAgent ? comment.content.slice(mentionAgent.name.length + 2) : comment.content;
  const copyLink = usePersistCallback(() => {
    void navigator.clipboard?.writeText(
      `${location.origin}/tasks/${comment.issueId}#comment-${comment.commentId}`,
    );
  });
  const menu: MenuEntry[] = useMemo(
    () => [
      ...(onResolve
        ? [
            {
              id: 'resolve',
              label: resolved ? t('reopenComment') : t('resolveComment'),
              icon: <Check size={13} aria-hidden="true" />,
              onSelect: handleResolve,
            },
          ]
        : []),
      ...(onDelete
        ? [
            {
              id: 'delete',
              label: t('deleteComment'),
              icon: <Trash size={13} aria-hidden="true" />,
              variant: 'destructive' as const,
              onSelect: handleDelete,
            },
          ]
        : []),
    ],
    [onResolve, onDelete, resolved, t],
  );
  return (
    <TaskCommentCard
      compact={compact}
      id={`comment-${comment.commentId}`}
      author={authorName}
      timestamp={
        <>
          <RelativeTime value={comment.createdAt} live />
          {resolved && (
            <Badge variant="success" size="xs">
              {t('commentResolved')}
            </Badge>
          )}
        </>
      }
      avatar={
        comment.authorKind === 'agent' ? (
          <AgentProviderIcon provider={agent?.provider} size={14} />
        ) : comment.authorKind === 'user' ? (
          <Avatar
            name={authorName}
            fallback={authorName.slice(0, 1)}
            size="micro"
            tone="accent"
            decorative
          />
        ) : undefined
      }
      mention={
        mentionAgent && <TaskPill variant="info" size="mention" label={`@${mentionAgent.name}`} />
      }
      actions={
        <>
          <Tooltip content={t('copyIssueLink')}>
            <Button
              size="icon-2xs"
              variant="subtle"
              aria-label={t('copyIssueLink')}
              onClick={copyLink}
            >
              <Link size={13} aria-hidden="true" className="size-3.25" />
            </Button>
          </Tooltip>
          {menu.length > 0 && (
            <DropdownMenu
              items={menu}
              trigger={
                <Button size="icon-2xs" variant="subtle" aria-label={t('moreActions')}>
                  <Ellipsis size={13} aria-hidden="true" className="size-3.25" />
                </Button>
              }
            />
          )}
        </>
      }
    >
      <ConversationMarkdown
        text={text}
        appearance="document"
        className="inline font-sans text-task-body leading-5.25 [&>p]:inline"
      />
    </TaskCommentCard>
  );
});
