import type { ConversationEvent } from '@batonai/data-service';
import { StatusCode } from '@batonai/infra';
import { autorun, runInAction } from 'mobx';
import { expect, it, vi } from 'vitest';
import { envelope, instant, turn } from '../../test-support/conversation-fixture.test';
import { applyEvent, applyTurnContent } from './apply-event';
import { ConversationModel } from './conversation-model';
import { TurnModel } from './turn-model';

const baseItem = { itemId: 'i1', kind: 'assistant_text', status: 'in_progress', text: '' } as const;

function write(model: ConversationModel, ...events: ConversationEvent[]) {
  runInAction(() => {
    for (const event of events) {
      applyEvent(model, event);
    }
  });
}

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
] as const)('displays feedback for a $status turn with code $code', ({ status, code, message }) => {
  const model = new ConversationModel();
  write(
    model,
    { ...envelope(1), type: 'turn.started', payload: turn },
    {
      ...envelope(2),
      type: 'turn.completed',
      payload: { ...turn, status, reason: { code, msg: 'provider diagnostics' } },
    },
  );
  expect(model.turns.get('t1')?.errorMessage).toBe(message);
});

it('keeps item deltas and sparse updates ordered, and accepts final-only history', () => {
  const model = new ConversationModel();
  write(
    model,
    { ...envelope(1), type: 'turn.started', payload: turn },
    { ...envelope(2, 'i1'), type: 'item.started', payload: baseItem },
    { ...envelope(3, 'i1'), type: 'item.delta', payload: { field: 'text', text: 'streamed' } },
    { ...envelope(4, 'i1'), type: 'item.updated', payload: { elapsedMs: 1200 } },
    { ...envelope(3, 'i1'), type: 'item.delta', payload: { field: 'text', text: 'duplicate' } },
  );
  expect(model.items.get('i1')).toMatchObject({
    text: 'streamed',
    data: { elapsedMs: 1200 },
    lastSeq: 4,
  });
  write(model, {
    ...envelope(5, 'i1'),
    type: 'item.completed',
    payload: { ...baseItem, text: 'final', status: 'completed' },
  });
  expect(model.items.get('i1')).toMatchObject({ text: 'final', data: {}, firstSeq: 2 });
  expect(model.items.get('i1')?.data).not.toHaveProperty('elapsedMs');

  const history = new ConversationModel();
  runInAction(() =>
    applyTurnContent(history, {
      turn: { ...turn, status: 'completed' },
      interactions: [],
      messages: [
        {
          messageId: 'assistant',
          turnId: 't1',
          role: 'assistant',
          submissionId: '',
          text: 'final',
          files: [],
          paths: [],
          steered: false,
          createdAt: instant,
        },
      ],
      events: [
        {
          ...envelope(5, 'i1'),
          firstSeq: 2,
          final: true,
          type: 'item.completed',
          payload: { ...baseItem, text: 'final', status: 'completed' },
        },
      ],
    }),
  );
  expect(history.turns.get('t1')?.rows).toEqual([
    { type: 'assistant_text', id: 'i1', reasoningIds: [] },
  ]);
  expect(history.turns.get('t1')?.finalItemId).toBe('i1');
  expect(history.turns.get('t1')?.workCollapsed).toBe(true);
});

it('keeps current detached interactions, replaces them on resolution and rejects stale queue revisions', () => {
  const model = new ConversationModel();
  const interaction = {
    interactionId: 'q1',
    turnId: 't1',
    kind: 'approval',
    status: 'pending',
    request: { tool: 'Bash', command: '', cwd: '', paths: [], reason: '', input: null },
    createdAt: instant,
    detached: true,
  } as const;
  runInAction(() =>
    applyTurnContent(model, {
      turn,
      interactions: [{ ...interaction, request: { ...interaction.request, paths: [] } }],
      messages: [],
      events: [],
    }),
  );
  write(
    model,
    {
      ...envelope(1),
      type: 'interaction.requested',
      payload: { ...interaction, request: { ...interaction.request, paths: [] }, detached: false },
    },
    {
      ...envelope(2),
      type: 'queue.updated',
      payload: { revision: 2, paused: true, submissionIds: ['s1'] },
    },
    {
      ...envelope(3),
      type: 'queue.updated',
      payload: { revision: 1, paused: false, submissionIds: [] },
    },
    {
      ...envelope(4),
      type: 'submission.updated',
      payload: {
        submissionId: 's1',
        status: 'queued',
        createdAt: instant,
        item: { text: 'queued', files: [], paths: [] },
      },
    },
    { ...envelope(5), type: 'conversation.updated', payload: { settings: { model: 'selected' } } },
  );
  expect(model.interactions.get('q1')?.interaction.detached).toBe(true);
  expect(model.pendingApprovalIds).toEqual(['q1']);
  expect(model.queue.revision).toBe(2);
  expect(model.submissions.get('s1')?.status).toBe('queued');
  expect(model.settings.model).toBe('selected');
  write(
    model,
    {
      ...envelope(6),
      type: 'interaction.resolved',
      payload: {
        ...interaction,
        request: { ...interaction.request, paths: [] },
        status: 'cancelled',
      },
    },
    { ...envelope(7), type: 'turn.completed', payload: { ...turn, status: 'interrupted' } },
  );
  expect(model.pendingApprovalIds).toEqual([]);
  expect(model.turns.get('t1')?.turn.status).toBe('interrupted');
});

it('does not recompute rows or finalItemId for a streaming text delta', () => {
  const rows = vi.spyOn(TurnModel.prototype, 'rows', 'get');
  const final = vi.spyOn(TurnModel.prototype, 'finalItemId', 'get');
  const model = new ConversationModel();
  write(
    model,
    { ...envelope(1), type: 'turn.started', payload: turn },
    { ...envelope(2, 'i1'), type: 'item.started', payload: baseItem },
  );
  const state = model.turns.get('t1');
  const stop = autorun(() => {
    expect(state?.rows).toHaveLength(1);
    expect(state?.finalItemId).toBeUndefined();
  });
  try {
    expect(rows).toHaveBeenCalledTimes(1);
    expect(final).toHaveBeenCalledTimes(1);
    write(model, {
      ...envelope(3, 'i1'),
      type: 'item.delta',
      payload: { field: 'text', text: 'word' },
    });
    expect(model.items.get('i1')?.text).toBe('word');
    expect(rows).toHaveBeenCalledTimes(1);
    expect(final).toHaveBeenCalledTimes(1);
  } finally {
    stop();
  }
});
