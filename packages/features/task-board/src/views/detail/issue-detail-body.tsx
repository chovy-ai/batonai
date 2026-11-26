import { useTranslator } from '@batonai/ui';
import { Separator } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import type {
  Agent,
  Issue,
  IssueComment,
  IssueStatus,
  IssueTask,
} from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { IssueCommentComposer } from '../shared/issue-comment-composer';
import { IssueCommentsSection } from '../shared/issue-comments-section';
import { IssueDescriptionSection } from '../shared/issue-description-section';
import { IssueExecutionStream } from '../shared/issue-execution-stream';
import { IssueSubIssuesSection } from './issue-sub-issues-section';
import { IssueTitleHeader } from './issue-title-header';

export interface IssueDetailBodyProps {
  readonly issue: Issue;
  readonly statuses: readonly IssueStatus[];
  readonly agents: ReadonlyMap<string, Agent>;
  readonly subIssues: readonly Issue[];
  readonly tasks: readonly IssueTask[];
  readonly activeTask?: IssueTask;
  readonly latestTask?: IssueTask;
  readonly selectedTaskId?: string;
  readonly comments: readonly IssueComment[];
  readonly runningAction: boolean;
  readonly commentSubmitting?: boolean;
  readonly onSaveTitle: (title: string) => Promise<void> | void;
  readonly onSaveDescription: (description: string) => Promise<void> | void;
  readonly onOpenIssue: (issueId: string) => void;
  readonly onCreateSubIssue: (title: string) => Promise<void> | void;
  readonly onToggleSubStatus: (sub: Issue, nextStatus: string) => void;
  readonly onRun: () => void;
  readonly onRerun: () => void;
  readonly onStopTask: (taskId: string) => void;
  readonly onResolveComment: (commentId: string, resolved: boolean) => void;
  readonly onDeleteComment: (commentId: string) => void;
  readonly onAddComment: (content: string) => Promise<void> | void;
}

export const IssueDetailBody = observer(function IssueDetailBody({
  issue,
  statuses,
  agents,
  subIssues,
  tasks,
  activeTask,
  latestTask,
  selectedTaskId,
  comments,
  runningAction,
  commentSubmitting,
  onSaveTitle,
  onSaveDescription,
  onOpenIssue,
  onCreateSubIssue,
  onToggleSubStatus,
  onRun,
  onRerun,
  onStopTask,
  onResolveComment,
  onDeleteComment,
  onAddComment,
}: IssueDetailBodyProps) {
  const t = useTranslator(taskBoardMessages);
  const assignedAgent =
    issue.assigneeKind === 'agent' && issue.assigneeId ? agents.get(issue.assigneeId) : undefined;
  const composerPlaceholder = assignedAgent
    ? t('commentPlaceholderDetail', { name: assignedAgent.name })
    : t('commentPlaceholder');

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="baton-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-9 pt-3.5 pb-4">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <IssueTitleHeader
              key={`title-${issue.issueId}`}
              title={issue.title}
              onSave={onSaveTitle}
            />
            <IssueDescriptionSection
              key={`desc-${issue.issueId}`}
              description={issue.description}
              paths={issue.paths}
              rows={5}
              hideHeader
              onSave={onSaveDescription}
            />
          </div>

          <Separator />

          <IssueSubIssuesSection
            parentIssue={issue}
            subIssues={subIssues}
            statuses={statuses}
            agents={agents}
            onOpenIssue={onOpenIssue}
            onCreateSubIssue={onCreateSubIssue}
            onToggleStatus={onToggleSubStatus}
          />

          <Separator />

          <div className="flex flex-col gap-2.5">
            <h3 className="text-caption font-semibold text-foreground">
              {t('activityAndLiveExecution')}
            </h3>
            <IssueExecutionStream
              issueId={issue.issueId}
              tasks={tasks}
              activeTask={activeTask}
              latestTask={latestTask}
              selectedTaskId={selectedTaskId}
              agents={agents}
              hasAgentAssignee={issue.assigneeKind === 'agent' && Boolean(issue.assigneeId)}
              runningAction={runningAction}
              variant="detail"
              onRun={onRun}
              onRerun={onRerun}
              onStop={onStopTask}
            />
            <IssueCommentsSection
              comments={comments}
              agents={agents}
              hideHeading
              onResolve={onResolveComment}
              onDelete={onDeleteComment}
            />
          </div>
        </div>
      </div>

      <div className="shrink-0 px-9 pt-1.5 pb-3.5">
        <div className="mx-auto w-full max-w-3xl">
          <IssueCommentComposer
            submitting={commentSubmitting}
            placeholder={composerPlaceholder}
            onSubmit={onAddComment}
          />
        </div>
      </div>
    </div>
  );
});
