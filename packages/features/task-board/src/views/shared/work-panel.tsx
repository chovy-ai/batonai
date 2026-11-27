import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  Separator,
  SidebarTree,
  SidebarTreeSection,
  Tooltip,
} from '@batonai/ui/components';
import { Plus, SquarePen, TaskPin } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import {
  type BoardViewPreset,
  ITaskBoardService,
  type Project,
} from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { summarizeBoardIssues } from './work-panel-helpers';
import { WorkPanelPinnedItem } from './work-panel-pinned-item';
import { WorkPanelProjectItem } from './work-panel-project-item';
import { WorkPanelViewsSection } from './work-panel-views-section';

export interface WorkPanelProps {
  readonly activeIssueId?: string;
  readonly onSelectProject: (projectId: string | 'all') => void;
  readonly onOpenIssue: (issueId: string) => void;
  readonly onCreateIssue?: () => void;
  readonly onCreateProject: () => void;
  readonly onEditProject: (project: Project) => void;
}

export const WorkPanel = observer(function WorkPanel({
  activeIssueId,
  onSelectProject,
  onOpenIssue,
  onCreateIssue,
  onCreateProject,
  onEditProject,
}: WorkPanelProps) {
  const service = useService(ITaskBoardService);
  const t = useTranslator(taskBoardMessages);
  const { board, projects } = service;

  const statusByKey = new Map(board.statuses.map((item) => [item.key, item]));
  const { allIssuesCount, myIssuesCount, myAgentsCount, issuesByProject } = summarizeBoardIssues(
    board.issues.values(),
  );

  const selectPreset = usePersistCallback((preset: BoardViewPreset) => {
    service.setBoardViewPreset(preset);
    if (board.projectId !== 'all' || activeIssueId) {
      onSelectProject('all');
    }
  });

  const handleUnpin = usePersistCallback((issueId: string) => {
    void service.setIssuePinned(issueId, false);
  });
  const handleArchiveProject = usePersistCallback((projectId: string) => {
    void service.archiveProject(projectId).then(() => {
      if (board.projectId === projectId) {
        onSelectProject('all');
      }
    });
  });
  const handleDeleteProject = usePersistCallback((projectId: string) => {
    void service.deleteProject(projectId).then(() => {
      if (board.projectId === projectId) {
        onSelectProject('all');
      }
    });
  });

  const isBoardRoute = !activeIssueId;
  const activePreset = isBoardRoute && board.projectId === 'all' ? board.viewPreset : undefined;

  return (
    <SidebarTree
      label={t('workPanelLabel')}
      className="w-64 shrink-0"
      header={
        <div className="relative flex h-11 items-center justify-between pr-2.5 pl-4">
          <span className="text-body font-semibold text-foreground">{t('tasksTitle')}</span>
          {onCreateIssue && (
            <Tooltip content={t('newIssue')}>
              <Button
                size="icon-sm"
                variant="subtle"
                aria-label={t('newIssue')}
                onClick={onCreateIssue}
              >
                <SquarePen size={16} aria-hidden="true" />
              </Button>
            </Tooltip>
          )}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-0">
            <Separator tone="subtle" />
          </div>
        </div>
      }
    >
      <WorkPanelViewsSection
        activePreset={activePreset}
        allIssuesCount={allIssuesCount}
        myIssuesCount={myIssuesCount}
        myAgentsCount={myAgentsCount}
        activeAgentCount={board.activeAgentCount}
        unreadCount={board.unreadCount}
        onSelectPreset={selectPreset}
      />

      <SidebarTreeSection
        title={t('sectionPinned')}
        titleIcon={
          <TaskPin
            size={12}
            strokeWidth={1.75}
            aria-hidden="true"
            className="text-faint-foreground"
          />
        }
        collapsible={false}
        empty={
          <p className="flex items-center gap-1.5 px-2 py-1 text-micro text-muted-foreground">
            <span className="truncate">{t('noPinnedIssues')}</span>
          </p>
        }
      >
        {board.pinnedIssues.length > 0
          ? board.pinnedIssues.map((issue) => (
              <WorkPanelPinnedItem
                key={issue.issueId}
                issue={issue}
                category={statusByKey.get(issue.status)?.category}
                isUnread={board.unreadIssueIds.has(issue.issueId)}
                onOpenIssue={onOpenIssue}
                onUnpin={handleUnpin}
              />
            ))
          : null}
      </SidebarTreeSection>

      <SidebarTreeSection
        title={t('sectionProjects')}
        collapsible={false}
        action={
          <Tooltip content={t('newProject')}>
            <Button
              size="icon-xs"
              variant="subtle"
              aria-label={t('newProject')}
              onClick={onCreateProject}
            >
              <Plus size={14} aria-hidden="true" className="size-3.5" />
            </Button>
          </Tooltip>
        }
        empty={<p className="px-2 py-1 text-micro text-muted-foreground">{t('noProjects')}</p>}
      >
        {projects.activeProjects.length > 0
          ? projects.activeProjects.map((project, index) => {
              const projectIssues = issuesByProject.get(project.projectId) ?? [];
              const stat = projects.stats.get(project.projectId);
              const openStatCount = stat ? stat.unstarted + stat.started : undefined;
              return (
                <WorkPanelProjectItem
                  key={project.projectId}
                  project={project}
                  count={projectIssues.length > 0 ? projectIssues.length : openStatCount}
                  issues={projectIssues}
                  agents={board.agents}
                  statusByKey={statusByKey}
                  active={isBoardRoute && board.projectId === project.projectId}
                  activeIssueId={activeIssueId}
                  defaultExpanded={index === 0}
                  onSelectProject={onSelectProject}
                  onOpenIssue={onOpenIssue}
                  onEditProject={onEditProject}
                  onArchiveProject={handleArchiveProject}
                  onDeleteProject={handleDeleteProject}
                />
              );
            })
          : null}
      </SidebarTreeSection>
    </SidebarTree>
  );
});
