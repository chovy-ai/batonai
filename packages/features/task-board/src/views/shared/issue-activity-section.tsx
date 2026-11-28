import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, RelativeTime } from '@batonai/ui/components';
import { ChevronDown, ChevronRight } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { ITaskBoardService } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { IssueCommentsSection } from './issue-comments-section';
import { IssueExecutionStream } from './issue-execution-stream';

interface IssueActivitySectionProps {
  readonly issueId: string;
  readonly compact?: boolean;
  readonly selectedTaskId?: string;
}

export const IssueActivitySection = observer(function IssueActivitySection({
  issueId,
  compact = false,
  selectedTaskId,
}: IssueActivitySectionProps) {
  const service = useService(ITaskBoardService);
  const t = useTranslator(taskBoardMessages);
  const [expanded, setExpanded] = useState(false);
  const toggle = usePersistCallback(() => setExpanded((value) => !value));
  const run = usePersistCallback(() => {
    void service.runIssue(issueId);
  });
  const rerun = usePersistCallback(() => {
    void service.rerunIssue(issueId);
  });
  const stop = usePersistCallback((taskId: string) => {
    void service.cancelIssueTask(issueId, taskId);
  });
  const resolve = usePersistCallback((commentId: string, resolved: boolean) => {
    void service.resolveComment(issueId, commentId, resolved);
  });
  const remove = usePersistCallback((commentId: string) => {
    void service.deleteComment(issueId, commentId);
  });
  const detail = service.issueDetail(issueId);
  if (!detail?.issue) {
    return null;
  }
  const activities = detail.activities;
  const history = activities.length > 0 && (
    <Button size="inline-compact" variant="subtle" onClick={toggle} aria-expanded={expanded}>
      {expanded ? (
        <ChevronDown size={12} aria-hidden="true" />
      ) : (
        <ChevronRight size={12} aria-hidden="true" />
      )}
      <span className="text-caption font-normal">
        {t('activityCount', { count: activities.length })}
      </span>
    </Button>
  );
  return (
    <section id={`activity-${issueId}`} className="flex flex-col">
      <div className="flex min-h-5 items-center justify-between">
        <h3
          className={compact ? 'text-task-body font-semibold' : 'text-task-section font-semibold'}
        >
          {t('activityHeading')}
        </h3>
        {compact && history}
      </div>
      {!compact && <div className="mt-2 flex h-3.5 self-start">{history}</div>}
      {expanded && (
        <ol className="mt-2.25 space-y-2 text-caption text-muted-foreground">
          {activities.map((activity) => (
            <li key={activity.activityId} className="flex items-start justify-between gap-3">
              <span>{activity.details || activity.action}</span>
              <RelativeTime value={activity.createdAt} />
            </li>
          ))}
        </ol>
      )}
      <div className={compact ? 'mt-1.5' : 'mt-2.25'}>
        <IssueCommentsSection
          comments={detail.orderedComments}
          agents={service.board.agents}
          compact={compact}
          hideHeading
          onResolve={resolve}
          onDelete={remove}
        />
      </div>
      <div className="pt-2.25">
        <IssueExecutionStream
          issueId={issueId}
          tasks={detail.tasks}
          activeTask={detail.activeTask}
          latestTask={detail.latestTask}
          selectedTaskId={selectedTaskId}
          agents={service.board.agents}
          hasAgentAssignee={
            detail.issue.assigneeKind === 'agent' && Boolean(detail.issue.assigneeId)
          }
          runningAction={detail.runningAction}
          variant={compact ? 'peek' : 'detail'}
          onRun={run}
          onRerun={rerun}
          onStop={stop}
        />
      </div>
    </section>
  );
});
