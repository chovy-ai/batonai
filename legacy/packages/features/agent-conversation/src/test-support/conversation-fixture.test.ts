import { getService, InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { Emitter } from '@batonai/bedrock/event';
import {
  type ConversationDraftRecord,
  type ConversationEvent,
  type ConversationPush,
  type ConversationSnapshot,
  type ConversationSummary,
  IAgentConversationDataService,
  IConversationDraftDataService,
  IConversationPresentationDataService,
  IDelegationDataService,
  IFileDataService,
  IProviderDataService,
  ISessionDraftDataService,
  type ListPush,
  type Turn,
} from '@batonai/data-service';
import { IDelegationBaseService } from '@batonai/delegation-base';
import { configureDelegationBase } from '@batonai/delegation-base/register';
import { type DaemonStreamStatus, IDaemonStreamService, IHostFileService } from '@batonai/infra';
import { IHostWebPreviewService } from '@batonai/infra/host-web-preview';
import { ISessionBaseService } from '@batonai/session-base';
import { configureSessionBase } from '@batonai/session-base/register';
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
  pinned: false,
  readCompletionSeq: 0,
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

export function createHarness(
  providers: Awaited<ReturnType<IProviderDataService['listProviders']>> = [],
  storedDrafts = new Map<string, ConversationDraftRecord>(),
) {
  let list: Topic<ListPush> | undefined;
  const topics = new Map<string, Topic<ConversationPush>>();
  const status = new Emitter<[DaemonStreamStatus]>();
  const refreshers = new Set<(signal: AbortSignal) => Promise<void>>();
  const data = {
    _serviceBrand: undefined,
    listConversations: vi
      .fn<IAgentConversationDataService['listConversations']>()
      .mockResolvedValue({ listSeq: 1, conversations: [summary], projects: [] }),
    addFolderProject: vi.fn<IAgentConversationDataService['addFolderProject']>(),
    stopBackgroundTasks: vi.fn<IAgentConversationDataService['stopBackgroundTasks']>(),
    readUsage: vi.fn<IAgentConversationDataService['readUsage']>(),
    getConversation: vi
      .fn<IAgentConversationDataService['getConversation']>()
      .mockResolvedValue(snapshot),
    listTurns: vi
      .fn<IAgentConversationDataService['listTurns']>()
      .mockResolvedValue({ turns: [], hasOlderTurns: false }),
    getTurnNavigation: vi
      .fn<IAgentConversationDataService['getTurnNavigation']>()
      .mockResolvedValue({ count: 0, entries: [], turns: [], hasEarlier: false, hasLater: false }),
    listWorkspaceDirectory: vi.fn<IAgentConversationDataService['listWorkspaceDirectory']>(),
    readWorkspaceFile: vi.fn<IAgentConversationDataService['readWorkspaceFile']>(),
    locateWorkspaceResource: vi.fn<IAgentConversationDataService['locateWorkspaceResource']>(),
    grantWorkspacePreview: vi.fn<IAgentConversationDataService['grantWorkspacePreview']>(),
    listEvents: vi
      .fn<IAgentConversationDataService['listEvents']>()
      .mockResolvedValue({ events: [], lastSeq: 0 }),
    getQueue: vi
      .fn<IAgentConversationDataService['getQueue']>()
      .mockResolvedValue({ queue: snapshot.queue, submissions: [] }),
    createConversation: vi
      .fn<IAgentConversationDataService['createConversation']>()
      .mockResolvedValue(summary),
    createSideConversation: vi.fn<IAgentConversationDataService['createSideConversation']>(),
    forkConversation: vi.fn<IAgentConversationDataService['forkConversation']>(),
    compactConversation: vi.fn<IAgentConversationDataService['compactConversation']>(),
    listNativeHistory: vi
      .fn<IAgentConversationDataService['listNativeHistory']>()
      .mockResolvedValue({ candidates: [] }),
    importNativeHistory: vi
      .fn<IAgentConversationDataService['importNativeHistory']>()
      .mockResolvedValue([]),
    listResources: vi
      .fn<IAgentConversationDataService['listResources']>()
      .mockResolvedValue({ entries: [] }),
    readChange: vi.fn<IAgentConversationDataService['readChange']>(),
    updateConversation: vi
      .fn<IAgentConversationDataService['updateConversation']>()
      .mockResolvedValue(undefined),
    markCompletionRead: vi
      .fn<IAgentConversationDataService['markCompletionRead']>()
      .mockResolvedValue(undefined),
    updateSettings: vi
      .fn<IAgentConversationDataService['updateSettings']>()
      .mockResolvedValue(undefined),
    saveProviderPermission: vi
      .fn<IAgentConversationDataService['saveProviderPermission']>()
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
    readImage: vi.fn<IFileDataService['readImage']>(),
    readFile: vi.fn<IFileDataService['readFile']>(),
  };
  const host = {
    _serviceBrand: undefined,
    chooseWorkspaceResource: vi.fn<IHostFileService['chooseWorkspaceResource']>(),
    openDirectoryInEditor: async () => undefined,
    chooseDirectory: vi.fn<IHostFileService['chooseDirectory']>().mockResolvedValue('/chosen'),
    getPathForFile: vi.fn<IHostFileService['getPathForFile']>(),
  };
  const readDraft = (key: string) => storedDrafts.get(key) ?? { pending: [] };
  const drafts: IConversationDraftDataService = {
    _serviceBrand: undefined,
    read: readDraft,
    readOutbox: (key) => readDraft(key).pending,
    writeOutbox(key, pending, consumeEditor) {
      const record = readDraft(key);
      storedDrafts.set(key, {
        ...record,
        pending,
        editor: consumeEditor ? undefined : record.editor,
      });
    },
    saveEditor: (key, editor) => storedDrafts.set(key, { ...readDraft(key), editor }),
    stage(key, submission, consumeEditor) {
      const record = readDraft(key);
      storedDrafts.set(key, {
        ...record,
        editor: consumeEditor ? undefined : record.editor,
        pending: [
          ...record.pending.filter(({ requestId }) => requestId !== submission.requestId),
          submission,
        ],
      });
    },
    saveNewConversation: (key, newConversation) =>
      storedDrafts.set(key, { ...readDraft(key), newConversation }),
    saveFirstSubmission(key, first, consumeEditor) {
      const record = readDraft(key);
      storedDrafts.set(key, {
        ...record,
        first,
        editor: consumeEditor ? undefined : record.editor,
      });
    },
    restoreRejectedFirst: (key, editor) =>
      storedDrafts.set(key, { ...readDraft(key), editor, first: undefined }),
    saveSideActivation: (key, sideActivation) =>
      storedDrafts.set(key, { ...readDraft(key), sideActivation }),
    acknowledge(key, requestId) {
      const record = readDraft(key);
      storedDrafts.set(key, {
        ...record,
        pending: record.pending.filter((entry) => entry.requestId !== requestId),
      });
    },
    remove: (key) => storedDrafts.delete(key),
  };
  const presentationData = {
    _serviceBrand: undefined,
    readComposerPreferences:
      vi.fn<IConversationPresentationDataService['readComposerPreferences']>(),
    saveComposerPreferences:
      vi.fn<IConversationPresentationDataService['saveComposerPreferences']>(),
    readHiddenProjects: vi
      .fn<IConversationPresentationDataService['readHiddenProjects']>()
      .mockReturnValue([]),
    saveHiddenProjects: vi.fn<IConversationPresentationDataService['saveHiddenProjects']>(),
    readPinnedProjects: vi
      .fn<IConversationPresentationDataService['readPinnedProjects']>()
      .mockReturnValue([]),
    savePinnedProjects: vi.fn<IConversationPresentationDataService['savePinnedProjects']>(),
    readSidebarSections: vi
      .fn<IConversationPresentationDataService['readSidebarSections']>()
      .mockReturnValue({}),
    saveSidebarSections: vi.fn<IConversationPresentationDataService['saveSidebarSections']>(),
    readModels: vi
      .fn<IConversationPresentationDataService['readModels']>()
      .mockReturnValue({ byProvider: {} }),
    saveModels: vi.fn<IConversationPresentationDataService['saveModels']>(),
    readSideLayout: vi
      .fn<IConversationPresentationDataService['readSideLayout']>()
      .mockReturnValue(undefined),
    saveSideLayout: vi.fn<IConversationPresentationDataService['saveSideLayout']>(),
  } satisfies IConversationPresentationDataService;
  const registry = new ServiceRegistry()
    .registerInstance(IAgentConversationDataService, data)
    .registerInstance(IConversationDraftDataService, drafts)
    .registerInstance(IConversationPresentationDataService, presentationData)
    .registerInstance(IProviderDataService, {
      _serviceBrand: undefined,
      listProviders: async () => providers,
      listModels: async () => [],
      listMcpServers: async () => [],
    })
    .registerInstance(IDaemonStreamService, stream)
    .registerInstance(IFileDataService, files)
    .registerInstance(IHostFileService, host)
    .registerInstance(IHostWebPreviewService, {
      _serviceBrand: undefined,
      updateWebPreview: async () => undefined,
    });
  const delegationSummaries: import('@batonai/data-service').DelegationSummary[] = [];
  const withDelegation = registry
    .registerInstance(IDelegationDataService, {
      _serviceBrand: undefined,
      getTasks: async () => [],
      listSummaries: async () => delegationSummaries,
      listTargets: async () => [],
      listGrantUses: async () => [],
      answerQuestion: async () => {},
      answerApproval: async () => {},
      subscribe: () => ({ ready: Promise.resolve(true), dispose() {} }),
    })
    .registerInstance(ISessionDraftDataService, {
      _serviceBrand: undefined,
      read: () => undefined,
      save: () => {},
      remove: () => {},
      readOutbox: () => [],
      writeOutbox: () => {},
    });
  const container = new InstantiationService(
    configureAgentConversationFeature(
      configureDelegationBase(configureSessionBase(withDelegation)),
    ),
  );
  const service = getService(container, IAgentConversationService);
  const composer = getService(container, IComposerService);
  commonServices.set(service, getService(container, ISessionBaseService));
  return {
    service,
    delegationSummaries,
    startDelegation: () => getService(container, IDelegationBaseService).start(),
    composer,
    container,
    data,
    presentationData,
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
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((finish, fail) => {
    resolve = finish;
    reject = fail;
  });
  return { promise, resolve, reject };
}

const commonServices = new WeakMap<IAgentConversationService, ISessionBaseService>();
export function sessionCommands(service: IAgentConversationService): ISessionBaseService {
  const common = commonServices.get(service);
  if (!common) {
    throw new Error('Missing session service');
  }
  return common;
}
