import { observable, runInAction } from 'mobx';
import { InstantiationService, ServiceRegistry } from '../../../packages/bedrock/src/di';
import { IAgentConversationService } from '../../../packages/features/agent-conversation/src/agent-conversation/agent-conversation.interface';
import { ISessionBaseService, sessionFixture } from '../session-fixture';

export const noop = () => undefined;
const createdAt = '2026-11-27T05:29:00Z';
export const items = new Map();
export const interactions = new Map();
export const messages = new Map();
export const summary = {
  conversationId: 'stream',
  title: 'Refactor assistant timeline',
  cwd: '/repo/new-multica',
  provider: 'claude',
  status: 'running',
  archived: false,
  pinned: false,
  listSeq: 1,
  readCompletionSeq: 0,
  queueCount: 2,
  pendingInteractionCount: 0,
  lastMessagePreview: '',
  createdAt,
  updatedAt: createdAt,
  runningDelegations: 2,
  fork: { sourceConversationId: 'parent', sourceTurnId: 't0' },
};
export const conversation = {
  items,
  interactions,
  messages,
  summary,
  seq: 1,
  pending: new Map(),
  submissions: new Map(),
  turnIds: [],
  orderedTurnIds: [],
  recentTurnIds: [],
  turns: new Map(),
  navigationEntries: new Map(),
  delegationSources: new Map(),
  pendingApprovalIds: [],
  sync: { status: 'live' },
  queue: { revision: 1, paused: false, submissionIds: [] },
  settings: {
    model: 'claude-sonnet-4-6',
    reasoningEffort: 'high',
    serviceTier: '',
    permissionMode: 'default',
  },
};
export function addItem(id: string, data: Record<string, unknown>) {
  const full = { itemId: id, kind: 'tool_call', status: 'completed', ...data };
  items.set(id, {
    data: full,
    ...full,
    text: full.text || '',
    output: full.output || '',
    errorMessage: full.error?.msg,
    firstAt: createdAt,
    createdAt,
  });
  return id;
}
export function addApproval(id: string, request: Record<string, unknown>, extra = {}) {
  interactions.set(id, {
    answering: false,
    interaction: {
      interactionId: id,
      turnId: 't1',
      kind: 'approval',
      status: 'pending',
      detached: false,
      createdAt,
      request: { tool: '', command: '', cwd: '', paths: [], reason: '', input: {}, ...request },
      ...extra,
    },
  });
  return id;
}
export function addQuestion(id: string, question: Record<string, unknown>) {
  interactions.set(id, {
    answering: false,
    interaction: {
      interactionId: id,
      turnId: 't1',
      kind: 'question',
      status: 'pending',
      detached: false,
      createdAt,
      request: {
        questions: [
          {
            id: 'q1',
            header: '',
            text: '',
            options: [],
            multiSelect: false,
            allowOther: false,
            secret: false,
            ...question,
          },
        ],
      },
    },
  });
  return id;
}
addItem('thought', {
  kind: 'reasoning',
  durationMs: 1900,
  text: '**Trace how ConversationToolEntry maps Item.input to subtitle**\n\nInspecting raw `Item.input` across Claude Code and Codex adapters:\n- Keep reasoning in 13px prose (never inside a `CodeBlock` header);\n- Strip leading \\*\\*bold\\*\\* headings to populate the collapsed 1-line preview;\n- Use muted foreground so Bash & FileEdit rows anchor visual scanning.',
});
addItem('command', {
  kind: 'command',
  command: 'pnpm lint && pnpm test:boundaries',
  durationMs: 640,
  exitCode: 0,
  output: 'All checks passed.',
});
addItem('read', {
  tool: 'Read',
  input: JSON.parse('{"file_path":"packages/ui/src/tokens.css","offset":1,"limit":120}'),
  output: 'Token definitions',
  durationMs: 280,
});
addItem('search', {
  tool: 'Grep',
  input: { pattern: 'ring-shadow-divider', path: 'packages/ui/src' },
  output: '14 matches',
  durationMs: 280,
});
addItem('glob', {
  tool: 'Glob',
  input: { pattern: 'packages/ui/src/components/**/*.stories.tsx' },
  output: '26 files',
  durationMs: 280,
});
addItem('fetch', {
  tool: 'WebFetch',
  input: { url: 'https://connectrpc.com/docs/go/error-handling' },
  output: 'Error handling',
  durationMs: 280,
});
addItem('error', {
  kind: 'error',
  status: 'failed',
  error: { code: 202015, msg: 'Tool runner crashed unexpectedly' },
  text: 'Provider process exited with signal SIGKILL while reading workspace index.',
});
addApproval('approval', {
  reason: 'Allow command execution?',
  command: 'git push -u origin codex/conversation-render-design',
  cwd: 'daemon',
});
addApproval('multi-approval', {
  reason: 'Write outside workspace root (2 paths)',
  command:
    'mkdir -p ~/.config/batonai && \\\n  cp ./scripts/default.toml ~/.config/batonai/config.toml',
  paths: ['~/.config/batonai/config.toml', 'scripts/default.toml'],
});
interactions.get('multi-approval').error = {
  message: 'Failed to submit approval: daemon stream reconnecting — retry.',
};
addQuestion('question', {
  text: 'How should file edits display in the assistant work stream?',
  options: [
    {
      label: 'Compact file row + click to expand inline hunk',
      description: 'Keeps 24px timeline rhythm; ↗ opens Changes panel',
    },
    {
      label: 'Always-expanded mini diff card in stream',
      description: 'Shows first 6 changed lines immediately without clicking',
    },
  ],
});
interactions.get('question').interaction.request.questions.push({
  id: 'q2',
  header: '',
  text: 'Which checks should run before opening the PR?',
  options: [
    { label: 'pnpm lint & typecheck', description: '' },
    { label: 'pnpm test:boundaries', description: '' },
  ],
  multiSelect: true,
  allowOther: false,
  secret: false,
});
addQuestion('multi-question', {
  text: 'Which checks should run before opening the PR?',
  multiSelect: true,
  options: [
    { label: 'pnpm lint & typecheck', description: '' },
    { label: 'pnpm test:boundaries', description: '' },
    { label: 'Storybook Chromium visual snapshots', description: '' },
  ],
});
addQuestion('secret-question', {
  text: 'Enter staging API token to run integration verification',
  secret: true,
});
messages.set('steered', {
  message: {
    messageId: 'steered',
    turnId: 't1',
    submissionId: 's1',
    role: 'user',
    text: 'Skip Storybook for now and run unit tests first.',
    files: [],
    paths: [],
    steered: true,
    createdAt,
  },
});
export const resources = {
  entries: [] as unknown[],
  changes: new Map(),
  incomplete: false,
  loading: false,
};
export const workspace = { directories: new Map(), files: new Map() };
export const sideLayout = observable({
  open: false,
  expanded: false,
  active: 'changes',
  tabs: [] as { key: string; kind: string }[],
});
export const service = {
  _serviceBrand: undefined,
  list: {
    summaries: new Map([
      ['stream', summary],
      [
        'child',
        {
          ...summary,
          conversationId: 'child',
          lastMessagePreview: 'Checked 120-turn dynamic resize without drift',
        },
      ],
      [
        'parent',
        {
          ...summary,
          conversationId: 'parent',
          title: 'Main conversation GUI alignment',
          fork: undefined,
        },
      ],
    ]),
    referenceConversations: [],
    projects: [{ id: 'project', title: 'new-multica', path: '/repo/new-multica' }],
  },
  conversation: (id: string) =>
    id === 'history' ? { ...conversation, summary: { ...summary, fork: undefined } } : conversation,
  resources: () => resources,
  sideLayout: () => sideLayout,
  sideLayoutError: () => undefined,
  loadResources: noop,
  image: (id: string) =>
    id === 'image-ready'
      ? {
          status: 'ready',
          url: `./image-fixture-${document.documentElement.dataset.theme ?? 'light'}.svg`,
        }
      : id === 'image-failed'
        ? { status: 'error', error: { message: 'Unable to load image preview' } }
        : { status: 'loading' },
  holdImage: () => ({ dispose: noop }),
  retryImage: noop,
  isMissing: () => false,
  answer: async (...args: unknown[]) => {
    window.dispatchEvent(
      new CustomEvent('validation-action', { detail: { name: 'answer', args } }),
    );
  },
  rename: async () => undefined,
  setSideOpen: (_id: string, open: boolean) =>
    runInAction(() => {
      sideLayout.open = open;
    }),
  activateSideTab: (_id: string, tab: { key: string; kind: string }) =>
    runInAction(() => {
      sideLayout.active = tab.key;
      sideLayout.tabs = [...sideLayout.tabs.filter((item) => item.key !== tab.key), tab];
    }),
  setSideExpanded: (_id: string, expanded: boolean) =>
    runInAction(() => {
      sideLayout.expanded = expanded;
    }),
  stopBackgroundTasks: noop,
  moveQueued: noop,
  pauseQueue: noop,
  resumeQueue: noop,
  draft: () => undefined,
  workspace: () => workspace,
  browseWorkspace: noop,
  previewWorkspaceFile: (_id: string, path: string) =>
    runInAction(() => {
      const key = `file:${path}`;
      sideLayout.tabs = [
        ...sideLayout.tabs.filter((tab) => tab.key !== key),
        { key, kind: 'file', root: summary.cwd, path },
      ];
      sideLayout.active = key;
      sideLayout.open = true;
    }),
  chooseSidePreview: async () => service.previewWorkspaceFile('stream', 'design.md'),
  closeSideTab: (_id: string, key: string) =>
    runInAction(() => {
      sideLayout.tabs = sideLayout.tabs.filter((tab) => tab.key !== key);
      sideLayout.active = 'changes';
    }),
  previewChange: noop,
  loadMoreResources: noop,
  usage: () => undefined,
  canSend: () => false,
  composer: () => ({
    text: '',
    attachmentList: [],
    pathEntries: [],
    settings: conversation.settings,
    savingPermission: false,
  }),
  providers: {
    providers: [],
    models: new Map([
      [
        'claude',
        [
          {
            id: 'claude-sonnet-4-6',
            name: 'Claude 4.6',
            isDefault: true,
            reasoningEfforts: [],
            serviceTiers: [],
          },
        ],
      ],
    ]),
    modelErrors: new Map(),
  },
  readTurnNavigation: async () => {
    const entries = [
      'Audit scroll anchoring in turn panel',
      'Wire tool input previews & unit tests',
      'Verify light/dark diff contrast tokens',
    ].map((preview, index) => ({ index: index + 12, turnId: `t${index + 12}`, preview }));
    for (const entry of entries) {
      conversation.navigationEntries.set(entry.index, entry);
    }
    return { page: { entries, hasEarlier: true, hasLater: false } };
  },
  dispose: noop,
};
export const container = new InstantiationService(
  new ServiceRegistry()
    .registerInstance(
      ISessionBaseService,
      sessionFixture(service as unknown as IAgentConversationService),
    )
    .registerInstance(IAgentConversationService, service as IAgentConversationService),
);
