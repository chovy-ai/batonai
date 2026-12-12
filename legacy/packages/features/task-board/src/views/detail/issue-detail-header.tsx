import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  type BreadcrumbItem,
  Button,
  PageHeader,
  ProjectIcon,
  Tooltip,
} from '@batonai/ui/components';
import { ArrowLeft } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import type { Agent, Issue, IssueTask, Project } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { formatIssueIdentifier, projectColorKey, projectMonogram } from '../shared/issue-format';
import { IssueDetailHeaderActions } from './issue-detail-header-actions';

export interface IssueDetailHeaderProps {
  readonly issue: Issue;
  readonly project?: Project;
  readonly activeTask?: IssueTask;
  readonly activeTaskAgent?: Agent;
  readonly runningAction?: boolean;
  readonly inspectorOpen: boolean;
  readonly onToggleInspector: () => void;
  readonly onStopTask?: (taskId: string) => void;
  readonly onBackToBoard: (projectId?: string) => void;
}

export const IssueDetailHeader = observer(function IssueDetailHeader({
  issue,
  project,
  activeTask,
  activeTaskAgent,
  runningAction = false,
  inspectorOpen,
  onToggleInspector,
  onStopTask,
  onBackToBoard,
}: IssueDetailHeaderProps) {
  const t = useTranslator(taskBoardMessages);
  const identifier = formatIssueIdentifier(issue);
  const handleBack = usePersistCallback(() => onBackToBoard(issue.projectId));

  const breadcrumbs: BreadcrumbItem[] = useMemo(() => {
    if (project) {
      return [
        {
          label: project.title,
          href: `/tasks/projects/${project.projectId}`,
          onClick: (event) => {
            event.preventDefault();
            onBackToBoard(project.projectId);
          },
        },
      ];
    }
    return [
      {
        label: t('tasksTitle'),
        href: '/tasks',
        onClick: (event) => {
          event.preventDefault();
          onBackToBoard();
        },
      },
    ];
  }, [onBackToBoard, project, t]);

  return (
    <PageHeader
      variant="detail"
      density="compact"
      breadcrumbs={breadcrumbs}
      breadcrumbSeparator="chevron"
      currentMono
      title={identifier}
      leading={
        <Tooltip content={t('backToBoard')}>
          <Button
            size="icon-xs"
            variant="subtle"
            aria-label={t('backToBoard')}
            onClick={handleBack}
          >
            {project ? (
              <ProjectIcon
                size="sm"
                colorKey={projectColorKey(project)}
                monogram={project.icon || projectMonogram(project.title)}
              />
            ) : (
              <ArrowLeft size={16} aria-hidden="true" />
            )}
          </Button>
        </Tooltip>
      }
      actions={
        <IssueDetailHeaderActions
          issue={issue}
          identifier={identifier}
          activeTask={activeTask}
          activeTaskAgent={activeTaskAgent}
          runningAction={runningAction}
          inspectorOpen={inspectorOpen}
          onToggleInspector={onToggleInspector}
          onStopTask={onStopTask}
          onBackToBoard={onBackToBoard}
        />
      }
    />
  );
});
