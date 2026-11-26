import type { KanbanPriority } from '@batonai/ui/icons';
import type {
  Issue,
  IssueStatusCategory,
  Project,
  ProjectStatus,
  TaskPriority,
} from '../../task-board/task-board.interface';

export function formatIssueIdentifier(issue: Pick<Issue, 'number'>): string {
  return `BAT-${issue.number}`;
}

export function formatSubIssueIdentifier(
  parentIssue: Pick<Issue, 'number'>,
  index: number,
): string {
  return `BAT-${parentIssue.number}.${index + 1}`;
}

export function toKanbanPriority(priority: TaskPriority): KanbanPriority {
  return priority;
}

export const ALL_PRIORITIES: readonly TaskPriority[] = ['urgent', 'high', 'medium', 'low', 'none'];

export function projectMonogram(title: string): string {
  const trimmed = title.trim();
  if (!trimmed) {
    return 'P';
  }
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0]?.[0] ?? ''}${words[1]?.[0] ?? ''}`.toUpperCase();
  }
  return trimmed.slice(0, 2).toUpperCase();
}

export function projectShortName(title: string): string {
  const trimmed = title.trim();
  if (!trimmed) {
    return '';
  }
  const first = trimmed.split(/\s+/)[0];
  return first || trimmed;
}

const PROJECT_BADGE_CLASSES = [
  'bg-project-badge-0 text-project-badge-0-foreground',
  'bg-project-badge-1 text-project-badge-1-foreground',
  'bg-project-badge-2 text-project-badge-2-foreground',
  'bg-project-badge-3 text-project-badge-3-foreground',
  'bg-project-badge-4 text-project-badge-4-foreground',
  'bg-project-badge-5 text-project-badge-5-foreground',
  'bg-project-badge-6 text-project-badge-6-foreground',
  'bg-project-badge-7 text-project-badge-7-foreground',
] as const;

export function projectColorKey(project: Pick<Project, 'projectId' | 'resources'>): string {
  return project.resources[0]?.path || project.projectId;
}

export function projectBadgeToneClass(colorKey: string): string {
  const normalized = colorKey.trim().replaceAll('\\', '/').replace(/\/+$/, '');
  const canonical = normalized.replace(/\/(?:\.claude\/)?worktrees\/[^/]+$/, '');
  if (!canonical) {
    return PROJECT_BADGE_CLASSES[0];
  }
  let hash = 2166136261;
  for (let i = 0; i < canonical.length; i += 1) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (
    PROJECT_BADGE_CLASSES[(hash >>> 0) % PROJECT_BADGE_CLASSES.length] ?? PROJECT_BADGE_CLASSES[0]
  );
}

export function statusBadgeVariant(
  statusKey: string,
  category?: IssueStatusCategory,
): 'warning' | 'info' | 'success' | 'secondary' {
  if (statusKey === 'in_review') {
    return 'info';
  }
  if (category === 'done' || statusKey === 'done') {
    return 'success';
  }
  if (category === 'started' || statusKey === 'in_progress') {
    return 'warning';
  }
  return 'secondary';
}

export function projectStatusBadgeVariant(
  status: ProjectStatus,
): 'success' | 'warning' | 'info' | 'secondary' | 'destructive' {
  switch (status) {
    case 'active':
      return 'success';
    case 'completed':
      return 'info';
    case 'paused':
      return 'warning';
    case 'cancelled':
      return 'destructive';
    default:
      return 'secondary';
  }
}

export function priorityBadgeVariant(
  priority: TaskPriority,
): 'destructive' | 'warning' | 'secondary' {
  if (priority === 'urgent') {
    return 'destructive';
  }
  if (priority === 'high') {
    return 'warning';
  }
  return 'secondary';
}

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export function formatShortDate(iso?: string, includeYear = false): string {
  if (!iso) {
    return '';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.valueOf())) {
    return '';
  }
  const month = MONTHS_SHORT[date.getUTCMonth()] ?? '';
  const day = date.getUTCDate();
  return includeYear ? `${month} ${day}, ${date.getUTCFullYear()}` : `${month} ${day}`;
}

export function formatDateRange(startAt?: string, dueAt?: string): string {
  const start = formatShortDate(startAt);
  const due = formatShortDate(dueAt);
  if (start && due) {
    return `${start} → ${due}`;
  }
  return start || due || '';
}

export function formatElapsedDuration(startedAt?: string, endedAt?: string): string {
  if (!startedAt) {
    return '';
  }
  const startMs = Date.parse(startedAt);
  const endMs = endedAt ? Date.parse(endedAt) : Date.now();
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    return '';
  }
  const totalSec = Math.max(1, Math.round((endMs - startMs) / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    return `${hrs}h ${mins % 60}m`;
  }
  if (mins > 0) {
    return `${mins}m ${secs}s`;
  }
  return `${secs}s`;
}

export function formatUserDisplayName(userId: string | undefined, fallback: string): string {
  if (!userId || userId === 'user' || userId === 'self') {
    return fallback;
  }
  return userId;
}

function statusTreeRank(statusKey: string): number {
  switch (statusKey) {
    case 'in_progress':
      return 0;
    case 'todo':
      return 1;
    case 'in_review':
      return 2;
    case 'backlog':
      return 3;
    default:
      return 4;
  }
}

export function sortProjectTreeIssues(issues: Issue[]): Issue[] {
  return issues.sort((a, b) => {
    const activeDiff = Number(Boolean(b.activeTaskId)) - Number(Boolean(a.activeTaskId));
    if (activeDiff !== 0) {
      return activeDiff;
    }
    const rankDiff = statusTreeRank(a.status) - statusTreeRank(b.status);
    if (rankDiff !== 0) {
      return rankDiff;
    }
    return a.position - b.position || a.number - b.number;
  });
}
