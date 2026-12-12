import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { DetailLayout } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useEffect, useState } from 'react';
import { type Issue, ITaskBoardService, type Project } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { CreateIssueDialog } from '../shared/create-issue-dialog';
import { ProjectDialog } from '../shared/project-dialog';
import { WorkPanel } from '../shared/work-panel';
import { IssueDetailBody } from './issue-detail-body';
import { IssueDetailEmpty } from './issue-detail-empty';
import { IssueDetailHeader } from './issue-detail-header';
import { IssueDetailInspector } from './issue-detail-inspector';

export interface IssueDetailPageProps {
  readonly issueId: string;
  readonly onBackToBoard: (projectId?: string) => void;
  readonly onOpenIssue: (issueId: string) => void;
  readonly onSelectProject?: (projectId: string | 'all') => void;
}

const EMPTY_LIST: readonly never[] = [];

export const IssueDetailPage = observer(function IssueDetailPage({
  issueId,
  onBackToBoard,
  onOpenIssue,
  onSelectProject,
}: IssueDetailPageProps) {
  const service = useService(ITaskBoardService);
  const t = useTranslator(taskBoardMessages);
  const { board, projects } = service;

  const [selectedTaskId, setSelectedTaskId] = useState<string | undefined>();
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [createIssueOpen, setCreateIssueOpen] = useState(false);
  const [projectDialogOpen, setProjectDialogOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | undefined>();

  useEffect(() => {
    setSelectedTaskId(undefined);
    const hold = service.openIssue(issueId);
    service.markIssueRead(issueId);
    return () => hold.dispose();
  }, [issueId, service]);

  const detail = service.issueDetail(issueId);
  const issue = detail?.issue ?? board.issues.get(issueId);
  const project = issue?.projectId ? projects.projects.get(issue.projectId) : undefined;
  const activeTask = detail?.activeTask;
  const activeTaskAgent = activeTask ? board.agents.get(activeTask.agentId) : undefined;
  const runningAction = detail?.runningAction ?? false;

  const handleSaveTitle = usePersistCallback((title: string) =>
    service.updateIssue(issueId, { title }).then(() => undefined),
  );
  const handleSaveDescription = usePersistCallback((description: string) =>
    service.updateIssue(issueId, { description }).then(() => undefined),
  );
  const handleBackRoot = usePersistCallback(() => onBackToBoard());
  const handleSelectProject = usePersistCallback((projectId: string | 'all') => {
    if (onSelectProject) {
      onSelectProject(projectId);
    } else {
      onBackToBoard(projectId === 'all' ? undefined : projectId);
    }
  });
  const handleCreateSubIssue = usePersistCallback((title: string) =>
    service.createSubIssue(issueId, { title }).then(() => undefined),
  );
  const handleToggleSubStatus = usePersistCallback((sub: Issue, nextStatus: string) => {
    void service.updateIssue(sub.issueId, { status: nextStatus });
  });
  const handleRun = usePersistCallback(() => {
    void service.runIssue(issueId);
  });
  const handleRerun = usePersistCallback(() => {
    void service.rerunIssue(issueId);
  });
  const handleStopTask = usePersistCallback((taskId: string) => {
    void service.cancelIssueTask(issueId, taskId);
  });
  const handleAddComment = usePersistCallback((content: string) =>
    service.addComment({ issueId, content }).then(() => undefined),
  );
  const handleResolveComment = usePersistCallback((commentId: string, resolved: boolean) => {
    void service.resolveComment(issueId, commentId, resolved);
  });
  const handleDeleteComment = usePersistCallback((commentId: string) => {
    void service.deleteComment(issueId, commentId);
  });
  const handleOpenCreateIssue = usePersistCallback(() => setCreateIssueOpen(true));
  const handleOpenCreateProject = usePersistCallback(() => {
    setEditingProject(undefined);
    setProjectDialogOpen(true);
  });
  const handleOpenEditProject = usePersistCallback((target: Project) => {
    setEditingProject(target);
    setProjectDialogOpen(true);
  });
  const handleToggleInspector = usePersistCallback(() => {
    setInspectorOpen((prev) => !prev);
  });

  if (!issue) {
    return (
      <IssueDetailEmpty
        loading={detail?.status === 'loading' || detail?.status === 'idle'}
        onBack={handleBackRoot}
      />
    );
  }

  return (
    <div className="task-board-surface flex h-full min-h-0 w-full overflow-hidden bg-card">
      {board.workPanelOpen && (
        <WorkPanel
          activeIssueId={issueId}
          onSelectProject={handleSelectProject}
          onOpenIssue={onOpenIssue}
          onCreateIssue={handleOpenCreateIssue}
          onCreateProject={handleOpenCreateProject}
          onEditProject={handleOpenEditProject}
        />
      )}

      <DetailLayout
        headerPlacement="content"
        bodyLayout="fill"
        inspectorOpen={inspectorOpen}
        onInspectorOpenChange={setInspectorOpen}
        defaultInspectorWidth={320}
        inspectorPadding="none"
        inspectorTitle={t('toggleInspector')}
        header={
          <IssueDetailHeader
            issue={issue}
            project={project}
            activeTask={activeTask}
            activeTaskAgent={activeTaskAgent}
            runningAction={runningAction}
            inspectorOpen={inspectorOpen}
            onToggleInspector={handleToggleInspector}
            onStopTask={handleStopTask}
            onBackToBoard={onBackToBoard}
          />
        }
        inspector={
          <IssueDetailInspector
            issueId={issueId}
            issue={issue}
            selectedTaskId={selectedTaskId}
            onSelectTask={setSelectedTaskId}
          />
        }
      >
        <IssueDetailBody
          issue={issue}
          statuses={board.visibleStatuses}
          agents={board.agents}
          subIssues={detail?.subIssues ?? EMPTY_LIST}
          tasks={detail?.tasks ?? EMPTY_LIST}
          activeTask={activeTask}
          latestTask={detail?.latestTask}
          selectedTaskId={selectedTaskId}
          comments={detail?.orderedComments ?? EMPTY_LIST}
          runningAction={runningAction}
          commentSubmitting={detail?.commentSubmitting}
          onSaveTitle={handleSaveTitle}
          onSaveDescription={handleSaveDescription}
          onOpenIssue={onOpenIssue}
          onCreateSubIssue={handleCreateSubIssue}
          onToggleSubStatus={handleToggleSubStatus}
          onRun={handleRun}
          onRerun={handleRerun}
          onStopTask={handleStopTask}
          onResolveComment={handleResolveComment}
          onDeleteComment={handleDeleteComment}
          onAddComment={handleAddComment}
        />
      </DetailLayout>

      <CreateIssueDialog
        open={createIssueOpen}
        onOpenChange={setCreateIssueOpen}
        defaultProjectId={issue.projectId}
      />

      <ProjectDialog
        open={projectDialogOpen}
        onOpenChange={setProjectDialogOpen}
        project={editingProject}
      />
    </div>
  );
});
