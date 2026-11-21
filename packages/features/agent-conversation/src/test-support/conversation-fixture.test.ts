import { getService, InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { Emitter } from '@batonai/bedrock/event';
import {
  type ConversationEvent,
  type ConversationPush,
  type ConversationSnapshot,
  type ConversationSummary,
  IAgentConversationDataService,
  IFileDataService,
  IProviderDataService,
  type ListPush,
  type Turn,
} from '@batonai/data-service';
import { type DaemonStreamStatus, IDaemonStreamService, IHostFileService } from '@batonai/infra';
import { vi } from 'vitest';
import { IAgentConversationService } from '../agent-conversation/agent-conversation.interface';
import { defaultSettings } from '../common/settings';
import { IComposerService } from '../composer/composer.interface';
import { configureAgentConversationFeature } from '../register';

export const instant = '2026-11-21T10:00:00Z';
export const turn: Turn = { turnId: 't1', index: 1, status: 'running', startedAt: instant };
export const summary: ConversationSummary = {
  conversationId: 'c1',
  listSeq: 1,
  provider: 'codex',
  title: 'Test',
  cwd: '/repo',
  status: 'idle',
  archived: false,
  queueCount: 0,
  pendingInteractionCount: 0,
  lastMessagePreview: '',
  createdAt: instant,
  updatedAt: instant,
};

export const snapshot: ConversationSnapshot = {
  conversation: summary,
  settings: defaultSettings,
  turns: [],
  hasOlderTurns: false,
  lastSeq: 0,
  queue: { revision: 0, paused: false, submissionIds: [] },
  submissions: [],
};

export function envelope(seq: number, itemId = '') {
  return {
    seq,
    turnId: 't1',
    turnSeq: seq,
    itemId,
    final: false,
    createdAt: instant,
    firstSeq: seq,
    firstAt: instant,
  };
}

export function push(...events: ConversationEvent[]): ConversationPush {
  return {
    type: 'conversation.events',
    conversationId: 'c1',
    fromSeq: events[0]?.seq,
    toSeq: events.at(-1)?.seq ?? 0,
    events,
  };
}

interface Topic<T> {
  receive: (value: T) => void;
  ready: ReturnType<typeof deferred<boolean>>;
  dispose: () => void;
}

export function createHarness() {
  let list: Topic<ListPush> | undefined;
  const topics = new Map<string, Topic<ConversationPush>>();
  const status = new Emitter<[DaemonStreamStatus]>();
  const refreshers = new Set<(signal: AbortSignal) => Promise<void>>();
  const data = {
    _serviceBrand: undefined,
    listConversations: vi
      .fn<IAgentConversationDataService['listConversations']>()
      .mockResolvedValue({ listSeq: 1, conversations: [summary] }),
    getConversation: vi
      .fn<IAgentConversationDataService['getConversation']>()
      .mockResolvedValue(snapshot),
    listTurns: vi
      .fn<IAgentConversationDataService['listTurns']>()
      .mockResolvedValue({ turns: [], hasOlderTurns: false }),
    listEvents: vi
      .fn<IAgentConversationDataService['listEvents']>()
      .mockResolvedValue({ events: [], lastSeq: 0 }),
    getQueue: vi
      .fn<IAgentConversationDataService['getQueue']>()
      .mockResolvedValue({ queue: snapshot.queue, submissions: [] }),
    createConversation: vi
      .fn<IAgentConversationDataService['createConversation']>()
      .mockResolvedValue(summary),
    updateConversation: vi
      .fn<IAgentConversationDataService['updateConversation']>()
      .mockResolvedValue(undefined),
    updateSettings: vi
      .fn<IAgentConversationDataService['updateSettings']>()
      .mockResolvedValue(undefined),
    setDirectory: vi
      .fn<IAgentConversationDataService['setDirectory']>()
      .mockResolvedValue(undefined),
    deleteConversation: vi
      .fn<IAgentConversationDataService['deleteConversation']>()
      .mockResolvedValue(undefined),
    submit: vi.fn<IAgentConversationDataService['submit']>(),
    steer: vi.fn<IAgentConversationDataService['steer']>(),
    interruptTurn: vi
      .fn<IAgentConversationDataService['interruptTurn']>()
      .mockResolvedValue(undefined),
    answerInteraction: vi
      .fn<IAgentConversationDataService['answerInteraction']>()
      .mockResolvedValue(undefined),
    updateQueue: vi
      .fn<IAgentConversationDataService['updateQueue']>()
      .mockResolvedValue(snapshot.queue),
    subscribeConversations: vi.fn<IAgentConversationDataService['subscribeConversations']>(
      (receive) => {
        const ready = deferred<boolean>();
        const dispose = vi.fn(() => ready.resolve(false));
        list = { receive, ready, dispose };
        return { ready: ready.promise, dispose };
      },
    ),
    subscribeConversation: vi.fn<IAgentConversationDataService['subscribeConversation']>(
      (id, receive) => {
        const ready = deferred<boolean>();
        const dispose = vi.fn(() => {
          topics.delete(id);
          ready.resolve(false);
        });
        topics.set(id, { ready, receive, dispose });
        return { ready: ready.promise, dispose };
      },
    ),
  } satisfies IAgentConversationDataService;
  const stream: IDaemonStreamService = {
    _serviceBrand: undefined,
    status: 'connected',
    start() {},
    onDidChangeStatus: status.event,
    onResync(refresh) {
      refreshers.add(refresh);
      return {
        dispose: () => {
          refreshers.delete(refresh);
        },
      };
    },
    subscribe: () => ({ ready: Promise.resolve(true), dispose() {} }),
    dispose: () => status.dispose(),
  };
  const files = {
    _serviceBrand: undefined,
    upload: vi.fn<IFileDataService['upload']>(),
    importFile: vi.fn<IFileDataService['importFile']>(),
    fileUrl: vi.fn<IFileDataService['fileUrl']>(),
  };
  const host = {
    _serviceBrand: undefined,
    chooseDirectory: vi.fn<IHostFileService['chooseDirectory']>().mockResolvedValue('/chosen'),
    getPathForFile: vi.fn<IHostFileService['getPathForFile']>(),
  };
  const registry = new ServiceRegistry()
    .registerInstance(IAgentConversationDataService, data)
    .registerInstance(IProviderDataService, {
      _serviceBrand: undefined,
      listProviders: async () => [],
      listModels: async () => [],
    })
    .registerInstance(IDaemonStreamService, stream)
    .registerInstance(IFileDataService, files)
    .registerInstance(IHostFileService, host);
  const container = new InstantiationService(configureAgentConversationFeature(registry));
  const service = getService(container, IAgentConversationService);
  const composer = getService(container, IComposerService);
  return {
    service,
    composer,
    container,
    data,
    files,
    host,
    status,
    topics,
    list: () => list,
    async resync() {
      await Promise.all([...refreshers].map((refresh) => refresh(new AbortController().signal)));
    },
    dispose() {
      container.dispose();
    },
  };
}

export async function settle(): Promise<void> {
  for (let index = 0; index < 8; index++) {
    await Promise.resolve();
  }
}

export function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  const promise = new Promise<T>((finish) => {
    resolve = finish;
  });
  return { promise, resolve };
}
