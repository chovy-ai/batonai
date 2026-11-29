import type { Message, Submission } from '@batonai/data-service';
import { expect, it } from 'vitest';
import {
  createHarness,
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
