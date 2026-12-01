import type { Message, Submission } from '@batonai/data-service';
import { DaemonRequestError, StatusCode } from '@batonai/infra';
import { expect, it, vi } from 'vitest';
import {
  createHarness,
  deferred,
  envelope,
  instant,
  push,
  settle,
  snapshot,
  turn,
} from '../../test-support/session-runtime.test';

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

it('resubmits a dispatch failure but never a failed turn with output', async () => {
  const harness = createHarness();
  const { data, service, topics } = harness;
  const hold = service.open('c1', { source: harness.source('c1') });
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
    expect(data.submit).toHaveBeenCalledExactlyOnceWith('c1', item, expect.any(String));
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

it('routes concurrent commands only to their own source and model', async () => {
  const harness = createHarness();
  const { service, data, topics } = harness;
  const first = service.open('first', { source: harness.source('first') });
  const second = service.open('second', { source: harness.source('second') });
  try {
    topics.get('first')?.ready.resolve(true);
    topics.get('second')?.ready.resolve(true);
    await settle();
    const pending = new Promise<never>(() => {});
    data.submit.mockReturnValue(pending);
    expect(service.send('first', item, 'send', 'first-request')).toBe(true);
    expect(service.send('second', { ...item, text: 'second' }, 'send', 'second-request')).toBe(
      true,
    );
    expect(data.submit).toHaveBeenNthCalledWith(1, 'first', item, 'first-request');
    expect(data.submit).toHaveBeenNthCalledWith(
      2,
      'second',
      { ...item, text: 'second' },
      'second-request',
    );
    expect([...(service.session('first')?.pending.keys() ?? [])]).toEqual(['first-request']);
    expect([...(service.session('second')?.pending.keys() ?? [])]).toEqual(['second-request']);
  } finally {
    first.dispose();
    second.dispose();
    harness.dispose();
  }
});

it('keeps both drafts when a queue item is consumed during a failed save', async () => {
  const harness = createHarness();
  const { data, service, topics } = harness;
  const queued = { ...submission, status: 'queued' as const, messageId: undefined };
  const queue = { revision: 3, paused: false, submissionIds: [queued.submissionId] };
  data.getConversation.mockResolvedValue({ ...snapshot, queue, submissions: [queued] });
  const pending = deferred<typeof queue>();
  const updateQueue = vi.fn().mockReturnValue(pending.promise);
  const hold = service.open('c1', {
    source: {
      ...harness.source('c1'),
      queue: {
        updateQueue,
        getQueue: async () => ({
          queue: { ...queue, revision: 4, submissionIds: [] },
          submissions: [],
        }),
      },
    },
  });
  try {
    topics.get('c1')?.ready.resolve(true);
    await settle();
    service.setComposerText('c1', 'original draft');
    service.setComposerQuote('c1', 'original quote');
    expect(await service.editLatestQueued('c1')).toBe(true);
    service.setComposerText('c1', 'new queued text');
    topics.get('c1')?.receive(
      push(
        { ...envelope(1), type: 'turn.started', payload: turn },
        {
          ...envelope(2, 'reply'),
          type: 'item.completed',
          payload: {
            itemId: 'reply',
            status: 'completed',
            kind: 'assistant_text',
            text: 'New reply',
          },
        },
      ),
    );
    expect(service.session('c1')?.items.get('reply')?.text).toBe('New reply');
    expect(service.composer('c1')).toMatchObject({
      text: 'new queued text',
      queueEdit: { submissionId: queued.submissionId },
    });
    const save = service.submitComposer('c1');
    await service.submitComposer('c1');
    expect(updateQueue).toHaveBeenCalledOnce();
    expect(service.cancelComposerQueueEdit('c1')).toBe(false);
    pending.reject(new DaemonRequestError(StatusCode.agentQueueRevisionMismatch, 'queue changed'));
    await save;
    expect(service.composerAvailability('c1')).toMatchObject({
      queueEditIssue: 'gone',
      canSave: false,
    });
    expect(service.composer('c1').text).toBe('new queued text');
    expect(service.cancelComposerQueueEdit('c1')).toBe(true);
    expect(service.composer('c1')).toMatchObject({
      text: 'original draft',
      quote: 'original quote',
    });
    expect(data.submit).not.toHaveBeenCalled();
  } finally {
    hold.dispose();
    harness.dispose();
  }
});

it('confirms an unacknowledged replacement from its queue projection without resending', async () => {
  const harness = createHarness();
  const { data, service, topics } = harness;
  const queued = { ...submission, status: 'queued' as const };
  const queue = { revision: 3, paused: true, submissionIds: [queued.submissionId] };
  const modified = { ...queued, item: { ...item, text: 'updated' } };
  data.getConversation.mockResolvedValue({ ...snapshot, queue, submissions: [queued] });
  const updateQueue = vi.fn().mockRejectedValue(new Error('response lost'));
  const hold = service.open('c1', {
    source: {
      ...harness.source('c1'),
      queue: {
        updateQueue,
        getQueue: async () => ({ queue: { ...queue, revision: 4 }, submissions: [modified] }),
      },
    },
  });
  try {
    topics.get('c1')?.ready.resolve(true);
    await settle();
    service.setComposerText('c1', 'original draft');
    expect(await service.editQueued('c1', queued.submissionId, 3)).toBe(true);
    service.setComposerText('c1', 'updated');
    await service.submitComposer('c1');
    expect(service.composer('c1').text).toBe('original draft');
    expect(service.session('c1')?.submissions.get(queued.submissionId)).toEqual(modified);
    expect(updateQueue).toHaveBeenCalledOnce();
  } finally {
    hold.dispose();
    harness.dispose();
  }
});

it('keeps the queue paused until the observed stop completes', async () => {
  const harness = createHarness();
  const { data, service, topics } = harness;
  const queue = { revision: 1, paused: true, submissionIds: [] };
  data.getConversation.mockResolvedValue({
    ...snapshot,
    queue,
    turns: [{ turn, events: [], messages: [], interactions: [] }],
  });
  const interruptTurn = vi.fn().mockResolvedValue(undefined);
  const updateQueue = vi.fn().mockResolvedValue({ ...queue, paused: false, revision: 2 });
  const hold = service.open('c1', {
    source: {
      ...harness.source('c1'),
      interrupting: { interruptTurn },
      queue: {
        updateQueue,
        getQueue: async () => ({ queue, submissions: [] }),
      },
    },
  });
  try {
    topics.get('c1')?.ready.resolve(true);
    expect(await service.ready('c1')).toBe(true);
    service.interrupt('c1', turn.turnId);
    service.interrupt('c1', turn.turnId);
    await settle();
    service.resumeQueue('c1');
    expect(interruptTurn).toHaveBeenCalledExactlyOnceWith(turn.turnId);
    expect(updateQueue).not.toHaveBeenCalled();
    topics.get('c1')?.receive(
      push({
        ...envelope(1),
        type: 'turn.completed',
        payload: { ...turn, status: 'interrupted' },
      }),
    );
    await settle();
    expect(service.session('c1')?.stoppingTurnId).toBeUndefined();
    service.resumeQueue('c1');
    expect(updateQueue).toHaveBeenCalledExactlyOnceWith({ type: 'resume' }, queue.revision);
  } finally {
    hold.dispose();
    harness.dispose();
  }
});
