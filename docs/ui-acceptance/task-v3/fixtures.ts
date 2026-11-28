import {
  createTestTaskBoard,
  makeComment,
  makeIssue,
  makeProject,
  makeTask,
} from '../../../packages/features/task-board/src/test-support/task-board-fixture.test';
import { writeCreateIssueDraft } from '../../../packages/features/task-board/src/views/shared/create-issue-draft';
import columns from './board-data.json';

export const fixture = createTestTaskBoard();
const { data, agents } = fixture;
export const now = '2026-11-28T10:00:00Z';
Date.now = () => new Date(now).getTime();
for (const [agentId, name, provider] of [
  ['claude', 'Claude Code', 'claude'],
  ['codex', 'Codex', 'codex'],
] as const) {
  agents.push({
    agentId,
    name,
    provider,
    description: '',
    instructions: '',
    permissionMode: 'default',
    customEnv: {},
    customArgs: [],
    conversationStarters: [],
    disabledRuntimeSkills: [],
    skills: [],
    createdAt: now,
    updatedAt: now,
  });
}
for (const [projectId, title, icon] of [
  ['core', 'Core Engine', 'BA'],
  ['desktop', 'Desktop App', 'DS'],
  ['docs', 'Docs & Specs', 'DC'],
]) {
  data.projects.set(projectId, makeProject({ projectId, title, icon }));
}
data.statuses = data.statuses.filter((s) => columns.some((c) => c.key === s.key));
for (const col of columns) {
  for (const [index, card] of col.cards.entries()) {
    const issueId = card.key;
    const labels = card.labels.map((label) => ({
      labelId: label.name,
      name: label.name,
      color: label.color,
      description: '',
      createdAt: now,
      updatedAt: now,
    }));
    for (const label of labels) {
      data.labels.set(label.labelId, label);
    }
    data.issues.set(
      issueId,
      makeIssue({
        issueId,
        number: Number(issueId.slice(4)),
        title: [card.title, card.title2].filter(Boolean).join(' '),
        status: col.key,
        priority: card.priority,
        projectId: card.projectKey,
        position: index * 1000,
        labels,
        assigneeKind:
          card.assigneeKind === 'none'
            ? undefined
            : card.assigneeKind === 'user'
              ? 'user'
              : 'agent',
        assigneeId:
          card.assigneeKind === 'none'
            ? undefined
            : card.assigneeKind === 'user'
              ? 'Chovy'
              : card.assigneeKind,
        activeTaskId: card.agentState ? `run-${issueId}` : undefined,
        pinnedAt: issueId === 'BAT-142' ? now : undefined,
        lastActivityAt: card.agentState
          ? new Date(Date.parse(now) - (issueId === 'BAT-142' ? 84000 : 42000)).toISOString()
          : now,
        dueAt: card.due ? new Date(`${card.due}, 2026 12:00:00 GMT`).toISOString() : undefined,
      }),
    );
  }
}
// The collapsed Done column has five issues in the source, only one of which is illustrated.
// These offscreen records exercise actual counts; no view or model count is overridden.
for (const [index, projectId] of ['desktop', 'docs', undefined, undefined].entries()) {
  const issueId = `completed-${index}`;
  data.issues.set(
    issueId,
    makeIssue({
      issueId,
      number: 130 + index,
      title: `Completed fixture ${index + 1}`,
      projectId,
      status: 'done',
      creatorKind: 'agent',
      position: (index + 1) * 1000,
    }),
  );
}
for (const column of columns) {
  for (const card of column.cards) {
    if (card.key === 'BAT-142' || !('subProgress' in card) || !card.subProgress) {
      continue;
    }
    const [completed = 0, total = 0] = card.subProgress.split('/').map(Number);
    for (let index = 0; index < total; index++) {
      const issueId = `${card.key}-sub-${index}`;
      data.issues.set(
        issueId,
        makeIssue({
          issueId,
          parentIssueId: card.key,
          projectId: card.projectKey,
          number: 160 + index,
          title: `Sub-issue ${index + 1}`,
          status: index < completed ? 'done' : 'todo',
          position: index * 1000,
        }),
      );
    }
  }
}
const main = data.issues.get('BAT-142');
if (!main) {
  throw new Error('Missing BAT-142 fixture');
}
data.issues.set(main.issueId, {
  ...main,
  description:
    'Embed daemon/internal/modules/project inside modules/issue as a sub-domain while  \npreserving 208xxx status codes, project.proto RPCs, and the projects WebSocket topic.',
  worktreePath: '~/.batonai/worktrees/iss-142',
  branchName: 'baton/issue-142',
});
[
  'Merge project & project_resource tables into issue sqlc queries',
  'Update Wire providers & remove standalone modules/project',
  'Verify make check & task_board_test integration suite',
].forEach((title, index) => {
  const issueId = `sub-${index}`;
  data.issues.set(
    issueId,
    makeIssue({
      issueId,
      parentIssueId: main.issueId,
      title,
      number: 150 + index,
      status: ['done', 'in_progress', 'todo'][index],
      priority: ['medium', 'high', 'low'][index] as 'medium',
      projectId: 'core',
      position: index * 1000,
      assigneeKind: index === 1 ? 'agent' : undefined,
      assigneeId: index === 1 ? 'claude' : undefined,
    }),
  );
});
data.comments.set(main.issueId, [
  makeComment({
    commentId: 'comment-1',
    issueId: main.issueId,
    authorId: 'Chovy',
    content:
      '@Claude Code Keep the 208xxx error codes unchanged so desktop callers stay backwards compatible.',
    createdAt: '2026-11-28T09:58:00Z',
  }),
]);
data.tasks.set(main.issueId, [
  makeTask({
    taskId: 'run-BAT-142',
    issueId: main.issueId,
    agentId: 'claude',
    triggerKind: 'comment',
    startedAt: '2026-11-28T09:58:36Z',
    worktreePath: '~/.batonai/worktrees/iss-142',
    branchName: 'baton/issue-142',
  }),
]);
data.worktrees.set(main.issueId, {
  exists: true,
  worktreePath: '~/.batonai/worktrees/iss-142',
  branchName: 'baton/issue-142',
  dirtyFiles: 3,
});
data.activities.set(
  main.issueId,
  [
    'Created issue',
    'Assigned Claude Code',
    'Changed status to In Progress',
    'Updated priority to Urgent',
  ].map((details, index) => ({
    activityId: `activity-${index}`,
    issueId: main.issueId,
    actorKind: 'user',
    actorId: 'Chovy',
    action: 'issue.updated',
    details,
    createdAt: '2026-11-28T09:55:00Z',
  })),
);
const turnId = 'turn-3';
const items = [
  {
    itemId: 'thinking',
    kind: 'reasoning',
    status: 'completed',
    text: 'Checking SQLite migration & race tests…',
    durationMs: 8000,
  },
  {
    itemId: 'read',
    kind: 'tool_call',
    status: 'completed',
    tool: 'Read',
    input: { path: 'daemon/internal/modules/issue/module.go' },
    output: 'package issue',
  },
  {
    itemId: 'edit',
    kind: 'file_change',
    status: 'completed',
    changes: [
      {
        path: 'daemon/internal/modules/issue/module.go',
        kind: 'update',
        diff:
          '@@ -1,14 +1,64 @@\n' +
          Array.from({ length: 14 }, (_, i) => `-old ${i}`).join('\n') +
          '\n' +
          Array.from({ length: 64 }, (_, i) => `+new ${i}`).join('\n'),
      },
    ],
  },
  {
    itemId: 'command',
    kind: 'command',
    status: 'in_progress',
    command: 'make check && go test -race ./daemon/internal/modules/issue/...',
    elapsedMs: 84000,
    output:
      'ok   .../daemon/internal/modules/issue  0.42s\n> verifying task_board_test & stream catch-up…',
  },
  {
    itemId: 'reply',
    kind: 'assistant_text',
    status: 'in_progress',
    text: 'Project CRUD & local probing now live under modules/issue/internal/biz/project.',
  },
];
const events = items.map((item, index) => ({
  seq: index + 1,
  turnId,
  turnSeq: index + 1,
  itemId: item.itemId,
  final: item.status === 'completed',
  createdAt: now,
  firstSeq: index + 1,
  firstAt: now,
  type: 'item.started',
  payload: item,
}));
data.taskTurns.set('run-BAT-142', [
  {
    turn: { turnId, index: 3, status: 'running', startedAt: '2026-11-28T09:58:36Z' },
    messages: [],
    events: events as never[],
    interactions: [],
  },
]);
const projectCore = data.projects.get('core');
if (!projectCore) {
  throw new Error('Missing Core Engine fixture');
}
data.projects.set('core', {
  ...projectCore,
  description: 'Daemon backend, SQLite store & isolated\nGit worktree execution.',
  leadKind: 'user',
  leadId: 'Chovy',
  priority: 'high',
  startAt: '2026-11-20T00:00:00Z',
  dueAt: '2026-12-15T00:00:00Z',
  resources: [
    {
      resourceId: 'repo',
      projectId: 'core',
      kind: 'local_directory',
      path: '~/Desktop/new-multica',
      label: 'main-repo',
      executionMode: 'worktree',
      position: 0,
      createdAt: now,
      updatedAt: now,
    },
    {
      resourceId: 'notes',
      projectId: 'core',
      kind: 'local_directory',
      path: '~/Documents/baton-specs',
      label: 'docs-notes',
      executionMode: 'in_place',
      position: 1000,
      createdAt: now,
      updatedAt: now,
    },
  ],
});
data.probeDirectory = async (path: string) => {
  const isGitRepo = path === '~/Desktop/new-multica';
  return {
    path,
    isGitRepo,
    gitRoot: isGitRepo ? path : '',
    hasHead: isGitRepo,
    supportsWorktree: isGitRepo,
    recommendedExecutionMode: isGitRepo ? 'worktree' : 'in_place',
  };
};
data.stats = [
  {
    projectId: 'core',
    total: 18,
    done: 12,
    activeTasks: 2,
    unstarted: 2,
    started: 4,
    closed: 0,
  },
];
export async function prepare(scene: string) {
  if (scene.startsWith('create')) {
    writeCreateIssueDraft({
      title: 'Add isolated worktree cleanup on issue archive',
      description:
        'Clean up local git worktrees under ~/.batonai/worktrees when an issue moves\nto Done or Cancelled, preserving dirty branches with a confirmation prompt.',
      agentPrompt:
        'Ask Claude Code to clean up worktrees under ~/.batonai/worktrees\nwhen an issue is archived, and confirm before removing dirty branches.',
      status: 'todo',
      priority: 'urgent',
      assigneeKind: 'agent',
      assigneeId: 'claude',
      projectId: 'core',
      labelIds: ['Go', 'Daemon'],
    });
  }
  fixture.service.start();
  await fixture.service.refresh();
  await fixture.service.refreshAgents();
  fixture.service.toggleColumnCollapsed('done');
  if (scene === 'board') {
    fixture.service.toggleIssueSelection('BAT-142');
    fixture.service.toggleIssueSelection('BAT-140');
  }
  if (scene === 'peek') {
    data.issues.set(main.issueId, {
      ...(data.issues.get(main.issueId) as typeof main),
      description:
        'Merge daemon/internal/modules/project into modules/issue while  \nkeeping 208xxx status codes, project.proto RPCs, and WS topic.',
    });
    const comment = data.comments.get(main.issueId)?.[0];
    if (comment) {
      data.comments.set(main.issueId, [
        {
          ...comment,
          content:
            '@Claude Code Keep the 208xxx error codes unchanged so  \ndesktop callers stay compatible after the module merge.',
        },
      ]);
    }
    for (const item of items) {
      if (item.itemId === 'command') {
        item.command = 'go test -race ./modules/issue';
      }
      if (item.itemId === 'reply') {
        item.text = 'Merged project tables and Connect service into modules/issue.';
      }
    }
    await fixture.service.refresh();
    fixture.service.openPeek('BAT-142');
  }
  if (scene === 'project') {
    fixture.service.setBoardProjectScope('core');
  }
}
