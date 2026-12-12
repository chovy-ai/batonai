import { getService } from '@batonai/bedrock/di';
import { ITaskBoardService } from '@batonai/feature-task-board';
import {
  configureTaskBoardFeature,
  taskBoardJobs,
  taskBoardServiceIds,
} from '@batonai/feature-task-board/register';
import type { JobContribution } from '@batonai/infra';
import { SquareKanban } from '@batonai/ui/icons';
import type { UIPageRegistration } from '../../ui-configuration.interface';
import { TaskBoardRoute } from './task-board-route';
import { taskBoardRoutes } from './task-board-routes';

export const taskBoardModule = {
  configureServices: configureTaskBoardFeature,
  serviceIds: taskBoardServiceIds,
  jobs: [...taskBoardJobs] satisfies readonly JobContribution[],
  pages: [
    {
      id: taskBoardRoutes.board,
      path: '/tasks',
      title: '任务',
      icon: SquareKanban,
      navigation: { area: 'primary', order: 30, keepChildRoute: true },
      component: TaskBoardRoute,
    },
    {
      id: taskBoardRoutes.projectBoard,
      path: '/tasks/projects/:projectId',
      title: '项目任务',
      icon: SquareKanban,
      ownerPageId: taskBoardRoutes.board,
      component: TaskBoardRoute,
      resolveTitle: ({ projectId }, services) => {
        if (!projectId) {
          return undefined;
        }
        return getService(services, ITaskBoardService).projects.projects.get(projectId)?.title;
      },
    },
    {
      id: taskBoardRoutes.issueDetail,
      path: '/tasks/:issueId',
      title: '任务详情',
      icon: SquareKanban,
      ownerPageId: taskBoardRoutes.board,
      component: TaskBoardRoute,
      resolveTitle: ({ issueId }, services) => {
        if (!issueId) {
          return undefined;
        }
        const taskBoard = getService(services, ITaskBoardService);
        const issue = taskBoard.issueDetail(issueId)?.issue ?? taskBoard.board.issues.get(issueId);
        return issue ? `BAT-${issue.number} · ${issue.title}` : undefined;
      },
      retain: ({ issueId }, services) =>
        issueId ? getService(services, ITaskBoardService).openIssue(issueId) : undefined,
    },
  ] satisfies readonly UIPageRegistration[],
};
