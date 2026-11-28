import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, SidebarTree, SidebarTreeSection, Tooltip } from '@batonai/ui/components';
import { Plus, TaskPin } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useState, useSyncExternalStore } from 'react';
import {
  type BoardViewPreset,
  ITaskBoardService,
  type Project,
} from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { CreateIssueDialog } from './create-issue-dialog';
import { hasCreateIssueDraft, subscribeCreateIssueDraft } from './create-issue-draft';
import { WorkPanelHeader } from './work-panel-header';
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
  const hasDraft = useSyncExternalStore(
    subscribeCreateIssueDraft,
    hasCreateIssueDraft,
    hasCreateIssueDraft,
  );
  const { board, projects } = service;
  const [createProjectId, setCreateProjectId] = useState<string>();
  const closeProjectCreate = usePersistCallback((open: boolean) => {
    if (!open) {
      setCreateProjectId(undefined);
    }
  });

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
      density="task"
      className="task-board-surface w-64 shrink-0"
      header={
        <WorkPanelHeader
          title={t('tasksTitle')}
          createLabel={t('newIssue')}
          draftLabel={t('draftRestored')}
          hasDraft={
            hasDraft || service.createFiles.files.length > 0 || service.createFiles.pendingCount > 0
          }
          onCreate={onCreateIssue}
        />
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
            size={14}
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
        className="-mt-0.5"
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
                  onCreateIssue={setCreateProjectId}
                  onOpenIssue={onOpenIssue}
                  onEditProject={onEditProject}
                  onArchiveProject={handleArchiveProject}
                  onDeleteProject={handleDeleteProject}
                />
              );
            })
          : null}
      </SidebarTreeSection>
      <CreateIssueDialog
        open={Boolean(createProjectId)}
        onOpenChange={closeProjectCreate}
        defaultProjectId={createProjectId}
      />
    </SidebarTree>
  );
});
