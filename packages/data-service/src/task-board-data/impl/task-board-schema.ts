import { z } from 'zod';
import { eventSchema, pathRefSchema } from '../../common/agent-event-schema';
import { fileRefSchema } from '../../common/file-ref';
import {
  type Issue,
  type IssueActivity,
  type IssueComment,
  type IssueDetailPush,
  type IssueLabel,
  type IssueListPush,
  type IssueTask,
  type IssueTaskEventsPush,
  type Project,
  type ProjectListPush,
  type ProjectResource,
  TaskBoardDataError,
} from '../task-board-data.interface';
import { taskBoardFields } from './task-board-fields';

const string = z.string();
const bool = z.boolean();
const number = z.number();
const nonNegInt = z.int().nonnegative();
const timestamp = z.iso.datetime();
const optionalTime = z
  .union([timestamp, z.literal('')])
  .nullish()
  .transform((value) => value || undefined);
const optionalString = z
  .string()
  .nullish()
  .transform((value) => value || undefined);

export const projectStatusSchema = z.enum([
  'backlog',
  'planned',
  'active',
  'paused',
  'completed',
  'cancelled',
]);
export const taskPrioritySchema = z.enum(['urgent', 'high', 'medium', 'low', 'none']);
export const projectLeadKindSchema = z.enum(['user', 'agent']);
export const projectResourceKindSchema = z.enum(['local_directory']);
export const projectExecutionModeSchema = z.enum(['worktree', 'in_place']);

export const issueStatusCategorySchema = z.enum(['unstarted', 'started', 'done', 'closed']);
export const issueActorKindSchema = z.enum(['user', 'agent', 'system']);
export const issueAssigneeKindSchema = z.enum(['user', 'agent']);
export const issueTaskStatusSchema = z.enum([
  'queued',
  'preparing',
  'running',
  'completed',
  'failed',
  'cancelled',
]);
export const issueTaskTriggerKindSchema = z.enum([
  'assign',
  'status',
  'comment',
  'manual',
  'rerun',
]);

const optionalLeadKind = z
  .union([projectLeadKindSchema, z.literal('')])
  .nullish()
  .transform((value) => value || undefined);
const optionalAssigneeKind = z
  .union([issueAssigneeKindSchema, z.literal('')])
  .nullish()
  .transform((value) => value || undefined);

export function parseTaskBoard<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new TaskBoardDataError('invalid-response', { cause: result.error });
  }
  return result.data;
}

export function decodeTaskBoardJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch (cause) {
    throw new TaskBoardDataError('invalid-response', { cause });
  }
}

export function requireField<T>(value: T | undefined): T {
  if (value === undefined) {
    throw new TaskBoardDataError('invalid-response');
  }
  return value;
}

export function toSeq(value: bigint): number {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 0) {
    throw new TaskBoardDataError('invalid-response');
  }
  return n;
}

const projectResourceSchema = z
  .object({
    [taskBoardFields.resourceId]: string,
    [taskBoardFields.projectId]: string,
    kind: projectResourceKindSchema,
    path: string,
    label: string,
    [taskBoardFields.executionMode]: projectExecutionModeSchema,
    position: z.int(),
    [taskBoardFields.createdAt]: timestamp,
    [taskBoardFields.updatedAt]: timestamp,
  })
  .transform(
    (value): ProjectResource => ({
      resourceId: value.resource_id,
      projectId: value.project_id,
      kind: value.kind,
      path: value.path,
      label: value.label,
      executionMode: value.execution_mode,
      position: value.position,
      createdAt: value.created_at,
      updatedAt: value.updated_at,
    }),
  );

export const projectSchema = z
  .object({
    [taskBoardFields.projectId]: string,
    title: string,
    description: string.default(''),
    icon: string.default(''),
    status: projectStatusSchema,
    priority: taskPrioritySchema,
    [taskBoardFields.leadKind]: optionalLeadKind,
    [taskBoardFields.leadId]: optionalString,
    [taskBoardFields.startAt]: optionalTime,
    [taskBoardFields.dueAt]: optionalTime,
    [taskBoardFields.archivedAt]: optionalTime,
    [taskBoardFields.listSeq]: nonNegInt,
    [taskBoardFields.createdAt]: timestamp,
    [taskBoardFields.updatedAt]: timestamp,
    resources: z.array(projectResourceSchema).nullish(),
  })
  .transform(
    (value): Project => ({
      projectId: value.project_id,
      title: value.title,
      description: value.description,
      icon: value.icon,
      status: value.status,
      priority: value.priority,
      leadKind: value.lead_kind,
      leadId: value.lead_id,
      startAt: value.start_at,
      dueAt: value.due_at,
      archivedAt: value.archived_at,
      listSeq: value.list_seq,
      createdAt: value.created_at,
      updatedAt: value.updated_at,
      resources: value.resources ?? [],
    }),
  );

