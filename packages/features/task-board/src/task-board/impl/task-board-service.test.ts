import { DaemonRequestError, StatusCode } from '@batonai/infra';
import { autorun } from 'mobx';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createTestTaskBoard,
  flushMicrotasks,
  makeComment,
  makeIssue,
  makeProject,
  makeTask,
} from '../../test-support/task-board-fixture.test';

describe('TaskBoardService', () => {
  const cleanups: Array<() => void> = [];

  afterEach(() => {
    while (cleanups.length > 0) {
      cleanups.pop()?.();
    }
  });

  function setup() {
    const ctx = createTestTaskBoard();
    cleanups.push(ctx.dispose);
    return ctx;
  }

  it('retries a failed transcript without replacing the retained run', async () => {
    const { service, data } = setup();
    const task = makeTask({ taskId: 'retry-task' });
    const list = data.listTaskTurns.bind(data);
    const fetch = vi
      .spyOn(data, 'listTaskTurns')
      .mockRejectedValueOnce(new Error('Transcript unavailable'))
      .mockImplementation(list);
    const hold = service.openTaskRun(task.taskId, task);
    await flushMicrotasks();
    const run = service.taskRun(task.taskId);
    expect(run?.sync.status).toBe('error');
    expect(run?.error?.message).toBe('Transcript unavailable');
    service.retryTaskRun(task.taskId);
    service.retryTaskRun(task.taskId);
    await flushMicrotasks();
    expect(service.taskRun(task.taskId)).toBe(run);
    expect(run?.sync.status).toBe('live');
    expect(run?.error).toBeUndefined();
    expect(fetch).toHaveBeenCalledTimes(2);
    hold.dispose();
    service.retryTaskRun(task.taskId);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('opens the inspected worktree and reports launch failure beside that action', async () => {
    const { service, data, hostFiles } = setup();
    const issue = makeIssue({ issueId: 'editor-issue', worktreePath: '/worktrees/issue' });
    data.issues.set(issue.issueId, issue);
    const open = vi
      .spyOn(hostFiles, 'openDirectoryInEditor')
      .mockRejectedValueOnce(new Error('Editor is unavailable'))
      .mockResolvedValue(undefined);
    const hold = service.openIssue(issue.issueId);
    await flushMicrotasks();
    const detail = service.issueDetail(issue.issueId);
    service.openIssueWorktree(issue.issueId);
    service.openIssueWorktree(issue.issueId);
    expect(detail?.worktreeOpening).toBe(true);
    await flushMicrotasks();
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith(detail?.worktree?.worktreePath || issue.worktreePath);
    expect(detail?.worktreeOpening).toBe(false);
    expect(detail?.worktreeOpenError?.message).toBe('Editor is unavailable');
    service.openIssueWorktree(issue.issueId);
    await flushMicrotasks();
    expect(open).toHaveBeenCalledTimes(2);
    expect(detail?.worktreeOpenError).toBeUndefined();
    hold.dispose();
  });

  describe('Project catalog & cascading deletes', () => {
    it('loads projects, filters by query/status, manages resources, and cascades project deletion to board', async () => {
      const { service, data } = setup();
      const proj1 = makeProject({
        projectId: 'proj-1',
        title: 'Core Engine',
        status: 'active',
        listSeq: 2,
      });
      const proj2 = makeProject({
        projectId: 'proj-2',
        title: 'Mobile App',
        status: 'paused',
        listSeq: 3,
      });
      data.projects.set(proj1.projectId, proj1);
      data.projects.set(proj2.projectId, proj2);
      data.projectSeq = 3;
      data.stats = [
        {
          projectId: 'proj-1',
          total: 4,
          unstarted: 2,
          started: 1,
          done: 1,
          closed: 0,
          activeTasks: 1,
        },
      ];

      const label = {
        labelId: 'lbl-1',
        projectId: 'proj-1',
        name: 'Backend',
        color: '#3b82f6',
        description: '',
        createdAt: '2026-11-26T10:00:00Z',
        updatedAt: '2026-11-26T10:00:00Z',
      };
      data.labels.set(label.labelId, label);
      const issue = makeIssue({
        issueId: 'iss-1',
        projectId: 'proj-1',
        labels: [label],
        listSeq: 2,
      });
      data.issues.set(issue.issueId, issue);
      data.issueSeq = 2;

      service.start();
      await flushMicrotasks();

      expect(service.projects.status).toBe('ready');
      expect(service.projects.filteredProjects.map((p) => p.projectId)).toEqual([
        'proj-1',
        'proj-2',
      ]);
      expect(service.projects.stats.get('proj-1')?.unstarted).toBe(2);

      // Filter by status & query
      service.setProjectStatusFilter('paused');
      expect(service.projects.filteredProjects.map((p) => p.projectId)).toEqual(['proj-2']);
      service.setProjectStatusFilter('all');
      service.setProjectQuery('core');
      expect(service.projects.filteredProjects.map((p) => p.projectId)).toEqual(['proj-1']);
      service.setProjectQuery('');

      // Probe directory & add/update/delete project resource
      const gitProbe = await service.probeDirectory('/Users/dev/git-repo');
      expect(gitProbe.isGitRepo).toBe(true);
      expect(gitProbe.supportsWorktree).toBe(true);
      expect(gitProbe.recommendedExecutionMode).toBe('worktree');

      const plainProbe = await service.probeDirectory('/Users/dev/plain-dir');
      expect(plainProbe.isGitRepo).toBe(false);
      expect(plainProbe.recommendedExecutionMode).toBe('in_place');

      const res = await service.addProjectResource('proj-1', {
        path: '/Users/dev/repo',
        label: 'main-repo',
        executionMode: 'worktree',
      });
      expect(service.projects.projects.get('proj-1')?.resources).toHaveLength(1);

      await service.updateProjectResource('proj-1', res.resourceId, { label: 'daemon-repo' });
      expect(service.projects.projects.get('proj-1')?.resources[0]?.label).toBe('daemon-repo');

      await service.deleteProjectResource('proj-1', res.resourceId);
      expect(service.projects.projects.get('proj-1')?.resources).toHaveLength(0);

      // Select project on board, then delete project -> cascades to board
      service.setBoardProjectScope('proj-1');
      service.toggleBoardLabel('lbl-1');
      await service.deleteProject('proj-1');

      expect(service.projects.projects.has('proj-1')).toBe(false);
      expect(service.board.projectId).toBe('all');
      expect(service.board.labels.has('lbl-1')).toBe(false);
      expect(service.board.labelIds.has('lbl-1')).toBe(false);
      expect(service.board.issues.get('iss-1')?.projectId).toBeUndefined();
      expect(service.board.issues.get('iss-1')?.labels).toEqual([]);
    });
  });

  describe('Board columns, filters, optimistic drag-drop, and stream sync', () => {
    it('groups issues by status, filters, sorts, and handles batch updates', async () => {
      const { service, data } = setup();
      const lblBug = {
        labelId: 'lbl-bug',
        name: 'Bug',
        color: '#ef4444',
        description: '',
        createdAt: '2026-11-26T10:00:00Z',
        updatedAt: '2026-11-26T10:00:00Z',
      };
      data.labels.set(lblBug.labelId, lblBug);

      data.issues.set(
        'iss-1',
        makeIssue({
          issueId: 'iss-1',
          number: 1,
          title: 'Crash on boot',
          status: 'todo',
          priority: 'urgent',
          position: 2000,
          assigneeKind: 'agent',
          assigneeId: 'agent-1',
          labels: [lblBug],
          listSeq: 2,
        }),
      );
      data.issues.set(
        'iss-2',
        makeIssue({
          issueId: 'iss-2',
          number: 2,
          title: 'Write docs',
          status: 'todo',
          priority: 'low',
          position: 1000,
          listSeq: 3,
        }),
      );
      data.issues.set(
        'iss-sub',
        makeIssue({
          issueId: 'iss-sub',
          number: 3,
          title: 'Subtask of crash',
          parentIssueId: 'iss-1',
          status: 'todo',
          priority: 'medium',
          position: 1500,
          listSeq: 4,
        }),
      );
      data.issueSeq = 4;

      service.start();
      await flushMicrotasks();

      // Default excludes sub-issues and sorts by position ascending
      const todoCol = () => service.board.columns.find((col) => col.status.key === 'todo');
      expect(todoCol()?.issues.map((i) => i.issueId)).toEqual(['iss-2', 'iss-1']);

      // Include sub-issues
      service.setBoardIncludeSubIssues(true);
      expect(todoCol()?.issues.map((i) => i.issueId)).toEqual(['iss-2', 'iss-sub', 'iss-1']);

      // Sort by priority (urgent first)
      service.setBoardSortBy('priority');
      expect(todoCol()?.issues.map((i) => i.issueId)).toEqual(['iss-1', 'iss-sub', 'iss-2']);

      // Filter by assignee and label
      service.setBoardAssigneeFilter('agent:agent-1');
      expect(todoCol()?.issues.map((i) => i.issueId)).toEqual(['iss-1']);

      service.clearBoardFilters();
      expect(todoCol()?.issues.map((i) => i.issueId)).toEqual(['iss-1', 'iss-2']);

      // Multi-select + batch update
      service.toggleIssueSelection('iss-1');
      service.toggleIssueSelection('iss-2');
      await service.batchUpdateIssues({ issueIds: ['iss-1', 'iss-2'], status: 'in_progress' });

      expect(service.board.selectedIds.size).toBe(0);
      expect(
        service.board.columns.find((c) => c.status.key === 'in_progress')?.issues,
      ).toHaveLength(2);
    });

    it('applies optimistic move, ignores stale pushes during move, and rolls back on failure', async () => {
      const { service, data } = setup();
      data.issues.set(
        'iss-1',
        makeIssue({ issueId: 'iss-1', status: 'todo', position: 1000, revision: 1, listSeq: 5 }),
      );
      data.issues.set(
        'iss-2',
        makeIssue({
          issueId: 'iss-2',
          status: 'in_progress',
          position: 1000,
          revision: 1,
          listSeq: 6,
        }),
      );
      data.issues.set(
        'iss-3',
        makeIssue({
          issueId: 'iss-3',
          status: 'in_progress',
          position: 2000,
          revision: 1,
          listSeq: 7,
        }),
      );
      data.issueSeq = 7;

      service.start();
      await flushMicrotasks();

      // Hold moveIssue in-flight so we can inspect optimistic state and test stale push protection
      let resolveMove!: (issue: ReturnType<typeof makeIssue>) => void;
      data.moveIssueOverride = () =>
        new Promise((resolve) => {
          resolveMove = resolve;
        });

      const movePromise = service.moveIssue('iss-1', 'in_progress', 1);
      // Optimistically moved between iss-2 (1000) and iss-3 (2000) => 1500
      expect(service.board.movingIds.has('iss-1')).toBe(true);
      expect(service.board.issues.get('iss-1')?.status).toBe('in_progress');
      expect(service.board.issues.get('iss-1')?.position).toBe(1500);

      // A stale push with <= listSeq arrives mid-move -> must NOT clobber optimistic state
      data.emitIssues({
        type: 'issue.summaries',
        listSeq: 5,
        issues: [makeIssue({ issueId: 'iss-1', status: 'todo', position: 1000, listSeq: 5 })],
      });
      expect(service.board.issues.get('iss-1')?.status).toBe('in_progress');

      // Complete the move
      resolveMove(
        makeIssue({
          issueId: 'iss-1',
          status: 'in_progress',
          position: 1500,
          revision: 2,
          listSeq: 8,
        }),
      );
      await movePromise;
      expect(service.board.movingIds.has('iss-1')).toBe(false);
      expect(service.board.issues.get('iss-1')?.revision).toBe(2);

      // Failure with issueConflict rolls back and reloads fresh server state
      data.issues.set(
        'iss-1',
        makeIssue({
          issueId: 'iss-1',
          status: 'in_review',
          position: 3000,
          revision: 3,
          listSeq: 9,
        }),
      );
      data.moveIssueOverride = async () => {
        throw new DaemonRequestError(StatusCode.issueConflict, 'conflict');
      };

      await expect(service.moveIssue('iss-1', 'done', 0)).rejects.toThrow('conflict');
      expect(service.board.movingIds.has('iss-1')).toBe(false);
      expect(service.board.issues.get('iss-1')?.status).toBe('in_review');
    });

    it('guards deleted tombstones against older listSeq pushes and resyncs on reconnect', async () => {
      const { service, data, stream } = setup();
      data.issues.set('iss-1', makeIssue({ issueId: 'iss-1', listSeq: 2 }));
      data.issueSeq = 2;

      service.start();
      await flushMicrotasks();

      // Server emits deletion at seq 5
      data.emitIssues({ type: 'issue.deleted', issueId: 'iss-1', listSeq: 5 });
      expect(service.board.issues.has('iss-1')).toBe(false);

      // Stale summary at seq 4 arrives after deletion -> ignored by tombstone
      data.emitIssues({
        type: 'issue.summaries',
        listSeq: 4,
        issues: [makeIssue({ issueId: 'iss-1', listSeq: 4 })],
      });
      expect(service.board.issues.has('iss-1')).toBe(false);

      // New issue added on server before reconnect resync
      data.issues.delete('iss-1');
      data.issues.set('iss-2', makeIssue({ issueId: 'iss-2', number: 2, listSeq: 6 }));
      data.issueSeq = 6;
      await stream.triggerResync();
      expect(service.board.issues.has('iss-2')).toBe(true);
    });
  });

  describe('Issue detail, LRU retention, comments, tasks, and worktree', () => {
    it('opens detail with ref-counting, handles live pushes, comments, worktree, and evicts LRU > 20', async () => {
      const { service, data } = setup();
      const issue = makeIssue({
        issueId: 'iss-1',
        worktreePath: '/tmp/wt/iss-1',
        branchName: 'baton/issue-1',
        listSeq: 2,
      });
      data.issues.set('iss-1', issue);
      data.comments.set('iss-1', [makeComment({ commentId: 'c-1', content: 'Initial note' })]);
      data.worktrees.set('iss-1', {
        exists: true,
        worktreePath: '/tmp/wt/iss-1',
        branchName: 'baton/issue-1',
        dirtyFiles: 2,
      });

      const holdA = service.openIssue('iss-1');
      const holdB = service.openIssue('iss-1');
      await flushMicrotasks();

      const detail = service.issueDetail('iss-1');
      expect(detail?.status).toBe('ready');
      expect(detail?.orderedComments).toHaveLength(1);
      expect(detail?.worktree?.dirtyFiles).toBe(2);

      // Add, resolve, delete comment
      const added = await service.addComment({ issueId: 'iss-1', content: 'Second note' });
      expect(detail?.orderedComments).toHaveLength(2);
      await service.resolveComment('iss-1', added.commentId, true);
      expect(detail?.comments.get(added.commentId)?.resolvedAt).toBeDefined();
      await service.deleteComment('iss-1', added.commentId);
      expect(detail?.orderedComments).toHaveLength(1);

      // Create sub-issue
      const sub = await service.createSubIssue('iss-1', { title: 'Child task' });
      expect(detail?.subIssues.map((item) => item.issueId)).toContain(sub.issueId);

      // Run & cancel issue task
      const runTask = await service.runIssue('iss-1');
      expect(detail?.tasks.some((item) => item.taskId === runTask.taskId)).toBe(true);
      await service.cancelIssueTask('iss-1', runTask.taskId);
      expect(detail?.tasks.find((item) => item.taskId === runTask.taskId)?.status).toBe(
        'cancelled',
      );

      // Remove worktree
      await service.removeIssueWorktree('iss-1');
      expect(detail?.worktree?.exists).toBe(false);

      // Releasing one hold keeps detail live; push still applies
      holdA.dispose();
      data.emitIssueDetail('iss-1', {
        type: 'issue.updated',
        issue: { ...issue, title: 'Updated live title', revision: 2 },
      });
      expect(detail?.issue?.title).toBe('Updated live title');
      holdB.dispose();

      // Open & release 21 more issues -> oldest inactive ('iss-1') gets evicted by MAX_INACTIVE_DETAILS=20
      for (let i = 2; i <= 22; i++) {
        const id = `iss-${i}`;
        data.issues.set(id, makeIssue({ issueId: id, number: i, listSeq: i }));
        const hold = service.openIssue(id);
        await flushMicrotasks();
        hold.dispose();
      }
      expect(service.issueDetail('iss-1')).toBeUndefined();
      expect(service.issueDetail('iss-22')).toBeDefined();
    });
  });

  describe('Task run streaming & older turn pagination', () => {
    it('loads initial turns, catches up events, streams live deltas, and loads older turns', async () => {
      const { service, data } = setup();
      const task = makeTask({ taskId: 'task-1', issueId: 'iss-1', status: 'running' });
      data.tasks.set('iss-1', [task]);
      data.taskTurns.set('task-1', [
        {
          turn: {
            turnId: 'turn-2',
            index: 2,
            status: 'running',
            startedAt: '2026-11-26T10:01:00Z',
          },
          messages: [],
          events: [],
          interactions: [],
        },
      ]);
      data.taskOlderTurns.set('task-1', [
        {
          turn: {
            turnId: 'turn-1',
            index: 1,
            status: 'completed',
            startedAt: '2026-11-26T10:00:00Z',
          },
          messages: [],
          events: [],
          interactions: [],
        },
      ]);
      data.taskEvents.set('task-1', [
        {
          seq: 1,
          turnId: 'turn-2',
          turnSeq: 1,
          itemId: 'item-1',
          final: false,
          createdAt: '2026-11-26T10:01:00Z',
          firstSeq: 1,
          firstAt: '2026-11-26T10:01:00Z',
          type: 'item.started',
          payload: {
            itemId: 'item-1',
            kind: 'assistant_text',
            status: 'in_progress',
            text: 'Working',
          },
        },
      ]);

      const hold = service.openTaskRun('task-1', task);
      await flushMicrotasks();

      const run = service.taskRun('task-1');
      expect(run?.sync.status).toBe('live');
      expect(run?.hasOlderTurns).toBe(true);
      expect(run?.items.get('item-1')?.text).toBe('Working');

      // Live delta push
      data.emitTaskEvents('task-1', {
        type: 'issue_task.events',
        fromSeq: 2,
        toSeq: 2,
        taskId: 'task-1',
        events: [
          {
            seq: 2,
            turnId: 'turn-2',
            turnSeq: 2,
            itemId: 'item-1',
            final: false,
            createdAt: '2026-11-26T10:01:01Z',
            firstSeq: 1,
            firstAt: '2026-11-26T10:01:00Z',
            type: 'item.delta',
            payload: { field: 'text', text: ' on fix...' },
          },
        ],
      });
      expect(run?.items.get('item-1')?.text).toBe('Working on fix...');

      // Load older turns
      await service.loadOlderTaskTurns('task-1');
      expect(run?.turnIds).toEqual(['turn-1', 'turn-2']);
      expect(run?.hasOlderTurns).toBe(false);

      // Read file edit diff
      const diff = await service.readTaskChange('task-1', 2, 0);
      expect(diff.path).toBe('daemon/main.go');

      hold.dispose();
    });

    it('notifies MobX observers when openIssue and openTaskRun create retained entries', async () => {
      const { service, data } = setup();
      data.issues.set(
        'iss-reactive',
        makeIssue({ issueId: 'iss-reactive', number: 77, listSeq: 2 }),
      );
      const task = makeTask({
        taskId: 'task-reactive',
        issueId: 'iss-reactive',
        status: 'running',
      });
      data.tasks.set('iss-reactive', [task]);

      const observedDetails: Array<string | undefined> = [];
      const observedRuns: Array<string | undefined> = [];
      const stopDetail = autorun(() => {
        observedDetails.push(service.issueDetail('iss-reactive')?.issueId);
      });
      const stopRun = autorun(() => {
        observedRuns.push(service.taskRun('task-reactive')?.taskId);
      });

      expect(observedDetails).toEqual([undefined]);
      expect(observedRuns).toEqual([undefined]);

      const issueHold = service.openIssue('iss-reactive');
      const runHold = service.openTaskRun('task-reactive', task);

      expect(observedDetails).toEqual([undefined, 'iss-reactive']);
      expect(observedRuns).toEqual([undefined, 'task-reactive']);

      stopDetail();
      stopRun();
      issueHold.dispose();
      runHold.dispose();
    });
  });

  describe('View presets, pinned issues, child progress, unread, peek, and preferences', () => {
    it('tracks presets, child progress, pin/unpin, unread state, peek navigation, and persists preferences', async () => {
      const { service, data, presentation } = setup();
      data.issues.set(
        'iss-1',
        makeIssue({
          issueId: 'iss-1',
          number: 1,
          title: 'Parent issue',
          status: 'in_progress',
          assigneeKind: 'agent',
          assigneeId: 'agent-1',
          activeTaskId: 'task-1',
          lastActivityAt: '2026-11-26T10:05:00Z',
          listSeq: 2,
        }),
      );
      data.issues.set(
        'iss-2',
        makeIssue({
          issueId: 'iss-2',
          number: 2,
          title: 'User issue',
          status: 'todo',
          assigneeKind: 'user',
          creatorKind: 'user',
          lastActivityAt: '2026-11-26T10:02:00Z',
          listSeq: 3,
        }),
      );
      data.issues.set(
        'iss-sub-done',
        makeIssue({
          issueId: 'iss-sub-done',
          number: 3,
          parentIssueId: 'iss-1',
          title: 'Done sub-issue',
          status: 'done',
          listSeq: 4,
        }),
      );
      data.issues.set(
        'iss-sub-open',
        makeIssue({
          issueId: 'iss-sub-open',
          number: 4,
          parentIssueId: 'iss-1',
          title: 'Open sub-issue',
          status: 'todo',
          listSeq: 5,
        }),
      );
      data.issueSeq = 5;

      service.start();
      await flushMicrotasks();

      // Child progress rollup
      expect(service.board.childProgressByIssueId.get('iss-1')).toEqual({
        completed: 1,
        total: 2,
      });

      // Active agent & unread counts
      expect(service.board.activeAgentCount).toBe(1);
      expect(service.isIssueUnread('iss-1')).toBe(true);
      expect(service.isIssueUnread('iss-2')).toBe(false);

      // View presets
      service.setBoardViewPreset('my_agents');
      expect(service.board.filteredIssues.map((i) => i.issueId)).toEqual(['iss-1']);
      service.setBoardViewPreset('my_issues');
      expect(service.board.filteredIssues.map((i) => i.issueId)).toEqual(['iss-2']);
      service.setBoardViewPreset('unread');
      expect(service.board.filteredIssues.map((i) => i.issueId)).toEqual(['iss-1']);
      service.setBoardViewPreset('all');

      // Only active agents toggle
      service.setBoardOnlyActiveAgents(true);
      expect(service.board.filteredIssues.map((i) => i.issueId)).toEqual(['iss-1']);
      service.setBoardOnlyActiveAgents(false);

      // Pin / Unpin persists via daemon updateIssue
      await service.setIssuePinned('iss-2', true);
      expect(service.board.pinnedIssues.map((i) => i.issueId)).toEqual(['iss-2']);
      await service.setIssuePinned('iss-2', false);
      expect(service.board.pinnedIssues).toHaveLength(0);

      // Peek opens read state but never crosses into another status column.
      const [firstId, secondId] = service.board.filteredOrderedIssues.map((i) => i.issueId);
      expect(firstId).toBeDefined();
      expect(secondId).toBeDefined();
      if (firstId) {
        service.openPeek(firstId);
      }
      expect(service.board.peekIssueId).toBe(firstId);
      service.navigatePeek('next');
      expect(service.board.peekIssueId).toBe(firstId);
      expect(service.isIssueUnread('iss-1')).toBe(true);
      service.openPeek('iss-1');
      expect(service.isIssueUnread('iss-1')).toBe(false);
      service.closePeek();
      expect(service.board.peekIssueId).toBeUndefined();

      // Preferences persistence
      service.setBoardOpenMode('full');
      service.toggleWorkPanel();
      service.toggleColumnCollapsed('done');
      expect(presentation.prefs.openMode).toBe('full');
      expect(presentation.prefs.workPanelOpen).toBe(false);
      expect(presentation.prefs.collapsedStatuses).toEqual(['done']);
    });

    it('navigates only sorted, visible peers and stops at both column boundaries', async () => {
      const { service, data } = setup();
      for (const [issueId, status, position, title] of [
        ['todo-first', 'todo', 1000, 'First visible'],
        ['other-column', 'in_progress', 1500, 'Other visible'],
        ['todo-hidden', 'todo', 2000, 'Hidden'],
        ['todo-last', 'todo', 3000, 'Last visible'],
      ] as const) {
        data.issues.set(issueId, makeIssue({ issueId, status, position, title }));
      }
      service.start();
      await flushMicrotasks();
      service.setBoardQuery('visible');
      service.openPeek('todo-first');
      expect(service.board.peekIssues.map(({ issueId }) => issueId)).toEqual([
        'todo-first',
        'todo-last',
      ]);
      service.navigatePeek('previous');
      expect(service.board.peekIssueId).toBe('todo-first');
      service.navigatePeek('next');
      expect(service.board.peekIssueId).toBe('todo-last');
      service.navigatePeek('next');
      expect(service.board.peekIssueId).toBe('todo-last');
      service.navigatePeek('previous');
      expect(service.board.peekIssueId).toBe('todo-first');
      service.navigatePeek('right');
      expect(service.board.peekIssueId).toBe('other-column');
      service.navigatePeek('right');
      expect(service.board.peekIssueId).toBe('other-column');
      service.navigatePeek('left');
      expect(service.board.peekIssueId).toBe('todo-first');
      service.toggleColumnCollapsed('in_progress');
      service.navigatePeek('right');
      expect(service.board.peekIssueId).toBe('todo-first');
      service.closePeek();
      expect(service.board.peekIssues).toEqual([]);
    });

    it('keeps open issues read on live pushes and closes peek when archived or deleted', async () => {
      const { service, data } = setup();
      data.issues.set(
        'iss-1',
        makeIssue({
          issueId: 'iss-1',
          number: 1,
          title: 'Active agent task',
          status: 'in_progress',
          assigneeKind: 'agent',
          assigneeId: 'agent-1',
          lastActivityAt: '2026-11-26T10:05:00Z',
          listSeq: 2,
        }),
      );
      data.issues.set(
        'iss-2',
        makeIssue({
          issueId: 'iss-2',
          number: 2,
          title: 'Detail open task',
          status: 'in_progress',
          assigneeKind: 'agent',
          assigneeId: 'agent-1',
          lastActivityAt: '2026-11-26T10:05:00Z',
          listSeq: 3,
        }),
      );
      data.issueSeq = 3;

      service.start();
      await flushMicrotasks();

      // Open peek on iss-1 -> future live pushes while peeked must keep it read
      service.openPeek('iss-1');
      expect(service.isIssueUnread('iss-1')).toBe(false);
      data.emitIssues({
        type: 'issue.summaries',
        listSeq: 4,
        issues: [
          makeIssue({
            issueId: 'iss-1',
            number: 1,
            title: 'Active agent task',
            status: 'in_review',
            assigneeKind: 'agent',
            assigneeId: 'agent-1',
            lastActivityAt: '2099-01-01T00:00:00Z',
            listSeq: 4,
          }),
        ],
      });
      expect(service.isIssueUnread('iss-1')).toBe(false);

      // Archiving or deleting the peeked issue closes the peek drawer
      await service.archiveIssue('iss-1');
      expect(service.board.peekIssueId).toBeUndefined();

      service.openPeek('iss-2');
      expect(service.board.peekIssueId).toBe('iss-2');
      await service.deleteIssue('iss-2');
      expect(service.board.peekIssueId).toBeUndefined();

      // Open detail hold on a new issue -> detail push keeps it read while held
      const iss3 = await service.createIssue({
        title: 'Held detail issue',
        assigneeKind: 'agent',
        assigneeId: 'agent-1',
      });
      const hold = service.openIssue(iss3.issueId);
      service.markIssueRead(iss3.issueId);
      await flushMicrotasks();
      expect(service.isIssueUnread(iss3.issueId)).toBe(false);

      data.emitIssueDetail(iss3.issueId, {
        type: 'issue.updated',
        issue: {
          ...iss3,
          status: 'in_review',
          lastActivityAt: '2099-01-02T00:00:00Z',
          listSeq: iss3.listSeq + 1,
        },
      });
      expect(service.isIssueUnread(iss3.issueId)).toBe(false);

      // Sub-issue mutations and board pushes sync immediately into the open parent detail
      const sub = await service.createSubIssue(iss3.issueId, { title: 'Child step' });
      expect(service.issueDetail(iss3.issueId)?.subIssues.map((s) => s.status)).toEqual(['todo']);
      await service.updateIssue(sub.issueId, { status: 'done' });
      expect(service.issueDetail(iss3.issueId)?.subIssues.map((s) => s.status)).toEqual(['done']);
      await service.deleteIssue(sub.issueId);
      expect(service.issueDetail(iss3.issueId)?.subIssues).toEqual([]);
      hold.dispose();
    });

    it('reveals newly created top-level issues when hidden by unread preset, project scope, or filters, without changing view for sub-issues', async () => {
      const { service, data } = setup();
      data.projects.set('proj-1', makeProject({ projectId: 'proj-1', title: 'Alpha', listSeq: 1 }));
      data.projects.set('proj-2', makeProject({ projectId: 'proj-2', title: 'Beta', listSeq: 2 }));
      data.projectSeq = 2;

      service.start();
      await flushMicrotasks();

      // Creating a manual task while viewing "unread" switches to "all" so the new task is visible
      service.setBoardViewPreset('unread');
      const createdFromUnread = await service.createIssue({ title: 'Manual task from unread' });
      expect(service.board.viewPreset).toBe('all');
      expect(
        service.board.filteredIssues.some((item) => item.issueId === createdFromUnread.issueId),
      ).toBe(true);

      // Creating a task in another project while scoped to proj-1 switches scope to match
      service.setBoardProjectScope('proj-1');
      const createdInProj2 = await service.createIssue({
        title: 'Task in Beta',
        projectId: 'proj-2',
      });
      expect(service.board.projectId).toBe('proj-2');
      expect(
        service.board.filteredIssues.some((item) => item.issueId === createdInProj2.issueId),
      ).toBe(true);

      // Creating a task while a non-matching query filter is active clears conflicting filters
      service.setBoardProjectScope('all');
      service.setBoardQuery('non-matching-query');
      const createdUnderFilter = await service.createIssue({ title: 'Fresh backlog item' });
      expect(service.board.query).toBe('');
      expect(
        service.board.filteredIssues.some((item) => item.issueId === createdUnderFilter.issueId),
      ).toBe(true);

      // Creating a sub-issue must NOT alter the board's view preset
      service.setBoardViewPreset('unread');
      await service.createSubIssue(createdUnderFilter.issueId, { title: 'Subtask' });
      expect(service.board.viewPreset).toBe('unread');
    });
  });
});

it('refreshes a queued task when it binds a reused session, preserving the previous task range', async () => {
  const context = createTestTaskBoard();
  const { service, data } = context;
  const queued = makeTask({ taskId: 'next', sessionId: '', startSeq: 0, status: 'queued' });
  const previous = makeTask({ taskId: 'previous', status: 'completed' });
  data.issues.set('iss-1', makeIssue());
  data.tasks.set('iss-1', [queued, previous]);
  const detail = service.openIssue('iss-1');
  const first = service.openTaskRun('previous', previous);
  const next = service.openTaskRun('next', queued);
  const read = vi.spyOn(data, 'listTaskTurns');
  try {
    await flushMicrotasks();
    expect(service.taskRun('next')?.seq).toBe(0);
    const task = {
      ...queued,
      sessionId: previous.sessionId,
      startSeq: 31,
      status: 'running' as const,
    };
    const event = {
      seq: 31,
      turnId: 'reused-turn',
      turnSeq: 1,
      itemId: '',
      final: false,
      createdAt: '2026-11-26T10:00:00Z',
      firstSeq: 31,
      firstAt: '2026-11-26T10:00:00Z',
      type: 'turn.started' as const,
      payload: {
        turnId: 'reused-turn',
        index: 2,
        status: 'running' as const,
        startedAt: '2026-11-26T10:00:00Z',
      },
    };
    const history = [
      {
        turn: { ...event.payload, turnId: 'old-turn', index: 1, status: 'completed' as const },
        messages: [],
        events: [],
        interactions: [],
      },
      { turn: event.payload, messages: [], events: [], interactions: [] },
    ];
    data.taskTurns.set('next', history);
    data.taskEvents.set('next', [event]);
    // Push may arrive before task metadata. Its catch-up is already running when binding arrives.
    data.emitTaskEvents('next', {
      type: 'issue_task.events',
      taskId: 'next',
      fromSeq: 31,
      toSeq: 31,
      events: [event],
    });
    data.emitIssueDetail('iss-1', { type: 'issue_task.updated', task });
    await flushMicrotasks();
    expect(service.taskRun('next')?.sync.status).toBe('live');
    expect(service.taskRun('next')?.seq).toBe(31);
    expect(service.taskRun('next')?.turnIds).toEqual(['old-turn', 'reused-turn']);
    expect(read).toHaveBeenCalledWith('next', 0, 10, expect.any(AbortSignal));
    // The old task still consumes events from the same session without an artificial upper bound.
    data.taskTurns.set('previous', history);
    data.taskEvents.set('previous', [event]);
    await context.stream.triggerResync();
    await flushMicrotasks();
    const completed = {
      ...event,
      seq: 32,
      type: 'turn.completed' as const,
      payload: { ...event.payload, status: 'completed' as const },
    };
    for (const taskId of ['previous', 'next']) {
      data.emitTaskEvents(taskId, {
        type: 'issue_task.events',
        taskId,
        fromSeq: 32,
        toSeq: 32,
        events: [completed],
      });
      expect(service.taskRun(taskId)?.seq).toBe(32);
      expect(service.taskRun(taskId)?.latestTurn?.turn.status).toBe('completed');
    }
  } finally {
    next.dispose();
    first.dispose();
    detail.dispose();
    context.dispose();
  }
});
