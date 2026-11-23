import { LifecyclePhase } from '@batonai/infra';
import { expect, it } from 'vitest';
import {
  createHarness,
  deferred,
  settle,
  summary,
} from '../../test-support/conversation-fixture.test';
import { StartConversationListJob } from './start-conversation-list-job';

it('orders pinned conversations first, then by the last new turn rather than list updates', async () => {
  const harness = createHarness();
  const { data, service } = harness;
  const older = { ...summary, conversationId: 'older', listSeq: 3 };
  const newer = {
    ...summary,
    conversationId: 'newer',
    lastTurnSentAt: '2026-11-21T12:00:00Z',
    listSeq: 2,
  };
  data.listConversations.mockResolvedValueOnce({
    listSeq: 3,
    conversations: [older, newer],
    projects: [],
  });
  try {
    service.startListSync();
    harness.list()?.ready.resolve(true);
    await settle();
    expect(service.list.ids).toEqual(['newer', 'older']);
    service.pin('older', true);
    await settle();
    expect(data.updateConversation).toHaveBeenCalledWith('older', { pinned: true });
    harness.list()?.receive({
      type: 'conversation.summaries',
      listSeq: 4,
      conversations: [{ ...older, pinned: true, listSeq: 4 }],
    });
    expect(service.list.ids).toEqual(['older', 'newer']);
    harness.list()?.receive({
      type: 'conversation.summaries',
      listSeq: 5,
      conversations: [{ ...older, pinned: false, listSeq: 5 }],
    });
    expect(service.list.ids).toEqual(['newer', 'older']);
  } finally {
    harness.dispose();
  }
});

it('starts without waiting for the list, buffers pushes and retains deletion sequences', async () => {
  const harness = createHarness();
  const { data, service, container } = harness;
  const job = container.createInstance(StartConversationListJob);
  const response = deferred<Awaited<ReturnType<typeof data.listConversations>>>();
  data.listConversations.mockReturnValueOnce(response.promise);
  const removed: string[] = [];
  const listener = service.onDidDeleteConversation((id) => {
    removed.push(id);
  });
  const hold = service.open('c1');
  try {
    job.prepare(LifecyclePhase.Ready);
    await job.wait(LifecyclePhase.Ready);
    expect(data.listConversations).not.toHaveBeenCalled();
    const list = harness.list();
    expect(list).toBeDefined();
    list?.ready.resolve(true);
    await settle();
    expect(data.listConversations).toHaveBeenCalledTimes(1);
    list?.receive({ type: 'conversation.deleted', conversationId: 'c1', listSeq: 4 });
    list?.receive({
      type: 'conversation.summaries',
      listSeq: 3,
      conversations: [{ ...summary, listSeq: 3 }],
    });
    list?.receive({
      type: 'conversation.summaries',
      listSeq: 6,
      conversations: [{ ...summary, conversationId: 'c2', listSeq: 6, title: 'new' }],
    });
    list?.receive({
      type: 'conversation.summaries',
      listSeq: 5,
      conversations: [{ ...summary, conversationId: 'c2', listSeq: 5, title: 'old' }],
    });
    response.resolve({ listSeq: 2, conversations: [{ ...summary, listSeq: 2 }], projects: [] });
    await settle();
    expect(service.list.ids).toEqual(['c2']);
    expect(service.list.summaries.get('c2')?.title).toBe('new');
    expect(service.list.deleted.get('c1')).toBe(4);
    expect(service.conversation('c1')).toBeUndefined();

    data.listConversations.mockResolvedValueOnce({ listSeq: 7, conversations: [], projects: [] });
    await harness.resync();
    await settle();
    expect(service.list.ids).toEqual([]);
    expect(removed).toEqual(['c1', 'c2']);
  } finally {
    hold.dispose();
    listener.dispose();
    job.dispose();
    harness.dispose();
  }
});

it('keeps empty projects, groups unmatched history, and initializes drafts created before project loading', async () => {
  const harness = createHarness([
    { provider: 'codex', available: true, version: 'fixture', command: '' },
  ]);
  const { service, data } = harness;
  const defaultProject = { id: 'unassigned', path: '/workspace', title: '', isDefault: true };
  const project = { id: 'p1', path: '/chosen', title: 'Chosen', isDefault: false };
  data.listConversations.mockResolvedValueOnce({
    listSeq: 1,
    conversations: [summary],
    projects: [project, defaultProject],
  });
  try {
    const home = service.createDraft();
    const explicit = service.createDraft('/specific');
    service.startListSync();
    harness.list()?.ready.resolve(true);
    await settle();
    expect(service.list.groups).toEqual([
      { project, conversationIds: [] },
      { project: defaultProject, conversationIds: [summary.conversationId] },
    ]);
    expect(service.draft(home)).toMatchObject({ cwd: '/workspace', provider: 'codex' });
    expect(service.draft(explicit)?.cwd).toBe('/specific');
  } finally {
    harness.dispose();
  }
});

it('lists neither side nor delegated conversations', async () => {
  const harness = createHarness();
  const { data, service } = harness;
  const project = { id: 'p1', path: summary.cwd, title: 'Repo', isDefault: true };
  const child = {
    ...summary,
    conversationId: 'child',
    parentConversationId: summary.conversationId,
  };
  const side = {
    ...summary,
    conversationId: 'side',
    side: { sourceConversationId: summary.conversationId },
  };
  data.listConversations.mockResolvedValueOnce({
    listSeq: 1,
    conversations: [summary, child, side],
    projects: [project],
  });
  try {
    service.startListSync();
    harness.list()?.ready.resolve(true);
    await settle();
    expect(service.list.groups).toEqual([{ project, conversationIds: [summary.conversationId] }]);
    expect(service.list.referenceConversations.map(({ conversationId }) => conversationId)).toEqual(
      [summary.conversationId],
    );
    expect(service.list.summaries.get('child')?.parentConversationId).toBe(summary.conversationId);
  } finally {
    harness.dispose();
  }
});
