import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { DetailLayout } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useEffect, useState } from 'react';
import {
  type BoardViewPreset,
  ITaskBoardService,
  type Project,
} from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { CreateIssueDialog } from '../shared/create-issue-dialog';
import { ProjectDialog } from '../shared/project-dialog';
import { WorkPanel } from '../shared/work-panel';
import { BoardMainArea } from './board-main-area';
import { BoardPageHeader } from './board-page-header';
import { BoardPeekDrawer } from './board-peek-drawer';
import { ProjectSettingsInspector } from './project-settings-inspector';

export interface TaskBoardPageProps {
  readonly projectId?: string;
  readonly onSelectProject: (projectId: string | 'all') => void;
  readonly onOpenIssue: (issueId: string) => void;
}

function getPresetTitleKey(preset: BoardViewPreset) {
  switch (preset) {
    case 'my_issues':
      return 'presetMyIssues';
    case 'my_agents':
      return 'presetMyAgents';
    case 'unread':
      return 'presetUnread';
    case 'all':
      return 'presetAll';
  }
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

  const activeProject =
    board.projectId !== 'all' ? projects.projects.get(board.projectId) : undefined;
  const pageTitle = activeProject ? activeProject.title : t(getPresetTitleKey(board.viewPreset));

  const handleOpenCreateIssue = usePersistCallback(() => setCreateIssueOpen(true));
  const handleOpenCreateProject = usePersistCallback(() => {
    setEditingProject(undefined);
    setProjectDialogOpen(true);
  });
  const handleOpenEditProject = usePersistCallback((project: Project) => {
    setEditingProject(project);
    setProjectDialogOpen(true);
  });
  const handlePeekIssue = usePersistCallback((issueId: string) => service.openPeek(issueId));
  const handleWorkPanelOpenIssue = usePersistCallback((issueId: string) => {
    if (board.openMode === 'peek') {
      service.openPeek(issueId);
    } else {
      onOpenIssue(issueId);
    }
  });
  const handleToggleProjectInspector = usePersistCallback(() =>
    setProjectInspectorOpen((prev) => !prev),
  );
  const handleCloseProjectInspector = usePersistCallback(() => setProjectInspectorOpen(false));
  const handleRefresh = usePersistCallback(() => {
    void service.refresh();
  });
  const handleClearFilters = usePersistCallback(() => service.clearBoardFilters());
  const handleClosePeek = usePersistCallback(() => service.closePeek());
  const handleOpenFullFromPeek = usePersistCallback((id: string) => {
    service.closePeek();
    onOpenIssue(id);
  });

  const headerNode = (
    <BoardPageHeader
      title={pageTitle}
      project={activeProject}
      inspectorOpen={activeProject ? projectInspectorOpen : undefined}
      onToggleInspector={activeProject ? handleToggleProjectInspector : undefined}
      onRefresh={handleRefresh}
      onCreateIssue={handleOpenCreateIssue}
    />
  );

  const mainContent = (
    <BoardMainArea
      compactColumns={Boolean(activeProject && projectInspectorOpen)}
      onOpenIssue={onOpenIssue}
      onPeekIssue={handlePeekIssue}
      onRefresh={handleRefresh}
      onClearFilters={handleClearFilters}
    />
  );

  const peekDrawerNode = board.peekIssueId ? (
    <BoardPeekDrawer
      issueId={board.peekIssueId}
      onOpenFullPage={handleOpenFullFromPeek}
      onClose={handleClosePeek}
    />
  ) : null;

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
        <div className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden">
          <DetailLayout
            headerPlacement="content"
            bodyLayout="fill"
            inspectorPadding="none"
            defaultInspectorWidth={292}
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
            {mainContent}
          </DetailLayout>
          {peekDrawerNode}
        </div>
      ) : (
        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {headerNode}
          {mainContent}
          {peekDrawerNode}
        </div>
      )}

      <CreateIssueDialog
        open={createIssueOpen}
        onOpenChange={setCreateIssueOpen}
        defaultProjectId={board.projectId === 'all' ? undefined : board.projectId}
      />

      <ProjectDialog
        open={projectDialogOpen}
        onOpenChange={setProjectDialogOpen}
        project={editingProject}
      />
    </div>
  );
});
