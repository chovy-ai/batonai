import { readFileSync } from 'node:fs';

const fields = {
  grantUses: 'grant_uses',
  lastMessagePreview: 'last_message_preview',
  updatedAt: 'updated_at',
  agentId: 'agent_id',
  taskId: 'task_id',
} as const;

import { DelegationTaskSchema } from '@batonai/proto/daemon/v1/delegation';
import { create } from '@bufbuild/protobuf';
import { expect, it } from 'vitest';
import { parse, required } from '../../common/daemon-response';
import { DelegationDataError } from '../contract/delegation-data.interface';
import { mapTask, readDelegation } from './delegation-data-mapper';
import { delegationPushSchema } from './delegation-data-schema';

it('maps cross-module task ownership and preserves timestamp precision', () => {
  const wire = create(DelegationTaskSchema, {
    taskId: 'runtime-child',
    parent: { id: 'parent-chat', agentId: 'reviewer' },
    owner: { id: 'child-conversation' },
    target: { kind: 'provider', id: 'codex', name: 'Codex' },
    title: 'Verify changes',
    status: 'waiting_approval',
    rounds: 2,
    depth: 1,
    rootSessionId: 'parent-chat',
    runningChildren: 1,
    grantUses: 3,
    updatedAt: { seconds: 1n, nanos: 123456789 },
  });
  const task = readDelegation(() => mapTask(wire));
  expect(task).toMatchObject({
    taskId: 'runtime-child',
    parent: { agentId: 'reviewer' },
    owner: { id: 'child-conversation' },
    rounds: 2,
    depth: 1,
    rootSessionId: 'parent-chat',
    runningChildren: 1,
    grantUses: 3,
    updatedAt: '1970-01-01T00:00:01.123456789Z',
  });
  expect(() => readDelegation(() => mapTask({ ...wire, status: 'unknown' }))).toThrow(
    DelegationDataError,
  );
  expect(() =>
    readDelegation(() => mapTask({ ...wire, parent: { ...required(wire.parent), id: '' } })),
  ).toThrow(DelegationDataError);
});

it('decodes task pushes and rejects corrupt interaction payloads', () => {
  const payload = {
    type: 'delegation_task.updated',
    task: {
      [fields.taskId]: 'task',
      parent: { id: 'parent' },
      owner: { id: 'child', [fields.agentId]: 'worker' },
      target: { kind: 'agent', id: 'worker', name: 'Reviewer' },
      title: 'Check',
      status: 'waiting_parent',
      rounds: 1,
      question: { route: 'parent', note: 'Needs context' },
      [fields.lastMessagePreview]: '',
      [fields.grantUses]: 0,
      [fields.updatedAt]: '2026-11-29T00:00:00Z',
    },
  };
  expect(readDelegation(() => parse(delegationPushSchema, payload))).toMatchObject({
    task: { taskId: 'task', owner: { agentId: 'worker' }, question: { route: 'parent' } },
  });
  expect(() =>
    readDelegation(() =>
      parse(delegationPushSchema, {
        ...payload,
        task: { ...payload.task, interaction: { kind: 'unknown' } },
      }),
    ),
  ).toThrow(DelegationDataError);
});

it('decodes the actual Go TaskState JSON including pending interaction nulls', () => {
  const wire = JSON.parse(
    readFileSync(
      new URL('../../../../../samples/delegation/task-push.json', import.meta.url),
      'utf8',
    ),
  );
  const push = readDelegation(() => parse(delegationPushSchema, wire));
  expect(push).toMatchObject({
    type: 'delegation_task.updated',
    task: {
      taskId: 'runtime-child',
      owner: { agentId: 'reviewer' },
      status: 'waiting_answer',
      rounds: 2,
      grantUses: 1,
      updatedAt: '2026-11-29T00:00:00.123456789Z',
      interaction: {
        interactionId: 'question',
        kind: 'question',
        status: 'pending',
        itemId: undefined,
        answer: undefined,
        resolvedAt: undefined,
        request: { questions: [{ options: [], allowOther: true, secret: false }] },
      },
      question: { route: 'user' },
    },
  });
});
