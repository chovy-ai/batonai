import type { SideTab } from '@batonai/data-service';
import { observable, runInAction } from 'mobx';
import { InstantiationService, ServiceRegistry } from '../../../packages/bedrock/src/di';
import { IAgentConversationService } from '../../../packages/features/agent-conversation/src/agent-conversation/agent-conversation.interface';
import { ISessionBaseService, sessionFixture } from '../session-fixture';
import { assemblyComposer } from './assembly-composer';
import { assemblyConversation } from './assembly-conversation';
import { inspectorPatch } from './inspector-fixtures';
import { noop } from './stream-fixtures';

export function assemblyContainer(variant: string) {
  const conversation = assemblyConversation(variant);
  const layout = observable({
    open: variant === 'three-pane' || variant === 'queue-inspector',
    expanded: false,
    active: 'changes',
    tabs: [{ key: 'changes', kind: 'changes' }] as SideTab[],
  });
  const workspace = {
    directories: new Map([
      [
        '.',
        {
          status: 'ready',
          value: {
            path: '.',
            truncated: false,
            entries: [
              { name: 'packages', path: 'packages', kind: 'directory' },
              { name: 'tokens.css', path: 'tokens.css', kind: 'file' },
            ],
          },
        },
      ],
    ]),
    files: new Map(),
  };
  const resources = {
    entries: [
      {
        kind: 'change',
        seq: 1,
        change: {
          path: 'conversation-detail-header.tsx',
          kind: 'update',
          index: 0,
          hasDiff: true,
          status: 'completed',
        },
      },
      ...(variant === 'three-pane'
        ? [
            {
              kind: 'change',
              seq: 2,
              change: {
                path: 'conversation-side-panel.tsx',
                kind: 'update',
                index: 0,
                hasDiff: false,
                status: 'completed',
              },
            },
          ]
        : []),
    ],
    changes: new Map([['1:0', { status: 'ready', value: { diff: inspectorPatch } }]]),
  };
  const service = {
    conversation: () => conversation,
    isMissing: () => false,
    list: {
      ids: ['stream'],
      summaries: new Map([
        ['stream', conversation.summary],
        ['parent', { ...conversation.summary, title: 'Main conversation' }],
        ['ui-scale', { ...conversation.summary, title: 'Align UI scale' }],
        [
          'contrast-check',
          {
            ...conversation.summary,
            provider: 'codex',
            title: 'Verify dark-mode border & overlay contrast',
            lastMessagePreview:
              'Checked light/dark border & overlay pairs and aligned 44px header…',
          },
        ],
      ]),
      projects: [
        { path: '/a/new-multica', title: 'new-multica' },
        { path: '/a/batonai', title: 'batonai' },
      ],
      referenceConversations: [],
    },
    providers: {
      providersStatus: 'ready',
      providers: [{ provider: 'claude', available: true }],
      modelErrors: new Map(),
      models: new Map([
        [
          'claude',
          [
            {
              id: 'sonnet',
              name: 'Claude Sonnet 4.6',
              isDefault: true,
              reasoningEfforts: [{ id: 'high' }],
              defaultReasoningEffort: 'high',
              serviceTiers: [],
            },
          ],
        ],
      ]),
    },
    sideLayout: () => layout,
    sideLayoutError: () => undefined,
    setSideOpen: (_id: string, open: boolean) =>
      runInAction(() => {
        layout.open = open;
      }),
    setSideExpanded: (_id: string, expanded: boolean) =>
      runInAction(() => {
        layout.expanded = expanded;
      }),
    activateSideTab: (_id: string, tab: SideTab) =>
      runInAction(() => {
        if (!layout.tabs.some((t) => t.key === tab.key)) {
          layout.tabs.push(tab);
        }
        layout.active = tab.key;
        layout.open = true;
      }),
    closeSideTab: (_id: string, key: string) =>
      runInAction(() => {
        layout.tabs = layout.tabs.filter((t) => t.key !== key);
        layout.active = 'changes';
      }),
    resources: () => resources,
    loadResources: noop,
    workspace: () => workspace,
    ...assemblyComposer(conversation),
    draft: () => undefined,
    usage: () => ({ data: { context: { usedTokens: 76000, limitTokens: 200000 }, windows: [] } }),
    loadUsage: noop,
    loadModels: noop,
    retry: noop,
    previewChange: noop,
    browseWorkspace: noop,
    previewWorkspaceFile: noop,
    chooseSidePreview: noop,
    markCompletionRead: noop,
    rename: async (_id: string, title: string) => {
      runInAction(() => {
        if (conversation.summary) {
          conversation.summary = { ...conversation.summary, title };
        }
      });
    },
    readTurnNavigation: async () => ({ page: { entries: [], hasEarlier: false, hasLater: false } }),
    compact: noop,
    interrupt: noop,
    selectModel: noop,
    setSettings: noop,
    pauseQueue: noop,
    resumeQueue: noop,
    moveQueued: noop,
    removeQueued: noop,
    sendQueuedNow: noop,
  };
  return new InstantiationService(
    new ServiceRegistry()
      .registerInstance(
        ISessionBaseService,
        sessionFixture(service as unknown as IAgentConversationService),
      )
      .registerInstance(IAgentConversationService, service as unknown as IAgentConversationService),
  );
}
