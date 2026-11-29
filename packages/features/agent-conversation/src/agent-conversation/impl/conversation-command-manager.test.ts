import type { ConversationDraftRecord, Message, Submission } from '@batonai/data-service';
import { DaemonRequestError, StatusCode } from '@batonai/infra';
import { autorun } from 'mobx';
import { expect, it, vi } from 'vitest';
import {
  createHarness,
  deferred,
  envelope,
  instant,
  push,
  sessionCommands,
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

it('uses the submission receipt to display a committed message once before the RPC returns', async () => {
  const harness = createHarness();
  const { service, data, topics } = harness;
  const hold = service.open('c1');
  const request = deferred<typeof attached>();
  try {
    topics.get('c1')?.ready.resolve(true);
    await settle();
    data.submit.mockReturnValueOnce(request.promise);
    service.setText('c1', 'first');
    service.send('c1');
    const clientRequestId = data.submit.mock.calls[0]?.[2];
    expect(clientRequestId).toEqual(expect.any(String));
    topics.get('c1')?.receive(
      push(
        { ...envelope(1), type: 'message.created', payload: message },
        {
          ...envelope(2),
          type: 'submission.updated',
          payload: { ...submission, clientRequestId },
        },
      ),
    );
    expect(service.session('c1')?.pending.size).toBe(0);
    expect(service.session('c1')?.messages.has(message.messageId)).toBe(true);
    request.reject(new Error('Response lost'));
    await settle();
    expect(service.session('c1')?.pending.size).toBe(0);
  } finally {
    hold.dispose();
    harness.dispose();
  }
});

it('refreshes stale queue actions without replaying them and preserves both drafts during an in-place edit', async () => {
  const harness = createHarness();
  const { service, data, topics } = harness;
  const hold = service.open('c1');
  const queued = { ...submission, status: 'queued' as const, item: { ...item, model: 'fixture' } };
  const next = { ...queued, submissionId: 'next' };
  const queue = {
    revision: 4,
    paused: true,
    submissionIds: [queued.submissionId, next.submissionId],
  };
  const stale = new DaemonRequestError(StatusCode.agentQueueRevisionMismatch, 'queue changed');
  try {
    data.getConversation.mockResolvedValueOnce({
      ...snapshot,
      queue,
      submissions: [queued, next],
    });
    topics.get('c1')?.ready.resolve(true);
    await settle();
    service.setText('c1', 'draft');
    data.updateQueue.mockRejectedValueOnce(stale);
    data.getQueue.mockResolvedValueOnce({
      queue: { ...queue, revision: 5 },
      submissions: [queued, next],
    });
    sessionCommands(service).moveQueued(
      `conversation:${'c1'}`,
      queued.submissionId,
      next.submissionId,
      4,
    );
    await settle();
    expect(data.updateQueue).toHaveBeenCalledExactlyOnceWith(
      'c1',
      { type: 'reorder', submissionIds: [next.submissionId, queued.submissionId] },
      4,
    );
    expect(service.session('c1')?.queue.revision).toBe(5);
    data.updateQueue.mockRejectedValueOnce(stale);
    data.getQueue.mockResolvedValueOnce({
      queue: { ...queue, revision: 6 },
      submissions: [queued, next],
    });
    await expect(service.editQueued('c1', queued.submissionId, 5)).resolves.toBe(true);
    expect(data.updateQueue).toHaveBeenCalledTimes(1);
    expect(service.session('c1')?.queue.submissionIds).toEqual(queue.submissionIds);
    service.setText('c1', 'edited');
    service.send('c1');
    await settle();
    expect(service.composer('c1').text).toBe('edited');
    expect(data.updateQueue).toHaveBeenCalledTimes(2);
    expect(service.session('c1')?.submissions.get(queued.submissionId)?.item.text).toBe('first');
    service.cancelQueuedEdit('c1');
    expect(service.composer('c1').text).toBe('draft');
    data.updateQueue.mockResolvedValueOnce({
      ...queue,
      revision: 7,
    });
    await expect(service.editQueued('c1', queued.submissionId, 6)).resolves.toBe(true);
    expect(service.composer('c1')).toMatchObject({
      text: 'first',
      settings: { model: 'fixture' },
    });
    service.setText('c1', 'saved edit');
    service.send('c1', 'steer');
    await settle();
    expect(data.updateQueue).toHaveBeenLastCalledWith(
      'c1',
      {
        type: 'replace',
        submissionId: queued.submissionId,
        item: { ...item, text: 'saved edit', model: 'fixture', permissionMode: undefined },
      },
      6,
    );
    expect(data.submit).not.toHaveBeenCalled();
    expect(data.steer).not.toHaveBeenCalled();
    expect(service.session('c1')?.queue.submissionIds).toEqual(queue.submissionIds);
    expect(service.session('c1')?.submissions.get(queued.submissionId)?.item.text).toBe(
      'saved edit',
    );
    expect(service.composer('c1').text).toBe('draft');
    expect(service.composer('c1').queueEdit).toBeUndefined();
  } finally {
    hold.dispose();
    harness.dispose();
  }
});

it.each(['queued', 'attached'] as const)(
  'does not overwrite a newer %s submission when an edit response arrives late',
  async (status) => {
    const harness = createHarness();
    const { service, data, topics } = harness;
    const hold = service.open('c1');
    const queued = { ...submission, status: 'queued' as const };
    const queue = { revision: 4, paused: true, submissionIds: [queued.submissionId] };
    const request = deferred<typeof queue>();
    try {
      data.getConversation.mockResolvedValueOnce({ ...snapshot, queue, submissions: [queued] });
      topics.get('c1')?.ready.resolve(true);
      await settle();
      service.setText('c1', 'original draft');
      await service.editQueued('c1', queued.submissionId, 4);
      service.setText('c1', 'first replacement');
      data.updateQueue.mockReturnValueOnce(request.promise);
      service.send('c1');
      const newer = { ...queued, status, item: { ...item, text: 'newer authoritative content' } };
      const nextQueue = {
        ...queue,
        revision: 6,
        submissionIds: status === 'queued' ? queue.submissionIds : [],
      };
      topics
        .get('c1')
        ?.receive(
          push(
            { ...envelope(1), type: 'submission.updated', payload: newer },
            { ...envelope(2), type: 'queue.updated', payload: nextQueue },
          ),
        );
      request.resolve({ ...queue, revision: 5 });
      await settle();
      expect(service.session('c1')?.submissions.get(queued.submissionId)).toMatchObject(newer);
      expect(service.session('c1')?.queue).toMatchObject(nextQueue);
      expect(service.composer('c1').text).toBe('original draft');
      expect(service.composer('c1').queueEdit).toBeUndefined();
    } finally {
      hold.dispose();
      harness.dispose();
    }
  },
);

it('submits the selected quote with the message while keeping quote-only drafts unsendable', async () => {
  const harness = createHarness();
  const { service, data, topics } = harness;
  const hold = service.open('c1');
  const observed: (string | undefined)[] = [];
  const observeQuote = autorun(() => {
    observed.push(service.composer('c1').quote);
  });
  try {
    topics.get('c1')?.ready.resolve(true);
    await settle();
    data.submit.mockResolvedValueOnce(attached);
    service.setQuote('c1', 'first line\nsecond line');
    expect(service.canSend('c1')).toBe(false);
    service.setText('c1', 'explain');
    expect(service.composer('c1').text).toBe('explain');
    service.send('c1');
    await settle();
    expect(data.submit).toHaveBeenCalledExactlyOnceWith(
      'c1',
      {
        ...item,
        text: '> first line\n> second line\n\nexplain',
      },
      expect.any(String),
    );
    expect(service.composer('c1').quote).toBeUndefined();
    expect(observed).toEqual([undefined, 'first line\nsecond line', undefined]);
  } finally {
    observeQuote();
    hold.dispose();
    harness.dispose();
  }
});

it('switches the draft provider with the model while keeping the existing conversation provider', async () => {
  const harness = createHarness([
    { provider: 'claude', available: true, version: 'fixture', command: '' },
    { provider: 'codex', available: true, version: 'fixture', command: '' },
  ]);
  const { service, topics } = harness;
  const hold = service.open('c1');
  try {
    service.loadProviders();
    await settle();
    const key = service.createDraft();
    expect(service.draft(key)?.provider).toBe('claude');
    service.setText(key, 'keep the draft');
    service.setSettings(key, { serviceTier: 'fast' });
    service.selectModel(key, 'codex', 'model-a', 'high');
    expect(service.draft(key)?.provider).toBe('codex');
    expect(service.composer(key)).toMatchObject({
      text: 'keep the draft',
      settings: { model: 'model-a', reasoningEffort: 'high', serviceTier: '' },
    });

    topics.get('c1')?.ready.resolve(true);
    await settle();
    service.selectModel('c1', 'claude', 'model-b', 'low');
    expect(service.composer('c1').settings).toEqual(snapshot.settings);
  } finally {
    hold.dispose();
    harness.dispose();
  }
});

it('restores each provider’s model settings when the draft provider changes', async () => {
  const harness = createHarness([
    { provider: 'claude', available: true, version: 'fixture', command: '' },
    { provider: 'codex', available: true, version: 'fixture', command: '' },
  ]);
  const { service } = harness;
  try {
    service.loadProviders();
    await settle();
    const key = service.createDraft();
    service.setText(key, '保留草稿');
    service.selectModel(key, 'claude', 'claude-model', 'medium');
    expect(service.selectDraftProvider(key, 'codex')).toBe(true);
    service.selectModel(key, 'codex', 'codex-model', 'high');
    expect(service.selectDraftProvider(key, 'claude')).toBe(true);
    expect(service.composer(key)).toMatchObject({
      text: '保留草稿',
      settings: { model: 'claude-model', reasoningEffort: 'medium' },
    });
    expect(service.selectDraftProvider(key, 'codex')).toBe(true);
    expect(service.composer(key).settings).toMatchObject({
      model: 'codex-model',
      reasoningEffort: 'high',
    });
  } finally {
    harness.dispose();
  }
});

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
    service.send('c1', 'steer');
    await settle();
    expect(data.steer).toHaveBeenCalledWith('c1', item);
    expect(data.submit).toHaveBeenCalledWith(
      'c1',
      { ...item, reasoningEffort: 'high' },
      expect.any(String),
    );
    expect(service.session('c1')?.pending.size).toBe(1);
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
    expect(service.session('c1')?.pending.size).toBe(0);
    expect(service.session('c1')?.turns.get('t1')?.turn.status).toBe('failed');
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
        topic?.receive(push({ ...envelope(2), type: 'turn.started', payload: turn }));
        await settle();
      }
      expect(service.session('c1')?.pending.size).toBe(1);
      response.resolve(attached);
      await settle();
      expect(service.session('c1')?.pending.size).toBe(0);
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
      new DaemonRequestError(StatusCode.invalidSubmitItem, 'invalid input', 'trace'),
    );
    service.setText('c1', 'first');
    service.send('c1');
    await settle();
    const pending = [...(service.session('c1')?.pending.values() ?? [])][0];
    expect(pending?.error).toEqual({
      code: StatusCode.invalidSubmitItem,
      message: '消息内容无效。请检查后重试。',
      traceId: 'trace',
    });
    data.submit.mockResolvedValueOnce({
      ...attached,
      submission: { ...submission, submissionId: '', messageId: '' },
    });
    if (pending) {
      sessionCommands(service).resend(`conversation:${'c1'}`, { pendingKey: pending.key });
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
    expect(data.submit).toHaveBeenLastCalledWith('c1', item, pending?.key);
    expect(data.submit).toHaveBeenCalledTimes(2);
    expect(service.session('c1')?.pending.size).toBe(1);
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
    expect(service.session('c1')?.pending.size).toBe(0);
    expect(service.composer('c1').dirty).toEqual({ model: 'chosen' });

    data.updateQueue
      .mockRejectedValueOnce(new DaemonRequestError(StatusCode.agentQueueRevisionMismatch, 'stale'))
      .mockResolvedValueOnce({ revision: 3, paused: false, submissionIds: [] });
    data.getQueue.mockResolvedValueOnce({
      queue: { ...queue, revision: 2 },
      submissions: [queued],
    });
    sessionCommands(service).removeQueued(`conversation:${'c1'}`, queued.submissionId);
    await settle();
    expect(data.updateQueue.mock.calls.map(([, , revision]) => revision)).toEqual([1, 2]);
    expect(service.composer('c1').dirty).toEqual({ model: 'chosen' });

    topics.get('c1')?.receive(push({ ...envelope(1), type: 'turn.started', payload: turn }));
    data.steer.mockResolvedValueOnce({ message: { ...message, steered: true, submissionId: '' } });
    service.setText('c1', 'steer');
    service.send('c1', 'steer');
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

it('persists the selected project directory and uses it for the first submission', async () => {
  const stored = new Map<string, ConversationDraftRecord>();
  const { service, data, dispose } = createHarness([], stored);
  try {
    const key = service.createDraft('/previous');
    service.setText(key, '保留草稿');
    service.setDraftDirectory(key, '/project');
    expect(stored.get(key)?.newConversation?.cwd).toBe('/project');
    expect(service.composer(key).text).toBe('保留草稿');
    data.createConversation.mockRejectedValueOnce(new Error('fixture stops at creation'));
    service.send(key);
    await settle();
    expect(data.createConversation).toHaveBeenCalledWith(
      expect.objectContaining({ cwd: '/project' }),
    );
  } finally {
    dispose();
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
      .mockRejectedValueOnce(new DaemonRequestError(StatusCode.invalidArgument, 'invalid cwd'))
      .mockResolvedValueOnce(summary);
    service.send(key);
    await settle();
    expect(service.draft(key)?.error?.message).toBe('无法完成请求。请重试。');
    expect(service.composer(key).text).toBe('first');
    data.submit.mockResolvedValueOnce(attached);
    service.send(key);
    await settle();
    expect(data.submit).not.toHaveBeenCalled();
    topics.get('c1')?.ready.resolve(true);
    await settle();
    expect(created).toEqual([[key, 'c1']]);
    expect(service.draft(key)).toBeUndefined();
    expect(data.submit).toHaveBeenCalledExactlyOnceWith('c1', item, expect.any(String));
  } finally {
    listener.dispose();
    harness.dispose();
  }
});

it('releases a closed draft after an in-flight creation fails', async () => {
  const harness = createHarness();
  const { service, data } = harness;
  const request = deferred<typeof summary>();
  const key = service.createDraft();
  try {
    data.createConversation.mockReturnValueOnce(request.promise);
    service.setText(key, 'first');
    service.send(key);
    service.discardDraft(key);
    expect(service.draft(key)?.creating).toBe(true);
    request.reject(new Error('Could not create the conversation'));
    await settle();
    expect(service.draft(key)).toBeUndefined();
    expect(service.canSend(key)).toBe(false);
  } finally {
    harness.dispose();
  }
});

it('retries creation with the original directory, settings and client identity', async () => {
  const harness = createHarness();
  const { service, data, topics } = harness;
  const key = service.createDraft('/chosen');
  try {
    service.setText(key, 'first');
    data.createConversation.mockRejectedValueOnce(new Error('Response lost'));
    service.send(key);
    await settle();
    expect(service.draft(key)).toMatchObject({ uncertain: true, firstText: 'first' });
    expect(service.canSend(key)).toBe(true);
    data.submit.mockResolvedValueOnce(attached);
    service.send(key);
    await settle();
    topics.get('c1')?.ready.resolve(true);
    await settle();
    expect(data.createConversation).toHaveBeenCalledTimes(2);
    expect(data.createConversation.mock.calls[1]).toEqual(data.createConversation.mock.calls[0]);
    const requestId = data.createConversation.mock.calls[0]?.[0].clientRequestId;
    expect(requestId).toEqual(expect.any(String));
    expect(data.submit).toHaveBeenCalledExactlyOnceWith('c1', item, requestId);
  } finally {
    harness.dispose();
  }
});

it('reuses a confirmed conversation after the first snapshot fails and leaves the formal input intact', async () => {
  const harness = createHarness();
  const { service, data, topics } = harness;
  const key = service.createDraft();
  const formal = service.open('c1');
  try {
    data.getConversation.mockRejectedValueOnce(new Error('Snapshot unavailable'));
    service.setText('c1', 'other tab');
    service.setText(key, 'first');
    service.send(key);
    await settle();
    topics.get('c1')?.ready.resolve(true);
    await settle();
    expect(service.draft(key)).toMatchObject({ conversationId: 'c1', firstText: 'first' });
    expect(data.submit).not.toHaveBeenCalled();

    data.submit.mockResolvedValueOnce(attached);
    service.send(key);
    await settle();
    expect(data.createConversation).toHaveBeenCalledTimes(1);
    expect(service.draft(key)).toBeUndefined();
    expect(data.submit).toHaveBeenCalledExactlyOnceWith('c1', item, expect.any(String));
    expect(service.composer('c1').text).toBe('other tab');
  } finally {
    formal.dispose();
    harness.dispose();
  }
});

it('retries an unconfirmed send beyond eviction with the original identity', async () => {
  const harness = createHarness();
  const { service, data, topics } = harness;
  const hold = service.open('c1');
  try {
    topics.get('c1')?.ready.resolve(true);
    await settle();
    const request = deferred<typeof attached>();
    data.submit.mockReturnValueOnce(request.promise);
    service.setText('c1', 'first');
    service.send('c1');
    hold.dispose();
    expect(topics.has('c1')).toBe(true);
    request.reject(new Error('Response lost'));
    await settle();
    expect(topics.has('c1')).toBe(false);
    for (let index = 0; index < 21; index++) {
      service.open(`inactive-${index}`).dispose();
    }
    expect(service.session('c1')).toBeUndefined();
    const reopened = service.open('c1');
    const pending = [...(service.session('c1')?.pending.values() ?? [])][0];
    expect(pending).toMatchObject({ status: 'uncertain', content: item });
    if (pending) {
      data.submit.mockResolvedValueOnce(attached);
      sessionCommands(service).resend(`conversation:${'c1'}`, { pendingKey: pending.key });
    }
    await settle();
    expect(data.submit).toHaveBeenCalledTimes(2);
    expect(data.submit.mock.calls[1]).toEqual(data.submit.mock.calls[0]);
    reopened.dispose();
  } finally {
    hold.dispose();
    harness.dispose();
  }
});

it('preserves the editor and quote when the atomic move into the session outbox fails', async () => {
  const stored = new Map<string, ConversationDraftRecord>();
  const harness = createHarness([], stored);
  const { service, data, topics } = harness;
  const hold = service.open('c1');
  try {
    topics.get('c1')?.ready.resolve(true);
    await settle();
    service.setText('c1', 'keep this input');
    service.setQuote('c1', 'keep this quote');
    const before = stored.get('c1');
    const save = vi.spyOn(stored, 'set').mockImplementationOnce(() => {
      throw new Error('outbox storage unavailable');
    });
    service.send('c1');
    await settle();
    expect(data.submit).not.toHaveBeenCalled();
    expect(service.composer('c1')).toMatchObject({
      text: 'keep this input',
      quote: 'keep this quote',
      draftError: { message: 'outbox storage unavailable' },
    });
    expect(stored.get('c1')).toBe(before);
    expect(service.session('c1')?.pending.size).toBe(0);
    save.mockRestore();
  } finally {
    hold.dispose();
    harness.dispose();
  }
});

it('does not restore an acknowledged outbox item after its submission event precedes a lost response', async () => {
  const stored = new Map<string, ConversationDraftRecord>();
  const harness = createHarness([], stored);
  const { service, data, topics } = harness;
  const hold = service.open('c1');
  const response = deferred<typeof attached>();
  try {
    topics.get('c1')?.ready.resolve(true);
    await settle();
    data.submit.mockReturnValueOnce(response.promise);
    service.setText('c1', 'first');
    service.send('c1');
    const clientRequestId = data.submit.mock.calls[0]?.[2];
    topics.get('c1')?.receive(
      push(
        { ...envelope(1), type: 'message.created', payload: message },
        {
          ...envelope(2),
          type: 'submission.updated',
          payload: { ...submission, clientRequestId },
        },
      ),
    );
    response.reject(new Error('response lost'));
    await settle();
    expect(stored.get('c1')?.pending).toEqual([]);
    expect(service.session('c1')?.pending.size).toBe(0);
  } finally {
    hold.dispose();
    harness.dispose();
  }
});

it('retains an in-flight send while closed conversations exceed the retention limit', async () => {
  const harness = createHarness();
  const { service, topics, data } = harness;
  const receipt = deferred<typeof attached>();
  data.submit.mockReturnValueOnce(receipt.promise);
  const first = service.open('c1');
  try {
    topics.get('c1')?.ready.resolve(true);
    await settle();
    service.setText('c1', 'first');
    service.send('c1');
    const model = service.session('c1');
    first.dispose();
    for (let index = 0; index < 21; index++) {
      const id = `retained-${index}`;
      const hold = service.open(id);
      topics.get(id)?.ready.resolve(true);
      await settle();
      hold.dispose();
    }
    expect(service.session('c1')).toBe(model);
    expect(model?.pending.size).toBe(1);
    topics.get('c1')?.receive(push({ ...envelope(1), type: 'message.created', payload: message }));
    receipt.resolve(attached);
    await settle();
    expect(model?.pending.size).toBe(0);
  } finally {
    first.dispose();
    harness.dispose();
  }
});
