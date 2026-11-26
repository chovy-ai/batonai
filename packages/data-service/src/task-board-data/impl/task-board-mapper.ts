import type {
  Issue as WireIssue,
  IssueActivity as WireIssueActivity,
  IssueComment as WireIssueComment,
  IssueLabel as WireIssueLabel,
  IssueStatus as WireIssueStatus,
  IssueTask as WireIssueTask,
  IssueWorktreeStatus as WireIssueWorktreeStatus,
  ProjectIssueStats as WireProjectIssueStats,
} from '@batonai/proto/daemon/v1/issue';
import type {
  DirectoryProbe as WireDirectoryProbe,
  Project as WireProject,
  ProjectResource as WireProjectResource,
} from '@batonai/proto/daemon/v1/project';
import { formatTimestamp } from '../../common/agent-event-mapper';
import { pathKind } from '../../common/agent-event-schema';
import { mapFile } from '../../common/file-ref';
import type {
  DirectoryProbe,
  Issue,
  IssueActivity,
  IssueComment,
  IssueLabel,
  IssueStatus,
  IssueTask,
  IssueWorktreeStatus,
  Project,
  ProjectIssueStats,
  ProjectResource,
} from '../task-board-data.interface';
import {
  issueActorKindSchema,
  issueAssigneeKindSchema,
  issueStatusCategorySchema,
  issueTaskStatusSchema,
  issueTaskTriggerKindSchema,
  parseTaskBoard,
  projectExecutionModeSchema,
  projectLeadKindSchema,
  projectResourceKindSchema,
  projectStatusSchema,
  requireField,
  taskPrioritySchema,
  toSeq,
} from './task-board-schema';

export function mapProjectResource(wire: WireProjectResource | undefined): ProjectResource {
  const {
    resourceId,
    projectId,
    kind,
    path,
    label,
    executionMode,
    position,
    createdAt,
    updatedAt,
  } = requireField(wire);
  return {
    resourceId,
    projectId,
    kind: parseTaskBoard(projectResourceKindSchema, kind),
    path,
    label,
    executionMode: parseTaskBoard(projectExecutionModeSchema, executionMode),
    position,
    createdAt: formatTimestamp(createdAt),
    updatedAt: formatTimestamp(updatedAt),
  };
}

export function mapProject(wire: WireProject | undefined): Project {
  const {
    projectId,
    title,
    description,
    icon,
    status,
    priority,
    leadKind,
    leadId,
    startAt,
    dueAt,
    archivedAt,
    listSeq,
    createdAt,
    updatedAt,
    resources,
  } = requireField(wire);
  return {
    projectId,
    title,
    description,
    icon,
    status: parseTaskBoard(projectStatusSchema, status),
    priority: parseTaskBoard(taskPrioritySchema, priority),
    leadKind: leadKind ? parseTaskBoard(projectLeadKindSchema, leadKind) : undefined,
    leadId: leadId || undefined,
    startAt: startAt ? formatTimestamp(startAt) : undefined,
    dueAt: dueAt ? formatTimestamp(dueAt) : undefined,
    archivedAt: archivedAt ? formatTimestamp(archivedAt) : undefined,
    listSeq: toSeq(listSeq),
    createdAt: formatTimestamp(createdAt),
    updatedAt: formatTimestamp(updatedAt),
    resources: resources.map(mapProjectResource),
  };
}

export function mapDirectoryProbe(wire: WireDirectoryProbe | undefined): DirectoryProbe {
  const { path, isGitRepo, gitRoot, hasHead, supportsWorktree, recommendedExecutionMode } =
    requireField(wire);
  return {
    path,
    isGitRepo,
    gitRoot,
    hasHead,
    supportsWorktree,
    recommendedExecutionMode: parseTaskBoard(projectExecutionModeSchema, recommendedExecutionMode),
  };
}

export function mapIssueStatus(wire: WireIssueStatus | undefined): IssueStatus {
  const { key, name, description, category, color, icon, isSystem, position, archivedAt } =
    requireField(wire);
  return {
    key,
    name,
    description,
    category: parseTaskBoard(issueStatusCategorySchema, category),
    color,
    icon,
    isSystem,
    position,
    archivedAt: archivedAt ? formatTimestamp(archivedAt) : undefined,
  };
}

export function mapIssueLabel(wire: WireIssueLabel | undefined): IssueLabel {
  const { labelId, projectId, name, color, description, createdAt, updatedAt } = requireField(wire);
  return {
    labelId,
    projectId: projectId || undefined,
    name,
    color,
    description,
    createdAt: formatTimestamp(createdAt),
    updatedAt: formatTimestamp(updatedAt),
  };
}

