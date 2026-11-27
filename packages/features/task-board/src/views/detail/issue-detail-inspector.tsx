import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { observer } from 'mobx-react-lite';
import {
  type Issue,
  ITaskBoardService,
  type UpdateIssuePatch,
} from '../../task-board/task-board.interface';
import { IssuePropertyPanel } from '../shared/issue-property-panel';

export interface IssueDetailInspectorProps {
  readonly issueId: string;
  readonly issue: Issue;
  readonly selectedTaskId?: string;
  readonly onSelectTask: (taskId: string) => void;
}

const EMPTY_LIST: readonly never[] = [];

export const IssueDetailInspector = observer(function IssueDetailInspector({
  issueId,
  issue,
  selectedTaskId,
  onSelectTask,
}: IssueDetailInspectorProps) {
  const service = useService(ITaskBoardService);
  const { board, projects } = service;
  const detail = service.issueDetail(issueId);

  const handleUpdate = usePersistCallback((patch: UpdateIssuePatch) => {
    void service.updateIssue(issueId, patch);
  });
  const handleSetLabels = usePersistCallback((labelIds: readonly string[]) => {
    void service.setIssueLabels(issueId, labelIds);
  });
  const handleOpenWorktree = usePersistCallback(() => service.openIssueWorktree(issueId));
  const handleRemoveWorktree = usePersistCallback(() => {
    void service.removeIssueWorktree(issueId);
  });

  return (
    <IssuePropertyPanel
      issue={issue}
      statuses={board.visibleStatuses}
      agents={board.orderedAgents}
      projects={projects.activeProjects}
      availableLabels={board.availableLabels}
      tasks={detail?.tasks ?? EMPTY_LIST}
      selectedTaskId={selectedTaskId}
      worktree={detail?.worktree}
      worktreeRemoving={detail?.worktreeRemoving}
      worktreeOpening={detail?.worktreeOpening}
      worktreeOpenError={detail?.worktreeOpenError}
      onOpenWorktree={handleOpenWorktree}
      saving={detail?.saving}
      layout="inspector"
      onUpdate={handleUpdate}
      onSetLabels={handleSetLabels}
      onSelectTask={onSelectTask}
      onRemoveWorktree={handleRemoveWorktree}
    />
  );
});
