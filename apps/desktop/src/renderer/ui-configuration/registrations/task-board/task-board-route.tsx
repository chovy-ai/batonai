import { useService } from '@batonai/bedrock/di/react';
import { IssueDetailPage, TaskBoardPage } from '@batonai/feature-task-board/views';
import { usePersistCallback } from '@batonai/ui';
import { observer } from 'mobx-react-lite';
import { IUiConfigurationService, type PageSlotProps } from '../../ui-configuration.interface';
import { taskBoardRoutes } from './task-board-routes';

export const TaskBoardRoute = observer(function TaskBoardRoute({ params, pageId }: PageSlotProps) {
  const ui = useService(IUiConfigurationService);

  const handleSelectProject = usePersistCallback((projectId: string | 'all') => {
    if (projectId === 'all') {
      ui.navigatePage(taskBoardRoutes.board);
      return;
    }
    ui.navigatePage(taskBoardRoutes.projectBoard, { projectId });
  });

  const handleOpenIssue = usePersistCallback((issueId: string) => {
    ui.navigatePage(taskBoardRoutes.issueDetail, { issueId });
  });

  const handleBackToBoard = usePersistCallback((projectId?: string) => {
    if (projectId) {
      ui.navigatePage(taskBoardRoutes.projectBoard, { projectId });
      return;
    }
    ui.navigatePage(taskBoardRoutes.board);
  });

  if (pageId === taskBoardRoutes.issueDetail && params.issueId) {
    return (
      <IssueDetailPage
        issueId={params.issueId}
        onBackToBoard={handleBackToBoard}
        onOpenIssue={handleOpenIssue}
        onSelectProject={handleSelectProject}
      />
    );
  }

  return (
    <TaskBoardPage
      projectId={pageId === taskBoardRoutes.projectBoard ? params.projectId : undefined}
      onSelectProject={handleSelectProject}
      onOpenIssue={handleOpenIssue}
    />
  );
});
