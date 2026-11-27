import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  AttentionDot,
  Badge,
  Button,
  Kbd,
  PageHeader,
  type PageHeaderScope,
  ProjectIcon,
  Tooltip,
} from '@batonai/ui/components';
import { BellDot, Bot, CircleUser, ListTodo, PanelRight, SquarePen } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import {
  type BoardViewPreset,
  ITaskBoardService,
  type Project,
  type ProjectStatus,
} from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import {
  projectColorKey,
  projectMonogram,
  projectStatusBadgeVariant,
} from '../shared/issue-format';
import { BoardToolbar } from './board-toolbar';
import { BoardViewControls } from './board-view-controls';
import { WorkspaceAgentChip } from './workspace-agent-chip';

export interface BoardPageHeaderProps {
  readonly title: string;
  readonly project?: Project;
  readonly inspectorOpen?: boolean;
  readonly onToggleInspector?: () => void;
  readonly onRefresh: () => void;
  readonly onCreateIssue: () => void;
}

const PROJECT_STATUS_KEY = {
  active: 'projectStatusActive',
  planned: 'projectStatusPlanned',
  paused: 'projectStatusPaused',
  completed: 'projectStatusCompleted',
  backlog: 'projectStatusBacklog',
  cancelled: 'projectStatusCancelled',
} as const satisfies Record<ProjectStatus, string>;

function renderPresetIcon(preset: BoardViewPreset) {
  switch (preset) {
    case 'my_issues':
      return <CircleUser size={16} aria-hidden="true" />;
    case 'my_agents':
      return <Bot size={16} aria-hidden="true" />;
    case 'unread':
      return <BellDot size={16} aria-hidden="true" />;
    case 'all':
      return <ListTodo size={16} aria-hidden="true" />;
  }
}

export const BoardPageHeader = observer(function BoardPageHeader({
  title,
  project,
  inspectorOpen = false,
  onToggleInspector,
  onRefresh,
  onCreateIssue,
}: BoardPageHeaderProps) {
  const service = useService(ITaskBoardService);
  const t = useTranslator(taskBoardMessages);
  const { board } = service;

  const handleSelectPreset = usePersistCallback((value: string) => {
    service.setBoardViewPreset(value as BoardViewPreset);
  });

  const scope: PageHeaderScope | undefined = useMemo(() => {
    if (project) {
      return undefined;
    }
    return {
      value: board.viewPreset,
      label: t('switchViewLabel'),
      onValueChange: handleSelectPreset,
      options: [
        { value: 'all', label: t('presetAll'), icon: <ListTodo size={14} aria-hidden="true" /> },
        {
          value: 'my_issues',
          label: t('presetMyIssues'),
          icon: <CircleUser size={14} aria-hidden="true" />,
        },
        {
          value: 'my_agents',
          label: t('presetMyAgents'),
          icon: <Bot size={14} aria-hidden="true" />,
        },
        {
          value: 'unread',
          label: t('presetUnread'),
          icon: <BellDot size={14} aria-hidden="true" />,
        },
      ],
    };
  }, [board.viewPreset, project, t]);

  const icon = project ? (
    <ProjectIcon
      monogram={project.icon || projectMonogram(project.title)}
      colorKey={projectColorKey(project)}
      size="compact"
    />
  ) : (
    renderPresetIcon(board.viewPreset)
  );

  const titleSuffix = (
    <>
      {project && (
        <Badge variant={projectStatusBadgeVariant(project.status)} size="xs" className="gap-1.5">
          <AttentionDot tone={project.status === 'active' ? 'success' : 'accent'} />
          <span>{t(PROJECT_STATUS_KEY[project.status])}</span>
        </Badge>
      )}
      <BoardToolbar />
    </>
  );

  const newIssueTooltip = (
    <span className="inline-flex items-center gap-1.5">
      <span>{t('newIssue')}</span>
      <Kbd size="sm">C</Kbd>
    </span>
  );

  return (
    <PageHeader
      variant="list"
      density="compact"
      title={project ? project.title : title}
      icon={icon}
      scope={scope}
      titleSuffix={titleSuffix}
      actions={
        <>
          <WorkspaceAgentChip />
          <BoardViewControls onRefresh={onRefresh} />
          <Tooltip content={newIssueTooltip}>
            <Button
              size="icon-sm"
              variant="subtle"
              aria-label={t('newIssue')}
              onClick={onCreateIssue}
            >
              <SquarePen size={16} aria-hidden="true" />
            </Button>
          </Tooltip>
          {onToggleInspector && (
            <>
              <span aria-hidden="true" className="mx-0.5 h-4 w-px shrink-0 bg-divider" />
              <Tooltip content={t('projectSettingsTitle')}>
                <Button
                  size="icon-sm"
                  variant={inspectorOpen ? 'selected' : 'subtle'}
                  aria-label={t('projectSettingsTitle')}
                  aria-pressed={inspectorOpen}
                  onClick={onToggleInspector}
                >
                  <PanelRight size={16} aria-hidden="true" />
                </Button>
              </Tooltip>
            </>
          )}
        </>
      }
    />
  );
});
