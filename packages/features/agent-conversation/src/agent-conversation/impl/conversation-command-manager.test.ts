import type { Message, Submission } from '@batonai/data-service';
import { DaemonRequestError, StatusCode } from '@batonai/infra';
import { expect, it } from 'vitest';
import {
  createHarness,
  deferred,
  envelope,
  instant,
  push,
  settle,
  snapshot,
  summary,
  turn,
} from '../../test-support/conversation-fixture.test';

const item = { text: 'first', files: [], paths: [] };
const message: Message = {
  messageId: 'message',
  turnId: 't1',
  role: 'user',
  submissionId: 'submission',
  ...item,
  steered: false,
  createdAt: instant,
};
const submission: Submission = {
  submissionId: 'submission',
  status: 'attached',
  messageId: message.messageId,
  item,
  createdAt: instant,
};
const attached = { submission, queue: { ...snapshot.queue, revision: 2 }, turn };

it('falls back from steer to Submit, preserving overrides and reconciling a prior push', async () => {
  const harness = createHarness();
  const { data, service, topics } = harness;
  const hold = service.open('c1');
  try {
    topics.get('c1')?.ready.resolve(true);
    await settle();
    topics.get('c1')?.receive(push({ ...envelope(1), type: 'turn.started', payload: turn }));
    data.steer.mockRejectedValueOnce(
      new DaemonRequestError(StatusCode.agentNoRunningTurn, 'ended'),
    );
    const response = deferred<typeof attached>();
    data.submit.mockReturnValueOnce(response.promise);
    service.setText('c1', 'first');
    service.setSettings('c1', { reasoningEffort: 'high' });
    service.send('c1');
    await settle();
    expect(data.steer).toHaveBeenCalledWith('c1', item);
    expect(data.submit).toHaveBeenCalledWith('c1', { ...item, reasoningEffort: 'high' });
    expect(service.conversation('c1')?.pending.size).toBe(1);
    topics
      .get('c1')
      ?.receive(
        push(
          { ...envelope(2), type: 'message.created', payload: message },
          { ...envelope(3), type: 'turn.completed', payload: { ...turn, status: 'failed' } },
        ),
      );
    response.resolve(attached);
    await settle();
    expect(service.conversation('c1')?.pending.size).toBe(0);
    expect(service.conversation('c1')?.turns.get('t1')?.turn.status).toBe('failed');
    expect(service.composer('c1').dirty).toEqual({ reasoningEffort: 'high' });
  } finally {
    hold.dispose();
    harness.dispose();
  }
});

it.each(['snapshot', 'replay'] as const)(
  'reconciles a message that arrived first through %s',
  async (source) => {
    const harness = createHarness();
    const { data, service, topics } = harness;
    const hold = service.open('c1');
    try {
      const topic = topics.get('c1');
      if (source === 'snapshot') {
        data.getConversation.mockResolvedValueOnce({
          ...snapshot,
          lastSeq: 2,
          turns: [{ turn, messages: [message], events: [], interactions: [] }],
        });
      }
      const response = deferred<typeof attached>();
      data.submit.mockReturnValueOnce(response.promise);
      service.setText('c1', 'first');
      service.send('c1');
      topic?.ready.resolve(true);
      await settle();
      if (source === 'replay') {
        data.listEvents.mockResolvedValueOnce({
          lastSeq: 2,
          events: [
            { ...envelope(1), type: 'message.created', payload: message },
            { ...envelope(2), type: 'turn.started', payload: turn },
          ],
        });
        await harness.resync();
        await settle();
      }
      expect(service.conversation('c1')?.pending.size).toBe(1);
      response.resolve(attached);
      await settle();
      expect(service.conversation('c1')?.pending.size).toBe(0);
    } finally {
      hold.dispose();
      harness.dispose();
    }
  },
);

it('retains failed sends, retries with the original content and leaves unresolved blank IDs alone', async () => {
  const harness = createHarness();
  const { data, service, topics } = harness;
  const hold = service.open('c1');
  try {
    topics.get('c1')?.ready.resolve(true);
    await settle();
    data.submit.mockRejectedValueOnce(
      new DaemonRequestError(StatusCode.unavailable, 'disconnected', 'trace'),
    );
    service.setText('c1', 'first');
    service.send('c1');
    await settle();
    const pending = [...(service.conversation('c1')?.pending.values() ?? [])][0];
    expect(pending?.error).toEqual({
      code: StatusCode.unavailable,
      message: 'disconnected',
      traceId: 'trace',
    });
    data.submit.mockResolvedValueOnce({
      ...attached,
      submission: { ...submission, submissionId: '', messageId: '' },
    });
    if (pending) {
      service.resend('c1', { pendingKey: pending.key });
    }
    topics.get('c1')?.receive(
      push(
        { ...envelope(1), type: 'turn.started', payload: turn },
        {
          ...envelope(2),
          type: 'message.created',
          payload: { ...message, submissionId: '', steered: true },
        },
      ),
    );
    await settle();
    expect(data.submit).toHaveBeenLastCalledWith('c1', item);
    expect(service.conversation('c1')?.pending.size).toBe(1);
  } finally {
    hold.dispose();
    harness.dispose();
  }
});

