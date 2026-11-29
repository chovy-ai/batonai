import {
  IssueSchema,
  IssueTaskSchema,
  IssueWorktreeStatusSchema,
} from '@batonai/proto/daemon/v1/issue';
import { DirectoryProbeSchema, ProjectSchema } from '@batonai/proto/daemon/v1/project';
import { create } from '@bufbuild/protobuf';
import { TimestampSchema } from '@bufbuild/protobuf/wkt';
import { describe, expect, it } from 'vitest';
import { TaskBoardDataError } from '../task-board-data.interface';
import {
  mapDirectoryProbe,
  mapIssue,
  mapIssueTask,
  mapIssueWorktreeStatus,
  mapProject,
} from './task-board-mapper';
import {
  issueDetailPushSchema,
  issueListPushSchema,
  issueTaskEventsPushSchema,
  parseTaskBoard,
  projectListPushSchema,
} from './task-board-schema';

function ts(seconds = 1_732_600_000n) {
  return create(TimestampSchema, { seconds, nanos: 0 });
}

describe('task-board-mapper and stream push schemas', () => {
  it('maps wire Project and DirectoryProbe accurately', () => {
    const project = mapProject(
      create(ProjectSchema, {
        projectId: 'proj-1',
        title: 'Core Engine',
        description: 'Backend runtime',
        icon: 'cpu',
        status: 'active',
        priority: 'high',
        leadKind: 'agent',
        leadId: 'agent-1',
        listSeq: 7n,
        createdAt: ts(),
        updatedAt: ts(),
        resources: [
          {
            resourceId: 'res-1',
            projectId: 'proj-1',
            kind: 'local_directory',
            path: '/tmp/repo',
            label: 'main-repo',
            executionMode: 'worktree',
            position: 0,
            createdAt: ts(),
            updatedAt: ts(),
          },
        ],
      }),
    );

    expect(project.projectId).toBe('proj-1');
    expect(project.status).toBe('active');
    expect(project.leadKind).toBe('agent');
    expect(project.listSeq).toBe(7);
    expect(project.resources).toHaveLength(1);
    expect(project.resources[0]?.executionMode).toBe('worktree');

    const probe = mapDirectoryProbe(
      create(DirectoryProbeSchema, {
        path: '/tmp/repo',
        isGitRepo: true,
        gitRoot: '/tmp/repo',
        hasHead: true,
        supportsWorktree: true,
        recommendedExecutionMode: 'worktree',
      }),
    );
    expect(probe.supportsWorktree).toBe(true);
    expect(probe.recommendedExecutionMode).toBe('worktree');
  });

  it('maps wire Issue, IssueTask, and IssueWorktreeStatus accurately', () => {
    const issue = mapIssue(
      create(IssueSchema, {
        issueId: 'iss-1',
        number: 42n,
        projectId: 'proj-1',
        title: 'Fix startup crash',
        description: 'Crash log attached',
        status: 'in_progress',
        priority: 'urgent',
        position: 1000,
        assigneeKind: 'agent',
        assigneeId: 'agent-1',
        creatorKind: 'user',
        activeTaskId: 'task-1',
        pendingInteractions: 1,
        worktreePath: '/tmp/wt/iss-1',
        branchName: 'baton/issue-42',
        revision: 3n,
        statusRevision: 2n,
        listSeq: 19n,
        lastActivityAt: ts(),
        createdAt: ts(),
        updatedAt: ts(),
        files: [{ fileId: 'f-1', name: 'crash.log', mimeType: 'text/plain', size: 128n }],
        paths: [{ path: 'daemon/main.go', kind: 'file' }],
        labels: [
          {
            labelId: 'lbl-1',
            name: 'Bug',
            color: '#ef4444',
            description: '',
            createdAt: ts(),
            updatedAt: ts(),
          },
        ],
      }),
    );

    expect(issue.number).toBe(42);
    expect(issue.files[0]).toEqual({
      fileId: 'f-1',
      name: 'crash.log',
      mimeType: 'text/plain',
      size: 128,
    });
    expect(issue.paths[0]).toEqual({ path: 'daemon/main.go', kind: 'file' });
    expect(issue.labels[0]?.name).toBe('Bug');

    const task = mapIssueTask(
      create(IssueTaskSchema, {
        taskId: 'task-1',
        issueId: 'iss-1',
        agentId: 'agent-1',
        sessionId: 'sess-1',
        turnId: 'turn-1',
        startSeq: 5n,
        status: 'running',
        triggerKind: 'assign',
        coalescedCommentIds: ['c-1'],
        forceFreshSession: false,
        cwd: '/tmp/wt/iss-1',
        worktreePath: '/tmp/wt/iss-1',
        branchName: 'baton/issue-42',
        queuedAt: ts(),
        startedAt: ts(),
      }),
    );
    expect(task.taskId).toBe('task-1');
    expect(task.startSeq).toBe(5);
    expect(task.coalescedCommentIds).toEqual(['c-1']);

    const wt = mapIssueWorktreeStatus(
      create(IssueWorktreeStatusSchema, {
        exists: true,
        worktreePath: '/tmp/wt/iss-1',
        branchName: 'baton/issue-42',
        dirtyFiles: 2,
      }),
    );
    expect(wt.dirtyFiles).toBe(2);
  });

  it('parses all task-board stream push payloads and rejects invalid ones', () => {
    const now = '2026-11-26T00:00:00Z';

    const projPush = parseTaskBoard(
      projectListPushSchema,
      JSON.parse(
        `{"type":"project.summaries","list_seq":4,"projects":[{"project_id":"proj-1","title":"Core","status":"active","priority":"medium","list_seq":4,"created_at":"${now}","updated_at":"${now}"}]}`,
      ),
    );
    expect(projPush.type).toBe('project.summaries');

    const issuePush = parseTaskBoard(
      issueListPushSchema,
      JSON.parse('{"type":"issue.deleted","list_seq":9,"issue_id":"iss-9"}'),
    );
    expect(issuePush).toEqual({ type: 'issue.deleted', listSeq: 9, issueId: 'iss-9' });

    const detailPush = parseTaskBoard(
      issueDetailPushSchema,
      JSON.parse(
        `{"type":"issue_comment.created","comment":{"comment_id":"c-1","issue_id":"iss-1","author_kind":"agent","author_id":"agent-1","content":"Fixed!","revision":1,"created_at":"${now}","updated_at":"${now}"}}`,
      ),
    );
    expect(detailPush.type).toBe('issue_comment.created');

    const eventsPush = parseTaskBoard(
      issueTaskEventsPushSchema,
      JSON.parse(
        `{"type":"issue_task.events","task_id":"task-1","from_seq":1,"to_seq":1,"events":[{"seq":1,"turn_id":"turn-1","turn_seq":1,"item_id":"item-1","final":false,"created_at":"${now}","first_seq":1,"first_at":"${now}","type":"item.started","payload":{"item_id":"item-1","kind":"assistant_text","status":"in_progress","text":"Working..."}}]}`,
      ),
    );
    expect(eventsPush.type).toBe('issue_task.events');
    if (eventsPush.type === 'issue_task.events') {
      expect(eventsPush.events).toHaveLength(1);
      expect(eventsPush.events[0]?.type).toBe('item.started');
    }

    expect(() =>
      parseTaskBoard(issueListPushSchema, JSON.parse('{"type":"unknown","list_seq":1}')),
    ).toThrow(TaskBoardDataError);
  });
});
