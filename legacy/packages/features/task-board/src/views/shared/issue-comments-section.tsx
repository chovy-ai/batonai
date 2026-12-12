import { useTranslator } from '@batonai/ui';
import { observer } from 'mobx-react-lite';
import type { Agent, IssueComment } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { IssueCommentItem } from './issue-comment-item';

export interface IssueCommentsSectionProps {
  readonly comments: readonly IssueComment[];
  readonly agents: ReadonlyMap<string, Agent>;
  readonly compact?: boolean;
  readonly hideHeading?: boolean;
  readonly onResolve?: (commentId: string, resolved: boolean) => void;
  readonly onDelete?: (commentId: string) => void;
}

export const IssueCommentsSection = observer(function IssueCommentsSection({
  comments,
  agents,
  compact = false,
  hideHeading = false,
  onResolve,
  onDelete,
}: IssueCommentsSectionProps) {
  const t = useTranslator(taskBoardMessages);

  if (hideHeading && comments.length === 0) {
    return null;
  }

  return (
    <section className="flex flex-col gap-3">
      {!hideHeading && (
        <h3 className="text-caption font-semibold text-foreground">{t('commentsSection')}</h3>
      )}
      {comments.length === 0 ? (
        <p className="text-caption text-muted-foreground">{t('noComments')}</p>
      ) : (
        <div className="flex flex-col gap-3">
          {comments.map((comment) => {
            const agent =
              comment.authorKind === 'agent' && comment.authorId
                ? agents.get(comment.authorId)
                : undefined;
            return (
              <IssueCommentItem
                key={comment.commentId}
                comment={comment}
                agent={agent}
                agents={agents}
                compact={compact}
                onResolve={onResolve}
                onDelete={onDelete}
              />
            );
          })}
        </div>
      )}
    </section>
  );
});
