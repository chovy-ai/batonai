import {
  addApproval,
  addItem,
  conversation,
  interactions,
  items,
  messages,
  resources,
  sideLayout,
  summary,
  workspace,
} from './fixtures';

addItem('thinking-live', {
  kind: 'reasoning',
  status: 'in_progress',
  elapsedMs: 2800,
  text: '**Checking virtualizer dynamic height measurement**\n\nWhen a user expands a single tool row inside a completed turn, TanStack Virtual\nre-measures the turn container via ResizeObserver without resetting scrollTop…',
});
addItem('command-live', {
  kind: 'command',
  status: 'in_progress',
  command: 'pnpm --filter @batonai/desktop typecheck',
  cwd: 'apps/desktop',
  elapsedMs: 3200,
  output: '> @batonai/desktop@0.1.0 typecheck\n> tsc --noEmit --pretty false',
});
addItem('command-expanded', {
  kind: 'command',
  command: 'pnpm --filter @batonai/ui test conversation-tool',
  durationMs: 412,
  exitCode: 0,
  output:
    '✓ src/components/conversation-transcript/tool-details.test.tsx (6)\n✓ src/components/conversation-transcript/file-change.test.tsx (5)\nTest Files  2 passed (2)  ·  Duration  412ms',
});
addItem('command-failed', {
  kind: 'command',
  status: 'failed',
  command: 'go test ./internal/modules/agentconversation',
  cwd: 'daemon',
  exitCode: 1,
  durationMs: 1400,
  output:
    '--- FAIL: TestTurnProjection_Order (0.02s)\n    projection_test.go:84: expected 3 turn rows, got 2\nFAIL  github.com/chovy-ai/batonai/daemon/internal/...  1.412s',
});
addItem('command-declined', {
  kind: 'command',
  status: 'declined',
  command: 'rm -rf ./tmp-cache && git reset --hard',
});
addItem('command-cancelled', {
  kind: 'command',
  status: 'cancelled',
  command: 'pnpm --filter @batonai/ui test:browser',
});
addItem('mcp', {
  tool: 'pull_request_read',
  text: '#82 · pixel-align main GUI',
  server: 'github',
  input: { owner: 'chovy-ai', repo: 'batonai', pullNumber: 82 },
  result: {
    state: 'MERGED',
    title: 'feat(ui): pixel-align main conversation GUI',
    changedFiles: 19,
    additions: 612,
    deletions: 194,
    checks: 'all_passed',
  },
  durationMs: 310,
});
addItem('background-item', {
  kind: 'background_task',
  status: 'in_progress',
  command: 'pnpm --filter @batonai/ui storybook --ci',
  elapsedMs: 14000,
});
export const patch =
  '@@ -100,6 +100,8 @@ export const ConversationToolEntry\n const files = data.changes.map((edit) => {\n-  const stats = lookupCachedStats(loadedChanges, edit.path);\n-  return { path: edit.path, stats };\n+  const stats = countDiffLines(edit.diff)\n+    ?? lookupCachedStats(loadedChanges, edit.path);\n+  return { path: edit.path, kind: edit.kind, stats };\n });' +
  '\n@@ -200,8 +202,10 @@\n' +
  Array.from({ length: 18 }, (_, index) => ` context ${index + 1}`).join('\n');