const issueLabelSchema = z
  .object({
    [taskBoardFields.labelId]: string,
    [taskBoardFields.projectId]: optionalString,
    name: string,
    color: string.default(''),
    description: string.default(''),
    [taskBoardFields.createdAt]: timestamp,
    [taskBoardFields.updatedAt]: timestamp,
  })
  .transform(
    (value): IssueLabel => ({
      labelId: value.label_id,
      projectId: value.project_id,
      name: value.name,
      color: value.color,
      description: value.description,
      createdAt: value.created_at,
      updatedAt: value.updated_at,
    }),
  );

export const issueSchema = z
  .object({
    [taskBoardFields.issueId]: string,
    number: nonNegInt,
    [taskBoardFields.projectId]: optionalString,
    [taskBoardFields.parentIssueId]: optionalString,
    title: string,
    description: string.default(''),
    files: z.array(fileRefSchema).nullish(),
    paths: z.array(pathRefSchema).nullish(),
    status: string,
    priority: taskPrioritySchema,
    position: number,
    cwd: string.default(''),
    [taskBoardFields.assigneeKind]: optionalAssigneeKind,
    [taskBoardFields.assigneeId]: optionalString,
    [taskBoardFields.creatorKind]: issueActorKindSchema,
    [taskBoardFields.creatorId]: optionalString,
    [taskBoardFields.activeTaskId]: optionalString,
    [taskBoardFields.pendingInteractions]: nonNegInt.default(0),
    [taskBoardFields.worktreePath]: string.default(''),
    [taskBoardFields.branchName]: string.default(''),
    [taskBoardFields.startAt]: optionalTime,
    [taskBoardFields.dueAt]: optionalTime,
    [taskBoardFields.pinnedAt]: optionalTime,
    [taskBoardFields.archivedAt]: optionalTime,
    revision: nonNegInt,
    [taskBoardFields.statusRevision]: nonNegInt,
    [taskBoardFields.listSeq]: nonNegInt,
    [taskBoardFields.lastActivityAt]: timestamp,
    [taskBoardFields.createdAt]: timestamp,
    [taskBoardFields.updatedAt]: timestamp,
    labels: z.array(issueLabelSchema).nullish(),
  })
  .transform(
    (value): Issue => ({
      issueId: value.issue_id,
      number: value.number,
      projectId: value.project_id,
      parentIssueId: value.parent_issue_id,
      title: value.title,
      description: value.description,
      files: value.files ?? [],
      paths: value.paths ?? [],
      status: value.status,
      priority: value.priority,
      position: value.position,
      cwd: value.cwd,
      assigneeKind: value.assignee_kind,
      assigneeId: value.assignee_id,
      creatorKind: value.creator_kind,
      creatorId: value.creator_id,
      activeTaskId: value.active_task_id,
      pendingInteractions: value.pending_interactions,
      worktreePath: value.worktree_path,
      branchName: value.branch_name,
      startAt: value.start_at,
      dueAt: value.due_at,
      pinnedAt: value.pinned_at,
      archivedAt: value.archived_at,
      revision: value.revision,
      statusRevision: value.status_revision,
      listSeq: value.list_seq,
      lastActivityAt: value.last_activity_at,
      createdAt: value.created_at,
      updatedAt: value.updated_at,
      labels: value.labels ?? [],
    }),
  );

export const issueCommentSchema = z
  .object({
    [taskBoardFields.commentId]: string,
    [taskBoardFields.issueId]: string,
    [taskBoardFields.parentId]: optionalString,
    [taskBoardFields.authorKind]: issueActorKindSchema,
    [taskBoardFields.authorId]: optionalString,
    [taskBoardFields.sourceTaskId]: optionalString,
    content: string,
    files: z.array(fileRefSchema).nullish(),
    paths: z.array(pathRefSchema).nullish(),
    [taskBoardFields.resolvedAt]: optionalTime,
    [taskBoardFields.deletedAt]: optionalTime,
    revision: nonNegInt,
    [taskBoardFields.createdAt]: timestamp,
    [taskBoardFields.updatedAt]: timestamp,
  })
  .transform(
    (value): IssueComment => ({
      commentId: value.comment_id,
      issueId: value.issue_id,
      parentId: value.parent_id,
      authorKind: value.author_kind,
      authorId: value.author_id,
      sourceTaskId: value.source_task_id,
      content: value.content,
      files: value.files ?? [],
      paths: value.paths ?? [],
      resolvedAt: value.resolved_at,
      deletedAt: value.deleted_at,
      revision: value.revision,
      createdAt: value.created_at,
      updatedAt: value.updated_at,
    }),
  );

export const issueActivitySchema = z
  .object({
    [taskBoardFields.activityId]: string,
    [taskBoardFields.issueId]: string,
    [taskBoardFields.actorKind]: issueActorKindSchema,
    [taskBoardFields.actorId]: optionalString,
    action: string,
    details: string.default(''),
    [taskBoardFields.createdAt]: timestamp,
  })
  .transform(
    (value): IssueActivity => ({
      activityId: value.activity_id,
      issueId: value.issue_id,
      actorKind: value.actor_kind,
      actorId: value.actor_id,
      action: value.action,
      details: value.details,
      createdAt: value.created_at,
    }),
  );

