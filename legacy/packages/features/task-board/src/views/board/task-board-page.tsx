import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { DetailLayout, MotionPresence } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useEffect, useState } from 'react';
import { type Issue, ITaskBoardService, type Project } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { CreateIssueDialog } from '../shared/create-issue-dialog';
import { ProjectDialog } from '../shared/project-dialog';
import { WorkPanel } from '../shared/work-panel';
import { BoardMainArea } from './board-main-area';
import { BoardPageHeader } from './board-page-header';
import { BoardPeekDrawer } from './board-peek-drawer';
import { getPresetTitleKey, useBoardShortcuts } from './board-shortcuts';
import { ProjectSettingsInspector } from './project-settings-inspector';

export interface TaskBoardPageProps {
  readonly projectId?: string;
  readonly onSelectProject: (projectId: string | 'all') => void;
  readonly onOpenIssue: (issueId: string) => void;
}

export const TaskBoardPage = observer(function TaskBoardPage({
  projectId,
  onSelectProject,
  onOpenIssue,
}: TaskBoardPageProps) {
  const service = useService(ITaskBoardService);
  const t = useTranslator(taskBoardMessages);
  const { board, projects } = service;

  const [createIssueOpen, setCreateIssueOpen] = useState(false);
  const [createIssueStatus, setCreateIssueStatus] = useState<string | undefined>();
  const [projectDialogOpen, setProjectDialogOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | undefined>();
  const [projectInspectorOpen, setProjectInspectorOpen] = useState(true);
  useEffect(() => {
    void service.refreshAgents();
  }, [service]);
  useEffect(() => {
    const scope = projectId || 'all';
    if (board.projectId !== scope) {
      service.setBoardProjectScope(scope);
    }
  }, [board.projectId, projectId, service]);
  const handleOpenCreateIssue = usePersistCallback(() => {
    setCreateIssueStatus(undefined);
    setCreateIssueOpen(true);
  });
  const handleCreateIssueInStatus = usePersistCallback((statusKey: string) => {
    setCreateIssueStatus(statusKey);
    setCreateIssueOpen(true);
  });
  const handleClosePeek = usePersistCallback(() => service.closePeek());
  const handleNavigatePeek = usePersistCallback((dir: 'previous' | 'next' | 'left' | 'right') => {
    service.navigatePeek(dir);
  });
  const handlePeekIssue = usePersistCallback((issueId: string) =>
    board.peekIssueId === issueId ? service.closePeek() : service.openPeek(issueId),
  );
  useBoardShortcuts({
    disabled: createIssueOpen || projectDialogOpen,
    hasPeek: Boolean(board.peekIssueId),
    onCreateIssue: handleOpenCreateIssue,
    onClosePeek: handleClosePeek,
    onNavigatePeek: handleNavigatePeek,
    onTogglePeek: handlePeekIssue,
  });
  const activeProject =
    board.projectId !== 'all' ? projects.projects.get(board.projectId) : undefined;
  const pageTitle = activeProject ? activeProject.title : t(getPresetTitleKey(board.viewPreset));
  const handleOpenCreateProject = usePersistCallback(() => {
    setEditingProject(undefined);
    setProjectDialogOpen(true);
  });
  const handleOpenEditProject = usePersistCallback((project: Project) => {
    setEditingProject(project);
    setProjectDialogOpen(true);
  });
  const handleWorkPanelOpenIssue = usePersistCallback((issueId: string) =>
    board.openMode === 'peek' ? service.openPeek(issueId) : onOpenIssue(issueId),
  );
  const handleToggleProjectInspector = usePersistCallback(() =>
    setProjectInspectorOpen((prev) => !prev),
  );
  const handleCloseProjectInspector = usePersistCallback(() => setProjectInspectorOpen(false));
  const handleRefresh = usePersistCallback(() => {
    void service.refresh();
  });
  const handleClearFilters = usePersistCallback(() => service.clearBoardFilters());
  const handleOpenFullFromPeek = usePersistCallback((id: string) => {
    service.closePeek();
    onOpenIssue(id);
  });
  const handleIssueCreated = usePersistCallback((created: Issue) => {
    const nextScope = created.projectId || 'all';
    if (projectId && nextScope !== projectId) {
      onSelectProject(nextScope);
    }
  });

  const headerNode = (
    <BoardPageHeader
      title={pageTitle}
      project={activeProject}
      inspectorOpen={activeProject ? projectInspectorOpen : undefined}
      onToggleInspector={activeProject ? handleToggleProjectInspector : undefined}
      onRefresh={handleRefresh}
      onCreateIssue={handleOpenCreateIssue}
      onSelectProject={onSelectProject}
    />
  );

  const bodyWithPeek = (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      <BoardMainArea
        compactColumns={Boolean(activeProject && projectInspectorOpen)}
        onOpenIssue={onOpenIssue}
        onPeekIssue={handlePeekIssue}
        onCreateIssueInStatus={handleCreateIssueInStatus}
        onRefresh={handleRefresh}
        onClearFilters={handleClearFilters}
      />
      <MotionPresence open={Boolean(board.peekIssueId)} kind="peek">
        {board.peekIssueId && (
          <BoardPeekDrawer
            issueId={board.peekIssueId}
            onOpenFullPage={handleOpenFullFromPeek}
            onClose={handleClosePeek}
          />
        )}
      </MotionPresence>
    </div>
  );

  return (
    <div className="task-board-surface flex h-full min-h-0 w-full overflow-hidden bg-card">
      {board.workPanelOpen && (
        <WorkPanel
          onSelectProject={onSelectProject}
          onOpenIssue={handleWorkPanelOpenIssue}
          onCreateIssue={handleOpenCreateIssue}
          onCreateProject={handleOpenCreateProject}
          onEditProject={handleOpenEditProject}
        />
      )}

      {activeProject ? (
        <DetailLayout
          headerPlacement="content"
          bodyLayout="fill"
          inspectorPadding="none"
          defaultInspectorWidth={300}
          inspectorOpen={projectInspectorOpen}
          onInspectorOpenChange={setProjectInspectorOpen}
          inspectorTitle={t('projectSettingsTitle')}
          header={headerNode}
          inspector={
            <ProjectSettingsInspector
              project={activeProject}
              onClose={handleCloseProjectInspector}
            />
          }
        >
          {bodyWithPeek}
        </DetailLayout>
      ) : (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {headerNode}
          {bodyWithPeek}
        </div>
      )}

      <CreateIssueDialog
        open={createIssueOpen}
        onOpenChange={setCreateIssueOpen}
        defaultProjectId={board.projectId === 'all' ? undefined : board.projectId}
        defaultStatus={createIssueStatus}
        onCreated={handleIssueCreated}
      />

      <ProjectDialog
        open={projectDialogOpen}
        onOpenChange={setProjectDialogOpen}
        project={editingProject}
      />
    </div>
  );
});