it('keeps dirty settings for queued, removed and steered sends, and retries queue revisions', async () => {
  const harness = createHarness();
  const { data, service, topics } = harness;
  const hold = service.open('c1');
  try {
    topics.get('c1')?.ready.resolve(true);
    await settle();
    service.setText('c1', 'first');
    service.setSettings('c1', { model: 'chosen' });
    const queued = { ...submission, status: 'queued' as const, messageId: undefined };
    const queue = { revision: 1, paused: true, submissionIds: [queued.submissionId] };
    data.submit.mockResolvedValueOnce({ submission: queued, queue });
    service.send('c1');
    await settle();
    expect(service.conversation('c1')?.pending.size).toBe(0);
    expect(service.composer('c1').dirty).toEqual({ model: 'chosen' });

    data.updateQueue
      .mockRejectedValueOnce(new DaemonRequestError(StatusCode.queueRevisionMismatch, 'stale'))
      .mockResolvedValueOnce({ revision: 3, paused: false, submissionIds: [] });
    data.getQueue.mockResolvedValueOnce({
      queue: { ...queue, revision: 2 },
      submissions: [queued],
    });
    service.removeQueued('c1', queued.submissionId);
    await settle();
    expect(data.updateQueue.mock.calls.map(([, , revision]) => revision)).toEqual([1, 2]);
    expect(service.composer('c1').dirty).toEqual({ model: 'chosen' });

    topics.get('c1')?.receive(push({ ...envelope(1), type: 'turn.started', payload: turn }));
    data.steer.mockResolvedValueOnce({ message: { ...message, steered: true, submissionId: '' } });
    service.setText('c1', 'steer');
    service.send('c1');
    await settle();
    expect(data.steer).toHaveBeenCalledWith('c1', { text: 'steer', files: [], paths: [] });
    expect(service.composer('c1').dirty).toEqual({ model: 'chosen' });
    topics.get('c1')?.receive(
      push({
        ...envelope(2),
        type: 'conversation.updated',
        payload: { settings: { model: 'chosen' } },
      }),
    );
    expect(service.composer('c1').dirty).toEqual({});
  } finally {
    hold.dispose();
    harness.dispose();
  }
});

it('resubmits a dispatch failure but never a failed turn with output', async () => {
  const harness = createHarness();
  const { data, service, topics } = harness;
  const hold = service.open('c1');
  try {
    data.submit.mockResolvedValue(attached);
    topics.get('c1')?.ready.resolve(true);
    await settle();
    topics
      .get('c1')
      ?.receive(
        push(
          { ...envelope(1), type: 'message.created', payload: message },
          { ...envelope(2), type: 'turn.completed', payload: { ...turn, status: 'failed' } },
        ),
      );
    service.resend('c1', { turnId: 't1' });
    expect(data.submit).toHaveBeenCalledExactlyOnceWith('c1', item);
    topics.get('c1')?.receive(
      push({
        ...envelope(3, 'item'),
        type: 'item.completed',
        payload: { itemId: 'item', kind: 'command', status: 'failed' },
      }),
    );
    service.resend('c1', { turnId: 't1' });
    await settle();
    expect(data.submit).toHaveBeenCalledTimes(1);
  } finally {
    hold.dispose();
    harness.dispose();
  }
});

it('keeps the draft on creation failure and moves it into the real conversation after confirmation', async () => {
  const harness = createHarness();
  const { service, data, topics } = harness;
  const key = service.createDraft();
  const created: string[][] = [];
  const listener = service.onDidCreateConversation((draft, id) => {
    created.push([draft, id]);
  });
  try {
    await service.chooseDirectory(key);
    service.setText(key, 'first');
    data.createConversation
      .mockRejectedValueOnce(new Error('unavailable'))
      .mockResolvedValueOnce(summary);
    service.send(key);
    await settle();
    expect(service.draft(key)?.error?.message).toBe('unavailable');
    expect(service.composer(key).text).toBe('first');
    data.submit.mockResolvedValueOnce(attached);
    service.send(key);
    await settle();
    expect(data.submit).not.toHaveBeenCalled();
    topics.get('c1')?.ready.resolve(true);
    await settle();
    expect(created).toEqual([[key, 'c1']]);
    expect(service.draft(key)).toBeUndefined();
    expect(data.submit).toHaveBeenCalledExactlyOnceWith('c1', item);
  } finally {
    listener.dispose();
    harness.dispose();
  }
});
