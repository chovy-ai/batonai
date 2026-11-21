import type { ItemKind } from '@batonai/data-service';
import { expect, it } from 'vitest';
import { projectTurnRows, type TurnEntry } from './project-turn-rows';

it('groups adjacent tools, attaches reasoning to an answer and keeps questions in timeline order', () => {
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
    { type: 'assistant_text', id: 'a1', reasoningIds: ['r1'] },
    { type: 'tool_group', ids: ['c1', 'r2', 'f1', 'c2'] },
    { type: 'assistant_text', id: 'a2', reasoningIds: [] },
    { type: 'interaction', id: 'q1' },
    { type: 'assistant_text', id: 'r3', reasoningIds: [] },
  ]);
});
