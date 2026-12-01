import type { ItemKind } from '@batonai/data-service';

const delegationToolServer = 'batonai_delegation';

import { expect, it } from 'vitest';
import { type ProjectedItem, projectTurnRows, type TurnEntry } from './project-turn-rows';

it('groups adjacent tools and keeps thoughts, commentary and questions in timeline order', () => {
  const ids = ['m1', 'r1', 'a1', 'c1', 'r2', 'f1', 'c2', 'a2', 'q1', 'child', 'r3'];
  const entries = ids.map(
    (id, seq): TurnEntry => ({
      id,
      seq,
      type: id === 'm1' ? 'user_message' : id === 'q1' ? 'interaction' : 'item',
    }),
  );
  const items = new Map<string, { kind: ItemKind; parentItemId?: string }>([
    ['r1', { kind: 'reasoning' }],
    ['a1', { kind: 'assistant_text' }],
    ['c1', { kind: 'command' }],
    ['r2', { kind: 'reasoning' }],
    ['f1', { kind: 'file_change' }],
    ['c2', { kind: 'tool_call' }],
    ['a2', { kind: 'assistant_text' }],
    ['child', { kind: 'command', parentItemId: 'c2' }],
    ['r3', { kind: 'reasoning' }],
  ]);
  expect(projectTurnRows(entries, items)).toEqual([
    { type: 'user_message', id: 'm1' },
    { type: 'assistant_text', id: 'r1', reasoningIds: [] },
    { type: 'assistant_text', id: 'a1', reasoningIds: [] },
    { type: 'tool_group', ids: ['c1'] },
    { type: 'assistant_text', id: 'r2', reasoningIds: [] },
    { type: 'tool_group', ids: ['f1', 'c2'] },
    { type: 'assistant_text', id: 'a2', reasoningIds: [] },
    { type: 'interaction', id: 'q1' },
    { type: 'assistant_text', id: 'r3', reasoningIds: [] },
  ]);
});

it('gives delegations their own row and hides delegation tool calls unless they failed', () => {
  const ids = ['m1', 'c1', 'call', 'd1', 'c2', 'failed', 'a1'];
  const entries = ids.map(
    (id, seq): TurnEntry => ({ id, seq, type: id === 'm1' ? 'user_message' : 'item' }),
  );
  const server = { server: delegationToolServer };
  const items = new Map<string, ProjectedItem>([
    ['c1', { kind: 'command', status: 'completed' }],
    ['call', { kind: 'tool_call', status: 'completed', data: server }],
    ['d1', { kind: 'delegation', status: 'in_progress' }],
    ['c2', { kind: 'tool_call', status: 'completed', data: { server: 'other' } }],
    ['failed', { kind: 'tool_call', status: 'failed', data: server }],
    ['a1', { kind: 'assistant_text', status: 'completed' }],
  ]);
  expect(projectTurnRows(entries, items)).toEqual([
    { type: 'user_message', id: 'm1' },
    { type: 'tool_group', ids: ['c1'] },
    { type: 'delegation', id: 'd1' },
    { type: 'tool_group', ids: ['c2', 'failed'] },
    { type: 'assistant_text', id: 'a1', reasoningIds: [] },
  ]);
});

it('keeps background tasks visible between tools while hiding nested tool items', () => {
  const items = new Map<string, ProjectedItem>([
    ['read', { kind: 'tool_call' }],
    ['background', { kind: 'background_task' }],
    ['child', { kind: 'tool_call', parentItemId: 'background' }],
  ]);
  expect(
    projectTurnRows(
      [
        { type: 'item', id: 'read', seq: 1 },
        { type: 'item', id: 'background', seq: 2 },
        { type: 'item', id: 'child', seq: 3 },
      ],
      items,
    ),
  ).toEqual([{ type: 'tool_group', ids: ['read', 'background'] }]);
});