export function mapIssue(wire: WireIssue | undefined): Issue {
  const {
    issueId,
    number,
    projectId,
    parentIssueId,
    title,
    description,
    paths,
    files,
    status,
    priority,
    position,
    cwd,
    assigneeKind,
    assigneeId,
    creatorKind,
    creatorId,
    activeTaskId,
    pendingInteractions,
    worktreePath,
    branchName,
    startAt,
    dueAt,
    pinnedAt,
    archivedAt,
    revision,
    statusRevision,
    listSeq,
    lastActivityAt,
    createdAt,
    updatedAt,
    labels,
  } = requireField(wire);
  return {
    issueId,
    number: toSeq(number),
    projectId: projectId || undefined,
    parentIssueId: parentIssueId || undefined,
    title,
    description,
    paths: paths.map(({ path, kind }) => ({ path, kind: parseTaskBoard(pathKind, kind) })),
    files: files.map(mapFile),
    status,
    priority: parseTaskBoard(taskPrioritySchema, priority),
    position,
    cwd,
    assigneeKind: assigneeKind ? parseTaskBoard(issueAssigneeKindSchema, assigneeKind) : undefined,
    assigneeId: assigneeId || undefined,
    creatorKind: parseTaskBoard(issueActorKindSchema, creatorKind),
    creatorId: creatorId || undefined,
    activeTaskId: activeTaskId || undefined,
    pendingInteractions,
    worktreePath,
    branchName,
    startAt: startAt ? formatTimestamp(startAt) : undefined,
    dueAt: dueAt ? formatTimestamp(dueAt) : undefined,
    pinnedAt: pinnedAt ? formatTimestamp(pinnedAt) : undefined,
    archivedAt: archivedAt ? formatTimestamp(archivedAt) : undefined,
    revision: toSeq(revision),
    statusRevision: toSeq(statusRevision),
    listSeq: toSeq(listSeq),
    lastActivityAt: formatTimestamp(lastActivityAt),
    createdAt: formatTimestamp(createdAt),
    updatedAt: formatTimestamp(updatedAt),
    labels: labels.map(mapIssueLabel),
  };
}

export function mapIssueComment(wire: WireIssueComment | undefined): IssueComment {
  const {
    commentId,
    issueId,
    parentId,
    authorKind,
    authorId,
    sourceTaskId,
    content,
    files,
    paths,
    resolvedAt,
    deletedAt,
    revision,
    createdAt,
    updatedAt,
  } = requireField(wire);
  return {
    commentId,
    issueId,
    parentId: parentId || undefined,
    authorKind: parseTaskBoard(issueActorKindSchema, authorKind),
    authorId: authorId || undefined,
    sourceTaskId: sourceTaskId || undefined,
    content,
    files: files.map(mapFile),
    paths: paths.map(({ path, kind }) => ({ path, kind: parseTaskBoard(pathKind, kind) })),
    resolvedAt: resolvedAt ? formatTimestamp(resolvedAt) : undefined,
    deletedAt: deletedAt ? formatTimestamp(deletedAt) : undefined,
    revision: toSeq(revision),
    createdAt: formatTimestamp(createdAt),
    updatedAt: formatTimestamp(updatedAt),
  };
}

export function mapIssueActivity(wire: WireIssueActivity | undefined): IssueActivity {
  const { activityId, issueId, actorKind, actorId, action, details, createdAt } =
    requireField(wire);
  return {
    activityId,
    issueId,
    actorKind: parseTaskBoard(issueActorKindSchema, actorKind),
    actorId: actorId || undefined,
    action,
    details,
    createdAt: formatTimestamp(createdAt),
  };
}

export function mapIssueTask(wire: WireIssueTask | undefined): IssueTask {
  const {
    taskId,
    issueId,
    agentId,
    sessionId,
    turnId,
    startSeq,
    status,
    triggerKind,
    triggerCommentId,
    coalescedCommentIds,
    forceFreshSession,
    cwd,
    worktreePath,
    branchName,
    resultSummary,
    errorCode,
    errorMsg,
    queuedAt,
    startedAt,
    endedAt,
  } = requireField(wire);
  return {
    taskId,
    issueId,
    agentId,
    sessionId: sessionId || undefined,
    turnId: turnId || undefined,
    startSeq: toSeq(startSeq),
    status: parseTaskBoard(issueTaskStatusSchema, status),
    triggerKind: parseTaskBoard(issueTaskTriggerKindSchema, triggerKind),
    triggerCommentId: triggerCommentId || undefined,
    coalescedCommentIds: [...coalescedCommentIds],
    forceFreshSession,
    cwd,
    worktreePath,
    branchName,
    resultSummary,
    errorCode: errorCode === undefined ? undefined : errorCode,
    errorMsg: errorMsg || undefined,
    queuedAt: formatTimestamp(queuedAt),
    startedAt: startedAt ? formatTimestamp(startedAt) : undefined,
    endedAt: endedAt ? formatTimestamp(endedAt) : undefined,
  };
}

export function mapProjectIssueStats(wire: WireProjectIssueStats | undefined): ProjectIssueStats {
  const { projectId, total, unstarted, started, done, closed, activeTasks } = requireField(wire);
  return { projectId, total, unstarted, started, done, closed, activeTasks };
}

export function mapIssueWorktreeStatus(
  wire: WireIssueWorktreeStatus | undefined,
): IssueWorktreeStatus {
  const { exists, worktreePath, branchName, dirtyFiles } = requireField(wire);
  return { exists, worktreePath, branchName, dirtyFiles };
}
