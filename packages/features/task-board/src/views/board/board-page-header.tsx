import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  AttentionDot,
  Badge,
  Button,
  DropdownMenu,
  type MenuEntry,
  PageHeader,
  ProjectIcon,
  Tooltip,
} from '@batonai/ui/components';
import {
  LayoutGrid,
  List,
  ListTodo,
  Maximize2,
  PanelRight,
  PanelRightOpen,
  Plus,
  RefreshCw,
  SlidersHorizontal,
} from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import {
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

  const handleBoardView = usePersistCallback(() => service.setBoardViewMode('board'));
  const handleListView = usePersistCallback(() => service.setBoardViewMode('list'));
  const handlePeekMode = usePersistCallback(() => service.setBoardOpenMode('peek'));
  const handleFullMode = usePersistCallback(() => service.setBoardOpenMode('full'));

  const displayMenuItems: MenuEntry[] = useMemo(
    () => [
      {
        id: 'view-board',
        type: 'checkbox',
        label: t('viewModeBoard'),
        icon: <LayoutGrid size={13} aria-hidden="true" />,
        checked: board.viewMode === 'board',
        onCheckedChange: handleBoardView,
      },
      {
        id: 'view-list',
        type: 'checkbox',
        label: t('viewModeList'),
        icon: <List size={13} aria-hidden="true" />,
        checked: board.viewMode === 'list',
        onCheckedChange: handleListView,
      },
      { id: 'sep-1', type: 'separator' },
      {
        id: 'open-peek',
        type: 'checkbox',
        label: t('openModePeek'),
        icon: <PanelRightOpen size={13} aria-hidden="true" />,
        checked: board.openMode === 'peek',
        onCheckedChange: handlePeekMode,
      },
      {
        id: 'open-full',
        type: 'checkbox',
        label: t('openModeFull'),
        icon: <Maximize2 size={13} aria-hidden="true" />,
        checked: board.openMode === 'full',
        onCheckedChange: handleFullMode,
      },
      { id: 'sep-2', type: 'separator' },
      {
        id: 'refresh',
        label: t('refreshBoard'),
        icon: <RefreshCw size={13} aria-hidden="true" />,
        onSelect: onRefresh,
      },
    ],
    [board.openMode, board.viewMode, onRefresh, t],
  );

  const icon = project ? (
    <ProjectIcon
      monogram={project.icon || projectMonogram(project.title)}
      colorKey={projectColorKey(project)}
      size="compact"
    />
  ) : (
    <ListTodo size={15} aria-hidden="true" />
  );

  const titleSuffix = project ? (
    <Badge variant={projectStatusBadgeVariant(project.status)} size="xs" className="gap-1.5">
      <AttentionDot tone={project.status === 'active' ? 'success' : 'accent'} />
      <span>{t(PROJECT_STATUS_KEY[project.status])}</span>
    </Badge>
  ) : undefined;

  return (
    <PageHeader
      variant="list"
      density="compact"
      title={project ? project.title : title}
      icon={icon}
      titleSuffix={titleSuffix}
      actions={
        <>
          {onToggleInspector && (
            <Tooltip content={t('projectSettingsTitle')}>
              <Button
                size="icon-sm"
                variant={inspectorOpen ? 'selected' : 'subtle'}
                aria-label={t('projectSettingsTitle')}
                aria-pressed={inspectorOpen}
                onClick={onToggleInspector}
              >
                <PanelRight size={14} aria-hidden="true" className="size-3.5" />
              </Button>
            </Tooltip>
          )}
          <DropdownMenu
            align="end"
            width="compact"
            items={displayMenuItems}
            trigger={
              <Button size="icon-sm" variant="subtle" aria-label={t('displayOptions')}>
                <SlidersHorizontal size={14} aria-hidden="true" className="size-3.5" />
              </Button>
            }
          />
          <Tooltip content={t('newIssue')}>
            <Button
              size="icon-sm"
              variant="secondary"
              aria-label={t('newIssue')}
              onClick={onCreateIssue}
            >
              <Plus size={14} aria-hidden="true" className="size-3.5" />
            </Button>
          </Tooltip>
        </>
      }
      toolbar={<BoardToolbar />}
    />
  );
});
