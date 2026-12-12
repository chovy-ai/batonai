import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  CollapsibleRegion,
  ContextMenu,
  type MenuEntry,
  ProjectIcon,
  SidebarTreeItem,
} from '@batonai/ui/components';
import { Archive, Pencil, Plus, Trash } from '@batonai/ui/icons';
import { memo, useMemo, useState } from 'react';
import type { Agent, Issue, IssueStatus, Project } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { projectColorKey, projectMonogram } from './issue-format';
import { ProjectTreeIssueRow } from './project-tree-issue-row';

export interface WorkPanelProjectItemProps {
  readonly project: Project;
  readonly count?: number;
  readonly issues: readonly Issue[];
  readonly agents: ReadonlyMap<string, Agent>;
  readonly statusByKey: ReadonlyMap<string, IssueStatus>;
  readonly active: boolean;
  readonly activeIssueId?: string;
  readonly defaultExpanded?: boolean;
  readonly onSelectProject: (projectId: string) => void;
  readonly onCreateIssue: (projectId: string) => void;
  readonly onOpenIssue: (issueId: string) => void;
  readonly onEditProject: (project: Project) => void;
  readonly onArchiveProject: (projectId: string) => void;
  readonly onDeleteProject: (projectId: string) => void;
}

const PREVIEW_LIMIT = 3;

export const WorkPanelProjectItem = memo(function WorkPanelProjectItem({
  project,
  count,
  issues,
  agents,
  statusByKey,
  active,
  activeIssueId,
  defaultExpanded = false,
  onSelectProject,
  onCreateIssue,
  onOpenIssue,
  onEditProject,
  onArchiveProject,
  onDeleteProject,
}: WorkPanelProjectItemProps) {
  const t = useTranslator(taskBoardMessages);
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [showAll, setShowAll] = useState(false);

  const isExpanded = expanded;

  const handleSelect = usePersistCallback(() => {
    setExpanded(true);
    onSelectProject(project.projectId);
  });

  const toggleExpanded = usePersistCallback(() => setExpanded((value) => !value));
  const createIssue = usePersistCallback(() => onCreateIssue(project.projectId));
  const iconAction = useMemo(
    () => ({ label: project.title, expanded: isExpanded, onClick: toggleExpanded }),
    [project.title, isExpanded],
  );
  const handleShowAll = usePersistCallback(() => {
    setShowAll(true);
  });

  const menuItems: MenuEntry[] = useMemo(
    () => [
      {
        id: 'create',
        label: t('newIssue'),
        icon: <Plus size={14} aria-hidden="true" />,
        onSelect: createIssue,
      },
      {
        id: 'edit',
        label: t('editProject'),
        icon: <Pencil size={14} aria-hidden="true" />,
        onSelect: () => onEditProject(project),
      },
      {
        id: 'archive',
        label: t('archiveProject'),
        icon: <Archive size={14} aria-hidden="true" />,
        onSelect: () => onArchiveProject(project.projectId),
      },
      { id: 'sep', type: 'separator' },
      {
        id: 'delete',
        label: t('deleteProject'),
        icon: <Trash size={14} aria-hidden="true" />,
        variant: 'destructive',
        onSelect: () => onDeleteProject(project.projectId),
      },
    ],
    [onArchiveProject, onDeleteProject, onEditProject, project, t],
  );

  const visibleIssues = showAll ? issues : issues.slice(0, PREVIEW_LIMIT);
  const remainingCount = Math.max(0, issues.length - visibleIssues.length);

  return (
    <div className="flex flex-col">
      <ContextMenu items={menuItems}>
        <div>
          <SidebarTreeItem
            label={project.title}
            size="task"
            className={`pl-2 pr-2.5 ${active ? 'font-semibold' : isExpanded ? 'font-medium' : ''}`}
            icon={
              <ProjectIcon
                size="md"
                monogram={project.icon || projectMonogram(project.title)}
                colorKey={projectColorKey(project)}
              />
            }
            iconAction={iconAction}
            count={count}
            active={active}
            onClick={handleSelect}
            actions={
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={t('newIssue')}
                onClick={createIssue}
              >
                <Plus size={14} aria-hidden="true" />
              </Button>
            }
          />
        </div>
      </ContextMenu>

      {visibleIssues.length > 0 && (
        <CollapsibleRegion open={isExpanded}>
          <div className="relative mt-0.5 ml-4.5 flex flex-col gap-0.5 pl-2">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0 bottom-1 left-0 w-px -translate-x-1/2 bg-control"
            />
            {visibleIssues.map((issue) => (
              <ProjectTreeIssueRow
                key={issue.issueId}
                issue={issue}
                agent={
                  issue.assigneeKind === 'agent' && issue.assigneeId
                    ? agents.get(issue.assigneeId)
                    : undefined
                }
                category={statusByKey.get(issue.status)?.category}
                active={activeIssueId === issue.issueId}
                onOpenIssue={onOpenIssue}
              />
            ))}
            {remainingCount > 0 && (
              <div className="grid px-2 pt-1 pb-2">
                <Button size="task-row" variant="subtle" onClick={handleShowAll}>
                  <span className="w-full text-left text-caption font-normal text-muted-foreground">
                    {t('showMoreIssues', { count: remainingCount })}
                  </span>
                </Button>
              </div>
            )}
          </div>
        </CollapsibleRegion>
      )}
    </div>
  );
});
