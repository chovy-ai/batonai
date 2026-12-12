import { getService, InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { Emitter } from '@batonai/bedrock/event';
import { type ConversationEvent, IFileDataService } from '@batonai/data-service';
import { type DaemonStreamStatus, IDaemonStreamService, IHostFileService } from '@batonai/infra';
import { vi } from 'vitest';
import { configureSessionBase } from '../register';
import {
  ISessionBaseService,
  type ISessionSource,
  type SessionPush,
  type SessionSnapshot,
} from '../session-base/session-base.interface';

export { envelope, instant, turn } from './session-fixture.test';
export const snapshot = {
  turns: [],
  hasOlderTurns: false,
  lastSeq: 0,
  queue: { revision: 0, paused: false, submissionIds: [] },
  submissions: [],
} satisfies SessionSnapshot;
type Scoped<T extends (...args: never[]) => unknown> = (
  id: string,
  ...args: Parameters<T>
) => ReturnType<T>;
export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
export function push(...events: ConversationEvent[]): SessionPush {
  return { fromSeq: events[0]?.seq, toSeq: events.at(-1)?.seq ?? 0, events };
}
export async function settle() {
  for (let i = 0; i < 8; i++) {
    await Promise.resolve();
  }
}
export function createHarness() {
  const topics = new Map<
    string,
    { ready: ReturnType<typeof deferred<boolean>>; receive: (push: SessionPush) => void }
  >();
  const refreshers = new Set<(signal: AbortSignal) => Promise<void>>();
  const status = new Emitter<[DaemonStreamStatus]>();
  const data = {
    getConversation: vi.fn<Scoped<ISessionSource['load']>>().mockResolvedValue(snapshot),
    listTurns: vi
      .fn<Scoped<ISessionSource['listTurns']>>()
      .mockResolvedValue({ turns: [], hasOlderTurns: false }),
    listEvents: vi
      .fn<Scoped<ISessionSource['listEvents']>>()
      .mockResolvedValue({ events: [], lastSeq: 0 }),
    getTurnNavigation:
      vi.fn<Scoped<NonNullable<ISessionSource['navigation']>['getTurnNavigation']>>(),
    submit: vi.fn<Scoped<NonNullable<ISessionSource['sending']>['submit']>>(),
  };
  const source = (id: string): ISessionSource => ({
    load: (limit, signal) => data.getConversation(id, limit, signal),
    listTurns: (before, limit, signal) => data.listTurns(id, before, limit, signal),
    listEvents: (after, limit, signal) => data.listEvents(id, after, limit, signal),
    subscribe: (receive) => {
      const ready = deferred<boolean>();
      topics.set(id, { ready, receive });
      return {
        ready: ready.promise,
        dispose: () => {
          topics.delete(id);
          ready.resolve(false);
        },
      };
    },
    answerInteraction: vi.fn(),
    describeError: (error) => ({ message: error instanceof Error ? error.message : String(error) }),
    sending: { submit: (item, requestId) => data.submit(id, item, requestId) },
    navigation: { getTurnNavigation: (query, signal) => data.getTurnNavigation(id, query, signal) },
  });
  const registry = new ServiceRegistry()
    .registerInstance(IHostFileService, {
      _serviceBrand: undefined,
      getPathForFile: () => undefined,
      chooseDirectory: async () => undefined,
      chooseWorkspaceResource: async () => undefined,
      openDirectoryInEditor: async () => undefined,
    })
    .registerInstance(IDaemonStreamService, {
      _serviceBrand: undefined,
      status: 'connected',
      start() {},
      onDidChangeStatus: status.event,
      onResync(refresh) {
        refreshers.add(refresh);
        return { dispose: () => refreshers.delete(refresh) };
      },
      subscribe: () => ({ ready: Promise.resolve(true), dispose() {} }),
      dispose: () => status.dispose(),
    })
    .registerInstance(IFileDataService, {
      _serviceBrand: undefined,
      upload: vi.fn(),
      importFile: vi.fn(),
      fileUrl: vi.fn(),
      readFile: vi.fn(),
      readImage: vi.fn(),
    });
  const container = new InstantiationService(configureSessionBase(registry));
  return {
    data,
    source,
    topics,
    status,
    service: getService(container, ISessionBaseService),
    resync: () =>
      Promise.all([...refreshers].map((refresh) => refresh(new AbortController().signal))),
    dispose: () => container.dispose(),
  };
}
