import type { ConversationSnapshot, EventPage, Interaction } from '@batonai/data-service';
import { StatusCode } from '@batonai/infra';
import { expect, it } from 'vitest';
import {
  createHarness,
  deferred,
  envelope,
  instant,
  push,
  settle,
  snapshot,
  turn,
} from '../../test-support/conversation-fixture.test';

it('merges a located historical window while keeping the recent transcript contiguous', async () => {
  const harness = createHarness();
  const { service, data, topics } = harness;
  const recent = {
    turn: { ...turn, turnId: 'recent', index: 12 },
    messages: [],
    events: [],
    interactions: [],
  };
  const earlier = { ...recent, turn: { ...turn, turnId: 'earlier', index: 1 } };
  data.getConversation.mockResolvedValueOnce({ ...snapshot, turns: [recent], hasOlderTurns: true });
  const hold = service.open('c1');
  try {
    topics.get('c1')?.ready.resolve(true);
    await settle();
    const entries = [{ turnId: 'earlier', index: 1, preview: 'Old prompt' }];
    data.getTurnNavigation.mockResolvedValueOnce({
      count: 12,
      entries,
      turns: [],
      hasEarlier: false,
      hasLater: true,
    });
    await service.readTurnNavigation('c1', { aroundIndex: 1 });
    const model = service.conversation('c1');
    expect(model?.navigationEntries.get(1)).toEqual(entries[0]);
    expect(model?.orderedTurnIds).toEqual(['recent']);
    data.getTurnNavigation.mockResolvedValueOnce({
      count: 12,
      entries,
      turns: [earlier],
      hasEarlier: false,
      hasLater: true,
    });
    await service.readTurnNavigation('c1', { aroundIndex: 1, includeTurns: true });
    expect(model?.orderedTurnIds).toEqual(['earlier', 'recent']);
    expect(model?.recentTurnIds).toEqual(['recent']);
    await service.loadOlder('c1');
    expect(data.listTurns).toHaveBeenCalledWith('c1', 12, 10, expect.any(AbortSignal));
  } finally {
    hold.dispose();
    harness.dispose();
  }
});

it('buffers early and catch-up pushes, reads history and retries after errors', async () => {
  const harness = createHarness();
  const { service, data, topics } = harness;
  data.getConversation.mockResolvedValueOnce({ ...snapshot, hasOlderTurns: true });
  const hold = service.open('c1');
  try {
    const topic = topics.get('c1');
    const initial = { ...envelope(1), type: 'turn.started', payload: turn } as const;
    topic?.receive(push(initial));
    expect(data.getConversation).not.toHaveBeenCalled();
    topic?.ready.resolve(true);
    await settle();
    expect(service.conversation('c1')?.seq).toBe(1);

    const gap = deferred<EventPage>();
    data.listEvents.mockReturnValueOnce(gap.promise);
    const started = {
      ...envelope(3, 'item'),
      type: 'item.started',
      payload: {
        itemId: 'item',
        kind: 'assistant_text',
        status: 'in_progress',
        text: 'initial',
      },
    } as const;
    topic?.receive(push(started));
    topic?.receive(
      push({
        ...envelope(4, 'item'),
        type: 'item.delta',
        payload: { field: 'text', text: ' appended' },
      }),
    );
    expect(service.conversation('c1')?.sync.status).toBe('catching_up');
    gap.resolve({
      lastSeq: 3,
      events: [
        { ...envelope(2), type: 'conversation.updated', payload: { settings: { model: 'new' } } },
        started,
      ],
    });
    await settle();
    expect(service.conversation('c1')?.seq).toBe(4);
    expect(service.conversation('c1')?.items.get('item')?.text).toBe('initial appended');
    expect(service.composer('c1').settings.model).toBe('new');

    await service.loadOlder('c1');
    await service.loadOlder('c1');
    expect(data.listTurns).toHaveBeenCalledTimes(1);
    expect(data.listTurns).toHaveBeenCalledWith('c1', 1, 10, expect.any(AbortSignal));
    data.getConversation.mockRejectedValueOnce(new Error('unavailable'));
    await harness.resync();
    await settle();
    expect(service.conversation('c1')?.sync.status).toBe('error');
    data.getConversation.mockResolvedValueOnce({ ...snapshot, lastSeq: 4 });
    harness.status.fire('connected');
    await settle();
    expect(service.conversation('c1')?.sync.status).toBe('live');
  } finally {
    hold.dispose();
    harness.dispose();
  }
});