addApproval('detached', { reason: 'Allow command execution?' }, { detached: true });
addApproval(
  'resolved',
  { command: 'git push -u origin codex/conversation-render-design' },
  {
    status: 'approved',
    resolvedAt: '2026-11-27T05:29:00Z',
    answer: { status: 'approved', scope: 'once' },
  },
);
addApproval('stack-1', { reason: 'Run make gen-codes', command: 'make gen-codes' });
addApproval('stack-2', {
  reason: 'Run go test ./internal/modules/...',
  paths: ['shared/errs/1', 'shared/errs/2', 'shared/errs/3'],
});
interactions.set('question-resolved', {
  answering: false,
  interaction: {
    interactionId: 'question-resolved',
    kind: 'question',
    status: 'answered',
    resolvedAt: '2026-11-27T05:30:00Z',
    request: { questions: [{ id: 'q1', text: 'How should file edits display?', secret: false }] },
    answer: {
      status: 'answered',
      answers: { q1: ['Compact file row + click to expand inline hunk'] },
    },
  },
});
export function prepareAssembly() {
  summary.runningDelegations = 0;
  sideLayout.tabs = [
    { key: 'file:design.md', kind: 'file', root: '/repo/new-multica', path: 'design.md' },
  ];
  resources.entries = [
    {
      seq: 1,
      turnId: 't2',
      kind: 'change',
      change: {
        path: 'conversation-tool-entry.tsx',
        index: 0,
        kind: 'update',
        hasDiff: true,
        status: 'completed',
      },
    },
  ];
  resources.changes.set('1:0', {
    status: 'ready',
    value: { path: 'conversation-tool-entry.tsx', kind: 'update', diff: patch },
  });
  workspace.directories.set('.', {
    status: 'ready',
    value: {
      path: '.',
      truncated: false,
      entries: [
        { name: 'packages', path: 'packages', kind: 'directory' },
        { name: 'design.md', path: 'design.md', kind: 'file' },
      ],
    },
  });
  workspace.files.set('design.md', {
    status: 'ready',
    value: {
      kind: 'text',
      path: 'design.md',
      text: '# Conversation stream\n\nUse semantic tokens and shared components.',
    },
  });

  summary.title = 'Refactor assistant work timeline & diff rendering';
  messages.set('hero-user', {
    message: {
      messageId: 'hero-user',
      text: '> Keep intermediate reasoning and tool logs compact on completed turns\n\nAudit scroll anchoring in conversation-turn-panel.tsx and subagents.',
      files: [],
      paths: [{ path: 'conversation-turn-panel.tsx' }],
      createdAt: '2026-11-27T05:25:00Z',
      steered: false,
    },
  });
  messages.set('hero-followup', {
    message: {
      messageId: 'hero-followup',
      text: 'Now wire tool input previews and run the transcript unit tests.',
      files: [],
      paths: [],
      createdAt: '2026-11-27T05:25:00Z',
      steered: false,
    },
  });
  addItem('hero-reply', {
    kind: 'assistant_text',
    text: 'Updated work toggling to call `preservePosition` before collapsing rows so scroll stays locked.',
  });
  addItem('hero-delegation', {
    kind: 'delegation',
    text: 'Verify virtualizer height measurement',
    status: 'completed',
    provider: 'codex',
    durationMs: 19000,
    owner: { id: 'child' },
  });
  addItem('hero-thought', {
    kind: 'reasoning',
    text: '**Extract primary path, search query, and MCP server from Item.input…**',
    durationMs: 1400,
  });
  addItem('hero-read', {
    tool: 'Read',
    input: JSON.parse('{"file_path":"conversation-tool-entry.tsx, conversation-tool-details.tsx"}'),
    output: '2 files',
  });
  addItem('hero-edit', {
    kind: 'file_change',
    changes: [
      {
        path: 'packages/features/.../transcript/conversation-tool-entry.tsx',
        kind: 'update',
        diff:
          '@@ -1,9 +1,28 @@\n' +
          Array.from({ length: 9 }, () => '-before')
            .concat(Array.from({ length: 28 }, () => '+after'))
            .join('\n'),
      },
    ],
  });
  addItem('hero-command', {
    kind: 'command',
    status: 'in_progress',
    command: 'pnpm --filter @batonai/ui test conversation-tool',
    elapsedMs: 2400,
    output:
      'RUN  v3.0.5  packages/ui\n✓ conversation-file-change-entry.test.tsx (4 tests) 118ms\n› running conversation-tool-details.test.tsx…',
  });
  messages.set('hero-steered', {
    message: {
      ...messages.get('steered').message,
      text: 'Also verify light-mode diff contrast while running.',
    },
  });
  const completedWork = ['completed-edit'];
  addItem('completed-edit', {
    kind: 'file_change',
    changes: [
      {
        path: 'conversation-turn-panel.tsx',
        diff:
          '@@ -1,9 +1,28 @@\n' +
          Array.from({ length: 9 }, () => '-before')
            .concat(Array.from({ length: 28 }, () => '+after'))
            .join('\n'),
      },
      {
        path: 'conversation-tool-details.tsx',
        diff:
          '@@ -1,2 +1,14 @@\n' +
          Array.from({ length: 2 }, () => '-before')
            .concat(Array.from({ length: 14 }, () => '+after'))
            .join('\n'),
      },
    ],
  });
  for (let i = 0; i < 3; i++) {
    completedWork.push(
      addItem(`completed-command-${i}`, {
        kind: 'command',
        command: ['pnpm lint', 'pnpm typecheck', 'pnpm test'][i],
        exitCode: 0,
      }),
    );
  }
  for (let i = 0; i < 4; i++) {
    completedWork.push(
      addItem(`completed-read-${i}`, {
        tool: 'Read',
        input: Object.fromEntries([
          [
            'file_path',
            [
              'conversation-turn-panel.tsx',
              'conversation-tool-details.tsx',
              'conversation-viewport.tsx',
              'design.md',
            ][i],
          ],
        ]),
      }),
    );
  }
  conversation.turns.set('t1', {
    turn: {
      turnId: 't1',
      index: 3,
      status: 'completed',
      startedAt: '2026-11-27T05:24:12Z',
      completedAt: '2026-11-27T05:25:00Z',
    },
    rows: [
      { type: 'user_message', id: 'hero-user' },
      { type: 'tool_group', ids: completedWork },
      { type: 'delegation', id: 'hero-delegation' },
      { type: 'assistant_text', id: 'hero-reply', reasoningIds: [] },
    ],
    workCollapsed: true,
    finalItemId: 'hero-reply',
    messageIds: ['hero-user'],
    showProcessing: false,
  });
  conversation.turns.set('t2', {
    turn: { turnId: 't2', index: 4, status: 'running', startedAt: '2026-11-27T05:26:00Z' },
    rows: [
      { type: 'user_message', id: 'hero-followup' },
      { type: 'tool_group', ids: ['hero-thought', 'hero-read', 'hero-edit', 'hero-command'] },
      { type: 'user_message', id: 'hero-steered' },
    ],
    workCollapsed: false,
    messageIds: ['hero-followup'],
    showProcessing: false,
  });
  resources.entries = ['completed-edit', 'hero-edit'].flatMap((id, i) => {
    return items.get(id).data.changes.map((change, index) => {
      const seq = i + 1;
      resources.changes.set(`${seq}:${index}`, { status: 'ready', value: change });
      return {
        seq,
        kind: 'change',
        turnId: i ? 't2' : 't1',
        change: { ...change, index, hasDiff: true, status: 'completed' },
      };
    });
  });
  for (const index of [1, 2]) {
    const id = `earlier-${index}`;
    messages.set(id, {
      message: {
        messageId: id,
        text: index === 1 ? 'Review the conversation stream.' : 'Keep tool logs compact.',
        files: [],
        paths: [],
        createdAt: '2026-11-27T05:20:00Z',
      },
    });
    conversation.turns.set(id, {
      turn: { turnId: id, index, status: 'completed' },
      rows: [{ type: 'user_message', id }],
      messageIds: [id],
      workCollapsed: true,
      showProcessing: false,
    });
  }
}
