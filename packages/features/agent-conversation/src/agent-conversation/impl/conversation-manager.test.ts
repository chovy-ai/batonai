import type { EventPage } from '@batonai/data-service';
import { expect, it } from 'vitest';
import {
  createHarness,
  deferred,
  envelope,
  push,
  settle,
  snapshot,
  turn,
} from '../../test-support/conversation-fixture.test';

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
    data.listEvents.mockRejectedValueOnce(new Error('unavailable'));
    await harness.resync();
    await settle();
    expect(service.conversation('c1')?.sync.status).toBe('error');
    harness.status.fire('connected');
    await settle();
    expect(service.conversation('c1')?.sync.status).toBe('live');
  } finally {
    hold.dispose();
    harness.dispose();
  }
});

it('refreshes held conversations immediately and reopens retained conversations through replay', async () => {
  const harness = createHarness();
  const { service, data, topics } = harness;
  const one = service.open('c1');
  const two = service.open('c2');
  try {
    topics.get('c1')?.ready.resolve(true);
    topics.get('c2')?.ready.resolve(true);
    await settle();
    two.dispose();
    const replay = deferred<EventPage>();
    data.listEvents.mockReturnValueOnce(replay.promise);
    await harness.resync();
    expect(data.listEvents.mock.calls.map(([id]) => id)).toEqual(['c1']);
    expect(service.conversation('c1')?.sync.status).toBe('catching_up');
    replay.resolve({ events: [], lastSeq: 0 });
    await settle();

    const reopened = service.open('c2');
    topics.get('c2')?.ready.resolve(true);
    await settle();
    expect(data.getConversation).toHaveBeenCalledTimes(2);
    expect(data.listEvents.mock.calls.map(([id]) => id)).toEqual(['c1', 'c2']);
    reopened.dispose();
    for (let i = 0; i < 20; i++) {
      service.open(`inactive-${i}`).dispose();
    }
    expect(service.conversation('c2')).toBeUndefined();
    const fresh = service.open('c2');
    topics.get('c2')?.ready.resolve(true);
    await settle();
    expect(data.getConversation).toHaveBeenCalledTimes(3);
    fresh.dispose();
  } finally {
    one.dispose();
    harness.dispose();
  }
});