export const issueTaskSchema = z
  .object({
    [taskBoardFields.taskId]: string,
    [taskBoardFields.issueId]: string,
    [taskBoardFields.agentId]: string,
    [taskBoardFields.sessionId]: optionalString,
    [taskBoardFields.turnId]: optionalString,
    [taskBoardFields.startSeq]: nonNegInt.default(0),
    status: issueTaskStatusSchema,
    [taskBoardFields.triggerKind]: issueTaskTriggerKindSchema,
    [taskBoardFields.triggerCommentId]: optionalString,
    [taskBoardFields.coalescedCommentIds]: z.array(string).nullish(),
    [taskBoardFields.forceFreshSession]: bool.default(false),
    cwd: string.default(''),
    [taskBoardFields.worktreePath]: string.default(''),
    [taskBoardFields.branchName]: string.default(''),
    [taskBoardFields.resultSummary]: string.default(''),
    [taskBoardFields.errorCode]: z.int().nullish(),
    [taskBoardFields.errorMsg]: optionalString,
    [taskBoardFields.queuedAt]: timestamp,
    [taskBoardFields.startedAt]: optionalTime,
    [taskBoardFields.endedAt]: optionalTime,
  })
  .transform(
    (value): IssueTask => ({
      taskId: value.task_id,
      issueId: value.issue_id,
      agentId: value.agent_id,
      sessionId: value.session_id,
      turnId: value.turn_id,
      startSeq: value.start_seq,
      status: value.status,
      triggerKind: value.trigger_kind,
      triggerCommentId: value.trigger_comment_id,
      coalescedCommentIds: value.coalesced_comment_ids ?? [],
      forceFreshSession: value.force_fresh_session,
      cwd: value.cwd,
      worktreePath: value.worktree_path,
      branchName: value.branch_name,
      resultSummary: value.result_summary,
      errorCode: value.error_code ?? undefined,
      errorMsg: value.error_msg,
      queuedAt: value.queued_at,
      startedAt: value.started_at,
      endedAt: value.ended_at,
    }),
  );

export const projectListPushSchema = z
  .discriminatedUnion('type', [
    z.object({
      type: z.literal('project.summaries'),
      [taskBoardFields.listSeq]: nonNegInt,
      projects: z.array(projectSchema),
    }),
    z.object({
      type: z.literal('project.deleted'),
      [taskBoardFields.listSeq]: nonNegInt,
      [taskBoardFields.projectId]: string,
    }),
  ])
  .transform(
    (value): ProjectListPush =>
      value.type === 'project.summaries'
        ? { type: value.type, listSeq: value.list_seq, projects: value.projects }
        : { type: value.type, listSeq: value.list_seq, projectId: value.project_id },
  );

export const issueListPushSchema = z
  .discriminatedUnion('type', [
    z.object({
      type: z.literal('issue.summaries'),
      [taskBoardFields.listSeq]: nonNegInt,
      issues: z.array(issueSchema),
    }),
    z.object({
      type: z.literal('issue.deleted'),
      [taskBoardFields.listSeq]: nonNegInt,
      [taskBoardFields.issueId]: string,
    }),
  ])
  .transform(
    (value): IssueListPush =>
      value.type === 'issue.summaries'
        ? { type: value.type, listSeq: value.list_seq, issues: value.issues }
        : { type: value.type, listSeq: value.list_seq, issueId: value.issue_id },
  );

export const issueDetailPushSchema = z
  .discriminatedUnion('type', [
    z.object({ type: z.literal('issue.updated'), issue: issueSchema }),
    z.object({ type: z.literal('issue_comment.created'), comment: issueCommentSchema }),
    z.object({ type: z.literal('issue_comment.updated'), comment: issueCommentSchema }),
    z.object({
      type: z.literal('issue_comment.deleted'),
      [taskBoardFields.issueId]: string,
      [taskBoardFields.commentId]: string,
    }),
    z.object({ type: z.literal('issue_activity.created'), activity: issueActivitySchema }),
    z.object({ type: z.literal('issue_task.updated'), task: issueTaskSchema }),
  ])
  .transform((value): IssueDetailPush => {
    if (value.type === 'issue_comment.deleted') {
      return {
        type: value.type,
        issueId: value.issue_id,
        commentId: value.comment_id,
      };
    }
    return value;
  });

export const issueTaskEventsPushSchema = z
  .object({
    type: z.literal('issue_task.events'),
    [taskBoardFields.fromSeq]: z.number().int().nonnegative(),
    [taskBoardFields.toSeq]: z.number().int().nonnegative(),
    [taskBoardFields.taskId]: string,
    events: z.array(eventSchema),
  })
  .transform(
    (value): IssueTaskEventsPush => ({
      type: value.type,
      taskId: value.task_id,
      fromSeq: value.from_seq,
      toSeq: value.to_seq,
      events: value.events,
    }),
  );
