import type { ConversationEvent, Message } from '@batonai/data-service';
import { runInAction } from 'mobx';
import { expect, it } from 'vitest';
import { envelope, instant, summary, turn } from '../../test-support/conversation-fixture.test';
import { delegationStatus } from '../agent-conversation.interface';
import { applyEvent, writeSubmission } from './apply-event';
import { ConversationModel } from './conversation-model';

function delegation(seq: number, itemId: string, title: string, child: string): ConversationEvent {
  return {
    ...envelope(seq, itemId),
    type: 'item.started',
    payload: {
      itemId,
      kind: 'delegation',
      status: 'in_progress',
      text: title,
      owner: { kind: 'agentconversation', id: child },
      provider: 'codex',
    },
  };
}

function wake(seq: number, messageId: string, text: string): ConversationEvent {
  const message: Message = {
    messageId,
    turnId: 't1',
    role: 'user',
    submissionId: `s-${messageId}`,
    text,
    files: [],
    paths: [],
    steered: false,
    createdAt: instant,
    kind: 'delegation',
  };
  return { ...envelope(seq), type: 'message.created', payload: message };
}

it('finds the delegated conversation of a wake message from its submission or a unique title', () => {
  const model = new ConversationModel();
  runInAction(() => {
    for (const event of [
      { ...envelope(1), type: 'turn.started', payload: turn } as const,
      delegation(2, 'd1', '补齐单测', 'child-1'),
      delegation(3, 'd2', '整理文档', 'child-2'),
      delegation(4, 'd3', '整理文档', 'child-3'),
      wake(5, 'by-title', '子任务「补齐单测」已完成'),
      wake(6, 'ambiguous', '子任务「整理文档」失败'),
      wake(7, 'by-submission', '子任务「整理文档」已停止'),
    ]) {
      applyEvent(model, event);
    }
    writeSubmission(model, {
      submissionId: 's-by-submission',
      status: 'attached',
      messageId: 'by-submission',
      item: {
        text: '子任务「整理文档」已停止',
        files: [],
        paths: [],
        kind: 'delegation',
        childConversationId: 'child-3',
      },
      createdAt: instant,
    });
  });
  expect(Object.fromEntries(model.delegationSources)).toEqual({
    'by-title': 'child-1',
    'by-submission': 'child-3',
  });
  expect(model.turns.get('t1')?.rows).toEqual([
    { type: 'delegation', id: 'd1' },
    { type: 'delegation', id: 'd2' },
    { type: 'delegation', id: 'd3' },
    { type: 'user_message', id: 'by-title' },
    { type: 'user_message', id: 'ambiguous' },
    { type: 'user_message', id: 'by-submission' },
  ]);
});

it('derives the card state from the item and the delegated conversation', () => {
  const waiting = { ...summary, pendingInteractionCount: 1 };
  expect(delegationStatus('in_progress', summary)).toBe('running');
  expect(delegationStatus('in_progress', waiting)).toBe('pending');
  expect(delegationStatus('in_progress', undefined)).toBe('running');
  expect(delegationStatus('completed', waiting)).toBe('completed');
  expect(delegationStatus('failed', undefined)).toBe('failed');
  expect(delegationStatus('cancelled', undefined)).toBe('interrupted');
});
