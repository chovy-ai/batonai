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
import { IssueActivitySection } from '../shared/issue-activity-section';
import { IssueCommentComposer } from '../shared/issue-comment-composer';
import { IssueDescriptionSection } from '../shared/issue-description-section';
import { IssueSubIssuesSection } from './issue-sub-issues-section';
import { IssueThreadMinimap } from './issue-thread-minimap';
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
  activeTask,
  selectedTaskId,
  commentSubmitting,
  onSaveTitle,
  onSaveDescription,
  onOpenIssue,
  onCreateSubIssue,
  onToggleSubStatus,
  onAddComment,
}: IssueDetailBodyProps) {
  const t = useTranslator(taskBoardMessages);
  const assignedAgent =
    issue.assigneeKind === 'agent' && issue.assigneeId ? agents.get(issue.assigneeId) : undefined;
  const composerPlaceholder = t('commentPlaceholder');

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      <IssueThreadMinimap issueId={issue.issueId} selectedTaskId={selectedTaskId} />
      <div
        data-slot="issue-thread-scroll"
        className="baton-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain pl-9 pr-13.5 pt-2 pb-4"
      >
        <div className="mx-auto flex w-full max-w-180 flex-col">
          <div
            id={`title-${issue.issueId}`}
            className="flex flex-col gap-(--baton-task-title-description-gap)"
          >
            <IssueTitleHeader
              key={`title-${issue.issueId}`}
              title={issue.title}
              onSave={onSaveTitle}
            />
            <div id={`description-${issue.issueId}`}>
              <IssueDescriptionSection
                key={`desc-${issue.issueId}`}
                description={issue.description}
                paths={issue.paths}
                rows={5}
                hideHeader
                onSave={onSaveDescription}
              />
            </div>
          </div>

          <div className="h-5.25" />

          <IssueSubIssuesSection
            parentIssue={issue}
            subIssues={subIssues}
            statuses={statuses}
            agents={agents}
            onOpenIssue={onOpenIssue}
            onCreateSubIssue={onCreateSubIssue}
            onToggleStatus={onToggleSubStatus}
          />

          <div className="pt-3.5 pb-1.5">
            <Separator tone="subtle" />
          </div>

          <IssueActivitySection issueId={issue.issueId} selectedTaskId={selectedTaskId} />
        </div>
      </div>

      <div className="shrink-0 pl-9 pr-13.5 pt-1.5 pb-4">
        <div className="mx-auto w-full max-w-180">
          <IssueCommentComposer
            submitting={commentSubmitting}
            placeholder={composerPlaceholder}
            assignedAgentName={assignedAgent?.name}
            assignedAgentProvider={assignedAgent?.provider}
            running={Boolean(activeTask)}
            onSubmit={onAddComment}
          />
        </div>
      </div>
    </div>
  );
});
