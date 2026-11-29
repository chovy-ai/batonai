import { getService, InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import {
  type DelegationPush,
  type DelegationTask,
  IDelegationDataService,
  IFileDataService,
} from '@batonai/data-service';
import { IDaemonStreamService, IHostFileService } from '@batonai/infra';
import { ISessionBaseService, type ISessionSource } from '@batonai/session-base';
import { configureSessionBase } from '@batonai/session-base/register';
import { configure, runInAction } from 'mobx';
import { describe, expect, it, vi } from 'vitest';
import { configureDelegationBase } from '../../register';
import { IDelegationBaseService } from '../delegation-base.interface';

configure({ enforceActions: 'always' });
const task: DelegationTask = {
  taskId: 'child',
  parent: { kind: 'agentconversation', id: 'parent' },
  owner: { kind: 'agent', id: 'owned-child', agentId: 'agent' },
  target: { kind: 'agent', id: 'agent', name: 'Reviewer' },
  title: 'Review',
  status: 'queued',
  rounds: 1,
  lastMessagePreview: '',
  grantUses: 0,
  updatedAt: '2026-11-29T00:00:00Z',
};
const settle = async () => {
  for (let n = 0; n < 12; n++) {
    await Promise.resolve();
  }
};
function harness() {
  let receive: ((push: DelegationPush) => void) | undefined,
    refresh: (() => Promise<void>) | undefined;
  let confirm!: (ready: boolean) => void;
  const ready = new Promise<boolean>((resolve) => {
    confirm = resolve;
  });
  const data = {
    _serviceBrand: undefined,
    getTasks: vi.fn<IDelegationDataService['getTasks']>().mockResolvedValue([task]),
    listSummaries: vi
      .fn<IDelegationDataService['listSummaries']>()
      .mockResolvedValue([{ parent: task.parent, running: 0, waiting: 0 }]),
    listTargets: vi.fn<IDelegationDataService['listTargets']>().mockResolvedValue([task.target]),
    listGrantUses: vi.fn<IDelegationDataService['listGrantUses']>().mockResolvedValue([]),
    answerQuestion: vi.fn<IDelegationDataService['answerQuestion']>().mockResolvedValue(),
    answerApproval: vi.fn<IDelegationDataService['answerApproval']>().mockResolvedValue(),
    subscribe: (next: (push: DelegationPush) => void) => {
      receive = next;
      return { ready, dispose() {} };
    },
  } satisfies IDelegationDataService;
  const registry = new ServiceRegistry()
    .registerInstance(IDelegationDataService, data)
    .registerInstance(IDaemonStreamService, {
      _serviceBrand: undefined,
      status: 'connected',
      start() {},
      onDidChangeStatus: () => ({ dispose() {} }),
      onResync: (next) => {
        refresh = () => next(new AbortController().signal);
        return { dispose() {} };
      },
      subscribe: () => ({ ready: Promise.resolve(true), dispose() {} }),
      dispose() {},
    })
    .registerInstance(IFileDataService, {
      _serviceBrand: undefined,
      upload: vi.fn(),
      importFile: vi.fn(),
      readFile: vi.fn(),
      readImage: vi.fn(),
      fileUrl: vi.fn(),
    })
    .registerInstance(IHostFileService, {
      _serviceBrand: undefined,
      getPathForFile: () => undefined,
      chooseDirectory: async () => undefined,
      chooseWorkspaceResource: async () => undefined,
      openDirectoryInEditor: async () => undefined,
    });
  const container = new InstantiationService(
    configureDelegationBase(configureSessionBase(registry)),
  );
  return {
    data,
    service: getService(container, IDelegationBaseService),
    sessions: getService(container, ISessionBaseService),
    confirm,
    push: (row: DelegationTask) => receive?.({ type: 'delegation_task.updated', task: row }),
    refresh: () => refresh?.(),
    dispose: () => container.dispose(),
  };
}
describe('delegation state', () => {
  it('waits for subscription confirmation, batches holds and refreshes summaries after pushes', async () => {
    const h = harness();
    try {
      h.service.start();
      expect(h.data.listSummaries).not.toHaveBeenCalled();
      h.confirm(true);
      await settle();
      const a = h.service.hold('child'),
        b = h.service.hold('other');
      await settle();
      expect(h.data.getTasks).toHaveBeenLastCalledWith(['child', 'other'], expect.any(AbortSignal));
      expect(h.service.summary(task.parent)?.running).toBe(0);
      h.data.listSummaries.mockResolvedValue([{ parent: task.parent, running: 1, waiting: 1 }]);
      h.push({ ...task, status: 'waiting_approval' });
      await settle();
      expect(h.service.task('child')?.status).toBe('waiting_approval');
      expect(h.service.summary(task.parent)).toMatchObject({ running: 1, waiting: 1 });
      a.dispose();
      b.dispose();
    } finally {
      h.dispose();
    }
  });
  it('clears failed reads after reconnect and retains command errors until retry', async () => {
    const h = harness();
    try {
      h.service.start();
      h.confirm(true);
      await settle();
      h.data.getTasks.mockRejectedValueOnce(new Error('read failed'));
      h.service.hold('child');
      await settle();
      expect(h.service.pending('child').error).toBe('read failed');
      await h.refresh();
      expect(h.service.pending('child').error).toBeUndefined();
      h.data.answerApproval.mockRejectedValueOnce(new Error('answer failed'));
      h.service.answerApproval('child', 'approval', 'approved', 'parent_session');
      await settle();
      expect(h.service.pending('child').error).toBe('answer failed');
      h.service.answerApproval('child', 'approval', 'approved', 'parent_session');
      await settle();
      expect(h.data.answerApproval).toHaveBeenLastCalledWith(
        'child',
        'approval',
        'approved',
        'parent_session',
      );
      expect(h.service.pending('child').error).toBeUndefined();
    } finally {
      h.dispose();
    }
  });
  it.each(['agent', 'agentconversation'] as const)(
    'opens by runtime task ID and %s owner, refreshing automatic grant notes',
    async (kind) => {
      const h = harness();
      try {
        const source: ISessionSource = {
          load: async () => ({ turns: [], hasOlderTurns: false, lastSeq: 0 }),
          listTurns: async () => ({ turns: [], hasOlderTurns: false }),
          listEvents: async () => ({ events: [], lastSeq: 0 }),
          subscribe: () => ({ ready: Promise.resolve(true), dispose() {} }),
          answerInteraction: async () => {},
          describeError: (error) => ({ message: String(error) }),
        };
        const factory = vi.fn(() => source);
        const owner = { ...task.owner, kind };
        h.data.getTasks.mockResolvedValue([{ ...task, owner }]);
        h.service.registerOwner(kind, { source: factory });
        h.service.start();
        h.confirm(true);
        const opened = h.service.openTask('child');
        await settle();
        expect(opened.sessionKey).toBe('delegation:child');
        expect(factory).toHaveBeenCalledWith(owner);
        expect(h.sessions.session(opened.sessionKey)).toBeDefined();
        h.data.listGrantUses.mockResolvedValue([
          {
            interactionId: 'approval',
            action: 'command',
            pattern: 'git status',
            createdAt: task.updatedAt,
          },
        ]);
        h.push({ ...task, grantUses: 1 });
        await settle();
        expect(h.service.grantUse('child', 'approval')?.pattern).toBe('git status');
        await h.refresh();
        expect(h.data.listGrantUses.mock.calls.length).toBeGreaterThan(1);
        opened.dispose();
      } finally {
        h.dispose();
      }
    },
  );
  it('keeps mentions by stable identity and excludes removed labels without consuming failed sends', () => {
    const h = harness();
    try {
      runInAction(() => h.service.addMention('editor', task.target));
      expect(h.service.takeMentions('editor', '@Reviewer review')).toEqual([
        { kind: 'agent', id: 'agent', name: 'Reviewer' },
      ]);
      expect(h.service.takeMentions('editor', 'removed')).toBeUndefined();
      expect(h.service.takeMentions('editor', '@Reviewer retry')).toHaveLength(1);
    } finally {
      h.dispose();
    }
  });
});

it('does not count the same transition again when task and summary snapshots refresh together', async () => {
  const h = harness();
  try {
    h.service.start();
    h.confirm(true);
    h.service.hold('child');
    await settle();
    h.data.getTasks.mockResolvedValue([{ ...task, status: 'running' }]);
    h.data.listSummaries.mockResolvedValue([{ parent: task.parent, running: 1, waiting: 0 }]);
    await h.refresh();
    expect(h.service.summary(task.parent)?.running).toBe(1);
  } finally {
    h.dispose();
  }
});
