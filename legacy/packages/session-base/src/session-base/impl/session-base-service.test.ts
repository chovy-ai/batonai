import { getService, InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { EmptyDispose } from '@batonai/bedrock/dispose';
import { Emitter } from '@batonai/bedrock/event';
import {
  type Answer,
  IFileDataService,
  type Interaction,
  type SessionComposerDraft,
} from '@batonai/data-service';
import { type DaemonStreamStatus, IDaemonStreamService, IHostFileService } from '@batonai/infra';
import { expect, it, vi } from 'vitest';
import { envelope, turn } from '../../test-support/session-fixture.test';
import { createHarness, deferred } from '../../test-support/session-runtime.test';
import {
  ISessionBaseService,
  type ISessionSource,
  type SessionPush,
} from '../session-base.interface';
import { SessionBaseService } from './session-base-service';

function harness() {
  const status = new Emitter<[DaemonStreamStatus]>();
  const registry = new ServiceRegistry()
    .registerInstance(IDaemonStreamService, {
      _serviceBrand: undefined,
      status: 'connected',
      onDidChangeStatus: status.event,
      start: () => {},
      onResync: () => EmptyDispose,
      subscribe: () => ({ ...EmptyDispose, ready: Promise.resolve(true) }),
      dispose: () => status.dispose(),
    })
    .registerInstance(IFileDataService, {
      _serviceBrand: undefined,
      upload: vi.fn(),
      importFile: vi.fn(),
      fileUrl: vi.fn(),
      readFile: vi.fn(),
      readImage: vi.fn(),
    })
    .registerInstance(IHostFileService, {
      _serviceBrand: undefined,
      chooseDirectory: vi.fn(),
      chooseWorkspaceResource: vi.fn(),
      openDirectoryInEditor: vi.fn(),
      getPathForFile: vi.fn(),
    })
    .register(ISessionBaseService, SessionBaseService);
  const container = new InstantiationService(registry);
  return { container, service: getService(container, ISessionBaseService) };
}
function source() {
  return {
    load: vi.fn().mockResolvedValue({ turns: [], hasOlderTurns: false, lastSeq: 0 }),
    listTurns: vi.fn(),
    listEvents: vi.fn().mockResolvedValue({ events: [], lastSeq: 0 }),
    subscribe: vi.fn<ISessionSource['subscribe']>(() => ({
      ready: Promise.resolve(true),
      dispose: vi.fn(),
    })),
    answerInteraction: vi.fn(),
    describeError: (error: unknown) => ({ message: String(error) }),
  } satisfies ISessionSource;
}
it('shares holds, suspends without losing the model and catches up when reopened', async () => {
  const { container, service } = harness();
  const data = source();
  const first = service.open('a', { source: data });
  const second = service.open('a', { source: source() });
  await service.ready('a');
  const model = service.session('a');
  expect(data.load).toHaveBeenCalledTimes(1);
  expect(data.subscribe).toHaveBeenCalledTimes(1);
  first.dispose();
  expect(data.subscribe.mock.results[0]?.value.dispose).not.toHaveBeenCalled();
  second.dispose();
  expect(data.subscribe.mock.results[0]?.value.dispose).toHaveBeenCalledOnce();
  expect(service.session('a')).toBe(model);
  const third = service.open('a', { source: data });
  await service.ready('a');
  expect(data.load).toHaveBeenCalledTimes(1);
  expect(data.listEvents).toHaveBeenCalled();
  service.destroy('a');
  expect(service.session('a')).toBeUndefined();
  third.dispose();
  container.dispose();
});
it('holds live state until the connection and the missed event read recover', async () => {
  const { service, source, topics, status, data, dispose } = createHarness();
  try {
    const hold = service.open('chat', { source: source('chat') });
    topics.get('chat')?.ready.resolve(true);
    expect(await service.ready('chat')).toBe(true);
    status.fire('disconnected');
    expect(service.session('chat')?.sync.status).toBe('catching_up');
    expect(await service.ready('chat')).toBe(false);
    const replay = deferred<Awaited<ReturnType<ISessionSource['listEvents']>>>();
    data.listEvents.mockReturnValueOnce(replay.promise);
    status.fire('connected');
    expect(service.session('chat')?.sync.status).toBe('catching_up');
    status.fire('disconnected');
    replay.resolve({ events: [], lastSeq: 0 });
    expect(await service.ready('chat')).toBe(false);
    data.listEvents.mockResolvedValueOnce({
      events: [{ ...envelope(1), type: 'turn.started', payload: turn }],
      lastSeq: 1,
    });
    status.fire('connected');
    expect(await service.ready('chat')).toBe(true);
    expect(service.session('chat')?.seq).toBe(1);
    expect(data.getConversation).toHaveBeenCalledOnce();
    expect(data.listEvents).toHaveBeenCalledTimes(2);
    hold.dispose();
  } finally {
    dispose();
  }
});
it('ignores commands for absent capabilities and missing instances', async () => {
  const { container, service } = harness();
  const data = source();
  service.open('a', { source: data });
  await service.ready('a');
  expect(service.send('a', { text: 'test', files: [], paths: [] })).toBe(false);
  service.interrupt('a');
  expect(await service.replaceQueued('a', 's', { text: '', files: [], paths: [] }, 1)).toBe(false);
  expect(await service.readTurnNavigation('a', {})).toBeUndefined();
  service.retry('missing');
  container.dispose();
});

it('keeps two sources independent and fills a push gap before applying later events', async () => {
  const { container, service } = harness();
  const a = source(),
    b = source();
  let receiveA: ((push: SessionPush) => void) | undefined;
  let receiveB: ((push: SessionPush) => void) | undefined;
  a.subscribe.mockImplementation((receive) => {
    receiveA = receive;
    return { ready: Promise.resolve(true), dispose: vi.fn() };
  });
  b.subscribe.mockImplementation((receive) => {
    receiveB = receive;
    return { ready: Promise.resolve(true), dispose: vi.fn() };
  });
  service.open('a', { source: a });
  service.open('b', { source: b });
  await Promise.all([service.ready('a'), service.ready('b')]);
  const event = (seq: number) => ({
    ...envelope(seq),
    type: 'turn.started' as const,
    payload: { ...turn, turnId: `t${seq}`, index: seq },
  });
  a.listEvents.mockResolvedValueOnce({ events: [event(1), event(2)], lastSeq: 2 });
  receiveA?.({ fromSeq: 2, toSeq: 2, events: [event(2)] });
  await service.ready('a');
  expect(a.listEvents).toHaveBeenCalledWith(0, 500, expect.any(AbortSignal));
  expect(service.session('a')?.turnIds).toEqual(['t1', 't2']);
  expect(service.session('b')?.turnIds).toEqual([]);
  receiveB?.({ fromSeq: 1, toSeq: 1, events: [event(1)] });
  expect(service.session('b')?.seq).toBe(1);
  service.destroy('a');
  receiveA?.({ fromSeq: 3, toSeq: 3, events: [event(3)] });
  expect(service.session('a')).toBeUndefined();
  container.dispose();
});
it('does not accept a send or call its endpoint when saving the outbox fails', async () => {
  const { container, service } = harness();
  const submit = vi.fn();
  const writeOutbox = vi.fn(() => {
    throw new Error('disk full');
  });
  service.open('a', { source: { ...source(), sending: { submit, writeOutbox } } });
  await service.ready('a');
  expect(
    service.send('a', { text: 'keep input', files: [], paths: [] }, 'send', 'request', true),
  ).toBe(false);
  expect(submit).not.toHaveBeenCalled();
  expect(service.session('a')?.pending.size).toBe(0);
  expect(service.session('a')?.commandError?.message).toContain('disk full');
  container.dispose();
});
it('retains slot registrations for other mounted views and clears them on destroy', () => {
  const { container, service } = harness();
  service.open('a', { source: source() });
  const slots = {};
  const one = service.registerSlots('a', slots);
  const two = service.registerSlots('a', slots);
  one.dispose();
  expect(service.slots('a')).toBe(slots);
  two.dispose();
  expect(service.slots('a')).not.toBe(slots);
  service.registerSlots('a', slots);
  service.destroy('a');
  expect(service.slots('a')).not.toBe(slots);
  container.dispose();
});

it('does not overwrite an outbox that could not be read', async () => {
  const { container, service } = harness();
  const data = source();
  const writeOutbox = vi.fn();
  const submit = vi.fn();
  service.open('unread', {
    source: {
      ...data,
      sending: {
        submit,
        writeOutbox,
        readOutbox: () => {
          throw new Error('storage unavailable');
        },
      },
    },
  });
  await service.ready('unread');
  expect(
    service.send('unread', { text: 'preserve input', files: [], paths: [] }, 'send', 'new', true),
  ).toBe(false);
  expect(writeOutbox).not.toHaveBeenCalled();
  expect(submit).not.toHaveBeenCalled();
  expect(service.session('unread')?.pending.size).toBe(0);
  expect(service.session('unread')?.commandError?.message).toContain('storage unavailable');
  container.dispose();
});

it('retains composer identity and drafts until the last owner releases it', () => {
  const { container, service } = harness();
  try {
    const drafts = new Map<string, SessionComposerDraft>();
    const store = {
      read: (key: string) => drafts.get(key),
      save: (key: string, value: SessionComposerDraft) => {
        drafts.set(key, value);
      },
      remove: (key: string) => {
        drafts.delete(key);
      },
    };
    const first = service.initComposer('chat', { store }),
      second = service.initComposer('chat', { store });
    const model = service.composer('chat');
    service.setComposerText('chat', 'Review @Alpha');
    service.setComposerMentions('chat', [{ kind: 'agent', id: 'stable-id', name: 'Alpha' }]);
    first.dispose();
    expect(service.composer('chat')).toBe(model);
    second.dispose();
    const restored = service.initComposer('chat', { store });
    expect(service.composer('chat').text).toBe('Review @Alpha');
    expect(service.stageComposer('chat')?.mentions).toEqual([
      { kind: 'agent', id: 'stable-id', name: 'Alpha' },
    ]);
    restored.dispose();
  } finally {
    container.dispose();
  }
});
it('preserves mention identity through queue editing and restoring the original draft', () => {
  const { container, service } = harness();
  try {
    service.initComposer('chat', {});
    service.setComposerText('chat', 'Original');
    expect(
      service.beginComposerQueueEdit('chat', 'queued', 2, {
        text: 'Ask @Reviewer',
        files: [],
        paths: [],
        mentions: [{ kind: 'agent', id: 'reviewer-id', name: 'Reviewer' }],
      }),
    ).toBe(true);
    const draft = service.captureComposer('chat');
    service.releaseComposer('chat');
    service.initComposer('chat', { store: { read: () => draft, save() {}, remove() {} } });
    expect(service.prepareComposerQueueEdit('chat')?.item.mentions).toEqual([
      { kind: 'agent', id: 'reviewer-id', name: 'Reviewer' },
    ]);
    service.finishComposerQueueEdit('chat', true);
    expect(service.composer('chat').text).toBe('Original');
    expect(service.composer('chat').mentions).toBeUndefined();
  } finally {
    container.dispose();
  }
});
it('keeps a quoted selection in its draft and submits it as a Markdown quote', () => {
  const { container, service } = harness();
  try {
    service.initComposer('chat', {});
    service.setComposerText('chat', 'My reply');
    service.setComposerQuote('chat', '  Selected line\nNext line  ');
    const draft = service.captureComposer('chat');
    service.initComposer('other', {});
    expect(service.composer('other').quote).toBeUndefined();
    service.releaseComposer('chat');
    service.initComposer('chat', { store: { read: () => draft, save() {}, remove() {} } });
    expect(service.composer('chat').text).toBe('My reply');
    expect(service.stageComposer('chat')?.text).toBe('> Selected line\n> Next line\n\nMy reply');
    expect(service.composer('chat').quote).toBeUndefined();
  } finally {
    container.dispose();
  }
});

it('retains unfinished uploads across composer holds and retries the same file', async () => {
  const { container, service } = harness();
  const files = getService(container, IFileDataService);
  const file = new File(['image'], 'review.png', { type: 'image/png' });
  const stored = { fileId: 'file-1', name: file.name, mimeType: file.type, size: file.size };
  const failure = deferred<typeof stored>();
  const upload = vi.mocked(files.upload);
  upload.mockReturnValueOnce(failure.promise).mockResolvedValueOnce(stored);
  let saved: SessionComposerDraft | undefined;
  const options = {
    store: {
      read: () => saved,
      save: (_key: string, draft: SessionComposerDraft) => {
        saved = draft;
      },
      remove() {},
    },
  };
  try {
    const first = service.initComposer('chat', options);
    service.addComposerFiles('chat', [file]);
    const [attachment] = service.composer('chat').attachmentList;
    if (!attachment) {
      throw new Error('Expected an uploading attachment');
    }
    first.dispose();
    expect(upload.mock.calls[0]?.[1].signal?.aborted).toBe(false);
    failure.reject(new Error('Connection lost'));
    await Promise.resolve();
    const second = service.initComposer('chat', options);
    expect(service.composer('chat').attachmentList).toMatchObject([
      { key: attachment.key, status: 'error', error: { message: 'Connection lost' } },
    ]);
    expect(service.canSendComposer('chat')).toBe(false);
    service.retryComposerAttachment('chat', attachment.key);
    service.retryComposerAttachment('chat', attachment.key);
    second.dispose();
    await Promise.resolve();
    expect(upload).toHaveBeenCalledTimes(2);
    expect(upload.mock.calls[1]?.[0]).toBe(file);
    expect(saved?.files).toEqual([stored]);
    service.initComposer('chat', options);
    expect(service.canSendComposer('chat')).toBe(true);
    expect(service.composer('chat').attachmentList).toMatchObject([
      { status: 'ready', file: stored },
    ]);
  } finally {
    container.dispose();
  }
});
it('keeps the original composer when moving its persisted draft fails', () => {
  const { container, service } = harness();
  try {
    service.initComposer('old', {
      store: {
        read: () => undefined,
        save(key) {
          if (key === 'new') {
            throw new Error('Storage full');
          }
        },
        remove() {},
      },
    });
    service.setComposerText('old', 'Retain me');
    const model = service.composer('old');
    expect(() => service.moveComposer('old', 'new')).toThrow('Storage full');
    expect(service.composer('old')).toBe(model);
    expect(model.text).toBe('Retain me');
  } finally {
    container.dispose();
  }
});

it('reorders visible messages while preserving hidden wake positions', async () => {
  const { container, service } = harness();
  try {
    const queue = { revision: 2, paused: false, submissionIds: ['a', 'wake', 'b'], hiddenCount: 1 };
    const updateQueue = vi
      .fn()
      .mockResolvedValue({ ...queue, revision: 3, submissionIds: ['b', 'wake', 'a'] });
    service.open('queue', {
      source: {
        ...source(),
        load: async () => ({
          turns: [],
          hasOlderTurns: false,
          lastSeq: 0,
          queue,
          submissions: queue.submissionIds.map((submissionId) => ({
            submissionId,
            status: 'queued',
            createdAt: '2026-11-30T00:00:00Z',
            item: {
              text: submissionId,
              files: [],
              paths: [],
              ...(submissionId === 'wake' ? { kind: 'delegation' as const } : {}),
            },
          })),
        }),
        queue: { getQueue: vi.fn(), updateQueue },
      },
    });
    await service.ready('queue');
    service.moveQueued('queue', 'a', 'b', 2);
    await Promise.resolve();
    expect(updateQueue).toHaveBeenCalledWith(
      { type: 'reorder', submissionIds: ['b', 'wake', 'a'] },
      2,
    );
  } finally {
    container.dispose();
  }
});

it.each(['agent-session:chat', 'delegation:task'])(
  'retains standalone snapshot approvals and retries answers for %s',
  async (key) => {
    const { container, service } = harness();
    const data = source();
    const approval = {
      interactionId: 'standalone',
      turnId: turn.turnId,
      kind: 'approval' as const,
      status: 'pending' as const,
      detached: false,
      createdAt: turn.startedAt,
      request: {
        tool: 'Bash',
        command: 'echo ui-e2e',
        cwd: '',
        paths: [],
        reason: '',
        input: null,
      },
    };
    data.load.mockResolvedValue({
      turns: [{ turn, messages: [], events: [], interactions: [approval] }],
      hasOlderTurns: false,
      lastSeq: 0,
    });
    let receive: ((push: SessionPush) => void) | undefined;
    data.subscribe.mockImplementation((listener) => {
      receive = listener;
      return { ready: Promise.resolve(true), dispose() {} };
    });
    try {
      service.open(key, { source: data });
      await service.ready(key);
      const model = service.session(key);
      expect(model?.items.size).toBe(0);
      expect(model?.pendingApprovalIds).toEqual(['standalone']);
      data.answerInteraction.mockRejectedValueOnce(new Error('temporary failure'));
      service.answer(key, 'standalone', { status: 'approved', scope: 'once' });
      await vi.waitFor(() =>
        expect(model?.interactions.get('standalone')?.error?.message).toContain(
          'temporary failure',
        ),
      );
      expect(model?.pendingApprovalIds).toEqual(['standalone']);
      expect(model?.interactions.get('standalone')?.answering).toBe(false);
      data.answerInteraction.mockResolvedValueOnce(undefined);
      service.answer(key, 'standalone', { status: 'approved', scope: 'once' });
      expect(data.answerInteraction).toHaveBeenLastCalledWith('standalone', {
        status: 'approved',
        scope: 'once',
      });
      expect(model?.interactions.get('standalone')?.answering).toBe(true);
      receive?.({
        fromSeq: 1,
        toSeq: 1,
        events: [
          {
            ...envelope(1),
            type: 'interaction.resolved',
            payload: { ...approval, status: 'approved' },
          },
        ],
      });
      expect(model?.pendingApprovalIds).toEqual([]);
      expect(model?.interactions.get('standalone')?.answering).toBe(false);
    } finally {
      container.dispose();
    }
  },
);

it.each(['conversation:chat', 'agent-session:chat'])(
  'keeps ordinary question progress across route holds and clears it at resolution in %s',
  async (key) => {
    const { container, service } = harness();
    const data = source();
    const question: Interaction = {
      interactionId: 'question',
      turnId: turn.turnId,
      kind: 'question',
      status: 'pending',
      detached: false,
      createdAt: turn.startedAt,
      request: {
        questions: [
          {
            id: 'note',
            header: '',
            text: 'Note?',
            options: [],
            allowOther: true,
            secret: false,
            multiSelect: false,
          },
          {
            id: 'secret',
            header: '',
            text: 'Secret?',
            options: [],
            allowOther: true,
            secret: true,
            multiSelect: false,
          },
        ],
      },
    };
    data.load.mockResolvedValue({
      turns: [{ turn, messages: [], events: [], interactions: [question] }],
      hasOlderTurns: false,
      lastSeq: 0,
    });
    let receive: ((push: SessionPush) => void) | undefined;
    data.subscribe.mockImplementation((listener) => {
      receive = listener;
      return { ready: Promise.resolve(true), dispose() {} };
    });
    try {
      const first = service.open(key, { source: data });
      await service.ready(key);
      const session = service.session(key);
      const entry = session?.interactions.get('question');
      expect(session?.turns.get(turn.turnId)?.rows).toContainEqual({
        type: 'interaction',
        id: 'question',
      });
      const draft = { selected: [], custom: 'a note with a trailing space ' };
      service.setQuestionDraft(key, 'question', 'note', draft);
      service.setQuestionDraft(key, 'question', 'secret', { selected: [], custom: 'ephemeral' });
      service.setQuestionIndex(key, 'question', 1);
      expect(service.send(key, { text: 'normal draft', files: [], paths: [] })).toBe(false);
      first.dispose();
      service.open(key, { source: data });
      await service.ready(key);
      expect(entry?.questionIndex).toBe(1);
      expect(entry?.questionDraft.get('note')).toEqual(draft);
      expect(entry?.questionDraft.has('secret')).toBe(false);
      let reject!: (cause: Error) => void;
      data.answerInteraction.mockImplementationOnce(
        () =>
          new Promise((_, rejectResponse) => {
            reject = rejectResponse;
          }),
      );
      service.answer(key, 'question', { status: 'cancelled' });
      service.answer(key, 'question', { status: 'cancelled' });
      expect(data.answerInteraction).toHaveBeenCalledTimes(1);
      receive?.({
        fromSeq: 1,
        toSeq: 1,
        events: [
          {
            ...envelope(1),
            type: 'interaction.resolved',
            payload: { ...question, status: 'answered' },
          },
        ],
      });
      reject(new Error('RPC reply arrived after the resolution push'));
      await Promise.resolve();
      expect(entry?.error).toBeUndefined();
      expect(entry?.questionDraft.size).toBe(0);
      expect(session?.activeQuestionId).toBeUndefined();
    } finally {
      container.dispose();
    }
  },
);

it('only opens a detached question on explicit selection and never asks again for its secret', async () => {
  const { container, service } = harness();
  const data = source();
  const requestedQuestion = {
    id: 'note',
    header: '',
    text: 'Note?',
    options: [],
    allowOther: true,
    secret: false,
    multiSelect: false,
  };
  const question: Interaction = {
    interactionId: 'note',
    turnId: turn.turnId,
    kind: 'question',
    status: 'pending',
    detached: true,
    createdAt: turn.startedAt,
    request: { questions: [requestedQuestion] },
  };
  const secret: Interaction = {
    ...question,
    interactionId: 'secret',
    request: { questions: [{ ...requestedQuestion, id: 'secret', secret: true }] },
  };
  data.load.mockResolvedValue({
    lastSeq: 0,
    hasOlderTurns: false,
    turns: [{ turn, messages: [], events: [], interactions: [secret, question] }],
  });
  try {
    service.open('chat', { source: data });
    await service.ready('chat');
    const session = service.session('chat');
    expect(session?.activeQuestionId).toBeUndefined();
    expect(session?.pendingQuestionIds).toEqual(['note']);
    service.selectQuestion('chat', 'secret');
    service.answer('chat', 'secret', { status: 'answered', answers: { secret: ['fixture'] } });
    expect(session?.activeQuestionId).toBeUndefined();
    expect(data.answerInteraction).not.toHaveBeenCalled();
    service.selectQuestion('chat', 'note');
    expect(session?.activeQuestionId).toBe('note');
    const answer: Answer = { status: 'answered', answers: { note: ['ordinary note'] } };
    service.answer('chat', 'note', answer);
    expect(data.answerInteraction).toHaveBeenCalledWith('note', answer);
  } finally {
    container.dispose();
  }
});
