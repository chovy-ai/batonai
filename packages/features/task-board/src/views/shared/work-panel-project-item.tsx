import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  DropdownMenu,
  type MenuEntry,
  ProjectIcon,
  SidebarTreeItem,
} from '@batonai/ui/components';
import { Archive, Ellipsis, Pencil, Trash } from '@batonai/ui/icons';
import { type MouseEvent, memo, useMemo, useState } from 'react';
import type { Agent, Issue, IssueStatus, Project } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { AgentProviderIcon } from './agent-provider-icon';
import { projectColorKey, projectMonogram } from './issue-format';
import { IssueStatusIcon } from './issue-status-icon';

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
  readonly onOpenIssue: (issueId: string) => void;
  readonly onEditProject: (project: Project) => void;
  readonly onArchiveProject: (projectId: string) => void;
  readonly onDeleteProject: (projectId: string) => void;
}

const PREVIEW_LIMIT = 3;

const ProjectTreeIssueRow = memo(function ProjectTreeIssueRow({
  issue,
  agent,
  category,
  active,
  onOpenIssue,
}: {
  readonly issue: Issue;
  readonly agent?: Agent;
  readonly category?: IssueStatus['category'];
  readonly active: boolean;
  readonly onOpenIssue: (issueId: string) => void;
}) {
  const handleOpen = usePersistCallback(() => {
    onOpenIssue(issue.issueId);
  });

  return (
    <SidebarTreeItem
      label={issue.title}
      size="sm"
      active={active}
      icon={<IssueStatusIcon statusKey={issue.status} category={category} size={14} />}
      trailing={
        issue.activeTaskId && agent ? (
          <AgentProviderIcon provider={agent.provider} size={14} />
        ) : undefined
      }
      onClick={handleOpen}
    />
  );
});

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
  onOpenIssue,
  onEditProject,
  onArchiveProject,
  onDeleteProject,
}: WorkPanelProjectItemProps) {
  const t = useTranslator(taskBoardMessages);
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [showAll, setShowAll] = useState(false);

  const isExpanded =
    expanded || active || Boolean(activeIssueId && issues.some((i) => i.issueId === activeIssueId));

  const handleSelect = usePersistCallback(() => {
    setExpanded(true);
    onSelectProject(project.projectId);
  });

  const handleStopPropagation = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
  });

  const handleShowAll = usePersistCallback(() => {
    setShowAll(true);
  });

  const menuItems: MenuEntry[] = useMemo(
    () => [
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
    <div className="flex flex-col gap-0.5">
      <SidebarTreeItem
        label={project.title}
        size="comfortable"
        className={active ? 'font-semibold' : isExpanded ? 'font-medium' : undefined}
        icon={
          <ProjectIcon
            size="compact"
            monogram={project.icon || projectMonogram(project.title)}
            colorKey={projectColorKey(project)}
          />
        }
        count={count}
        active={active}
        onClick={handleSelect}
        actions={
          <DropdownMenu
            align="end"
            width="compact"
            items={menuItems}
            trigger={
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={project.title}
                onClick={handleStopPropagation}
              >
                <Ellipsis size={14} aria-hidden="true" />
              </Button>
            }
          />
        }
      />

      {isExpanded && visibleIssues.length > 0 && (
        <div className="relative ml-4 flex flex-col gap-0.5 pl-2.5">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0.5 left-0 w-px bg-divider"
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
            <div className="grid px-1.5 pt-0.5 pb-1.5">
              <Button size="inline" variant="subtle" onClick={handleShowAll}>
                <span className="w-full text-left text-micro font-normal text-muted-foreground">
                  {t('showMoreIssues', { count: remainingCount })}
                </span>
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
});
