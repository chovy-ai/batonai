import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  DraftDot,
  Kbd,
  PageHeader,
  type PageHeaderScope,
  ProjectIcon,
  Tooltip,
} from '@batonai/ui/components';
import { BellDot, Bot, CircleUser, ListTodo, PanelRight, SquarePen } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo, useSyncExternalStore } from 'react';
import {
  type BoardViewPreset,
  ITaskBoardService,
  type Project,
} from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { hasCreateIssueDraft, subscribeCreateIssueDraft } from '../shared/create-issue-draft';
import { projectColorKey, projectMonogram } from '../shared/issue-format';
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
  readonly onSelectProject: (id: string) => void;
}

function renderPresetIcon(preset: BoardViewPreset) {
  switch (preset) {
    case 'my_issues':
      return <CircleUser size={16} aria-hidden="true" />;
    case 'my_agents':
      return <Bot size={16} aria-hidden="true" />;
    case 'unread':
      return <BellDot size={16} aria-hidden="true" />;
    case 'all':
      return <ListTodo size={16} strokeWidth={1.85} aria-hidden="true" />;
  }
}

export const BoardPageHeader = observer(function BoardPageHeader({
  title,
  project,
  inspectorOpen = false,
  onToggleInspector,
  onRefresh,
  onCreateIssue,
  onSelectProject,
}: BoardPageHeaderProps) {
  const service = useService(ITaskBoardService);
  const t = useTranslator(taskBoardMessages);
  const hasDraft = useSyncExternalStore(
    subscribeCreateIssueDraft,
    hasCreateIssueDraft,
    hasCreateIssueDraft,
  );
  const { board } = service;

  const handleSelectPreset = usePersistCallback((value: string) => {
    service.setBoardViewPreset(value as BoardViewPreset);
  });

  const scope: PageHeaderScope | undefined = useMemo(() => {
    if (project) {
      return {
        value: project.projectId,
        label: t('switchViewLabel'),
        onValueChange: onSelectProject,
        options: service.projects.activeProjects.map((item) => ({
          value: item.projectId,
          label: item.title,
        })),
      };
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
  }, [board.viewPreset, project, t, onSelectProject, service.projects.activeProjects]);

  const icon = project ? (
    <ProjectIcon
      monogram={project.icon || projectMonogram(project.title)}
      colorKey={projectColorKey(project)}
      size="md"
    />
  ) : (
    renderPresetIcon(board.viewPreset)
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
      titleSuffix={<BoardToolbar />}
      actions={
        <>
          {!board.peekIssueId && <WorkspaceAgentChip />}
          <BoardViewControls onRefresh={onRefresh} />
          <span className="relative">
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
            <DraftDot
              visible={
                hasDraft ||
                service.createFiles.files.length > 0 ||
                service.createFiles.pendingCount > 0
              }
              label={t('draftRestored')}
            />
          </span>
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