it('calibrates a detached interaction from older history when the durable sequence is unchanged', async () => {
  const harness = createHarness();
  const { service, data, topics } = harness;
  const interaction: Interaction = {
    interactionId: 'approval',
    turnId: 't1',
    kind: 'approval',
    status: 'pending',
    detached: false,
    request: { tool: 'command', command: '', cwd: '', paths: [], reason: '', input: null },
    createdAt: instant,
  };
  const content = { turn, interactions: [interaction], messages: [], events: [] };
  data.getConversation.mockResolvedValueOnce({ ...snapshot, lastSeq: 12, turns: [content] });
  const hold = service.open('c1');
  try {
    topics.get('c1')?.ready.resolve(true);
    await settle();
    const current = service.conversation('c1');
    expect(current?.interactions.get('approval')?.interaction.detached).toBe(false);
    expect(current?.pendingApprovalIds).toEqual(['approval']);
    data.getConversation.mockResolvedValueOnce({ ...snapshot, lastSeq: 12, hasOlderTurns: true });
    data.listTurns.mockResolvedValueOnce({
      hasOlderTurns: false,
      turns: [{ ...content, interactions: [{ ...interaction, detached: true }] }],
    });
    await harness.resync();
    await settle();
    expect(data.listTurns).toHaveBeenCalledWith('c1', 2, 1, expect.any(AbortSignal));
    expect(current?.seq).toBe(12);
    expect(current?.interactions.get('approval')?.interaction.detached).toBe(true);
    expect(current?.pendingApprovalIds).toEqual(['approval']);
    expect(current?.turns.get('t1')?.rows).toContainEqual({ type: 'interaction', id: 'approval' });
  } finally {
    hold.dispose();
    harness.dispose();
  }
});

it('refreshes held conversations and catches up retained conversations and reloads evicted conversations', async () => {
  const harness = createHarness();
  const { service, data, topics } = harness;
  const one = service.open('c1');
  const two = service.open('c2');
  try {
    topics.get('c1')?.ready.resolve(true);
    topics.get('c2')?.ready.resolve(true);
    await settle();
    two.dispose();
    const refresh = deferred<ConversationSnapshot>();
    data.getConversation.mockReturnValueOnce(refresh.promise);
    await harness.resync();
    expect(data.getConversation.mock.calls.map(([id]) => id)).toEqual(['c1', 'c2', 'c1']);
    expect(service.conversation('c1')?.sync.status).toBe('catching_up');
    refresh.resolve(snapshot);
    await settle();

    const reopened = service.open('c2');
    topics.get('c2')?.ready.resolve(true);
    await settle();
    expect(data.getConversation).toHaveBeenCalledTimes(3);
    expect(data.listEvents).toHaveBeenCalledExactlyOnceWith('c2', 0, 500, expect.any(AbortSignal));
    reopened.dispose();
    for (let i = 0; i < 20; i++) {
      service.open(`inactive-${i}`).dispose();
    }
    expect(service.conversation('c2')).toBeUndefined();
    const fresh = service.open('c2');
    topics.get('c2')?.ready.resolve(true);
    await settle();
    expect(data.getConversation).toHaveBeenCalledTimes(4);
    fresh.dispose();
  } finally {
    one.dispose();
    harness.dispose();
  }
});

it('applies conversation settings after common events in the same update', async () => {
  const harness = createHarness();
  const { service, topics } = harness;
  const hold = service.open('c1');
  try {
    topics.get('c1')?.ready.resolve(true);
    await settle();
    topics.get('c1')?.receive(
      push({
        ...envelope(1),
        type: 'conversation.updated',
        payload: { settings: { model: 'selected' } },
      }),
    );
    expect(service.conversation('c1')?.settings.model).toBe('selected');
  } finally {
    hold.dispose();
    harness.dispose();
  }
});

it.each([
  { status: 'interrupted', code: StatusCode.agentTurnInterrupted, message: undefined },
  {
    status: 'interrupted',
    code: StatusCode.agentDaemonRestarted,
    message: '本地服务已重启。请重试。',
  },
  {
    status: 'failed',
    code: StatusCode.agentAuth,
    message: 'Provider 登录失败。请重新登录后重试。',
  },
  { status: 'failed', code: 999999, message: '无法完成这次运行。请重试。' },
] as const)(
  'displays feedback for a $status turn with code $code',
  async ({ status, code, message }) => {
    const harness = createHarness();
    harness.service.open('c1');
    harness.topics.get('c1')?.ready.resolve(true);
    await settle();
    harness.topics.get('c1')?.receive(
      push(
        { ...envelope(1), type: 'turn.started', payload: turn },
        {
          ...envelope(2),
          type: 'turn.completed',
          payload: { ...turn, status, reason: { code, msg: 'provider diagnostics' } },
        },
      ),
    );
    expect(harness.service.conversation('c1')?.turns.get('t1')?.errorMessage).toBe(message);
    harness.dispose();
  },
);
