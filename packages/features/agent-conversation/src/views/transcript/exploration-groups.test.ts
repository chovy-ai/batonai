import { describe, expect, it } from 'vitest';
import type { IItemModel } from '../../agent-conversation/agent-conversation.interface';
import { explorationGroups } from './exploration-groups';

function tool(
  id: string,
  name: string,
  path: string,
  durationMs?: number,
  patch: Partial<IItemModel['data'] & Pick<IItemModel, 'status'>> = {},
) {
  return [
    id,
    {
      kind: 'tool_call',
      status: patch.status ?? 'completed',
      data: { tool: name, input: { path }, durationMs, ...patch },
      text: '',
      output: '',
      firstSeq: 1,
      lastSeq: 1,
    } satisfies IItemModel,
  ] as const;
}

describe('exploration groups', () => {
  it('counts distinct files and searches without changing source item order', () => {
    const items = new Map([
      tool('a', 'Read', 'one.ts', 100),
      tool('b', 'Read', 'one.ts', 200),
      tool('c', 'Grep', '.', 300),
      tool('d', 'Read', 'two.ts', 400),
    ]);
    expect(explorationGroups([...items.keys()], items)).toEqual([
      { ids: ['a', 'b', 'c', 'd'], files: 2, searches: 1, durationMs: 1000 },
    ]);
  });
  it('breaks a group at a write, MCP, failed or still-running item', () => {
    const items = new Map([
      tool('a', 'Read', 'a'),
      tool('b', 'Read', 'b'),
      tool('write', 'Write', 'c'),
      tool('mcp', 'Read', 'd', undefined, { server: 'github' }),
      tool('failed', 'Read', 'e', undefined, { status: 'failed' }),
      tool('running', 'Read', 'f', undefined, { status: 'in_progress' }),
      tool('last', 'Read', 'g'),
    ]);

    expect(explorationGroups([...items.keys()], items).map((group) => group.ids)).toEqual([
      ['a', 'b'],
      ['write'],
      ['mcp'],
      ['failed'],
      ['running'],
      ['last'],
    ]);
  });
  it('does not report a partial duration when any tool lacks timing evidence', () => {
    const items = new Map([tool('a', 'Read', 'a', 100), tool('b', 'Glob', '.')]);
    expect(explorationGroups(['a', 'b'], items)[0]?.durationMs).toBeUndefined();
  });
  it('keeps an unknown provider tool explicit and does not infer reads from a partial name', () => {
    const items = new Map([
      tool('a', 'Read', 'a'),
      tool('b', 'write_read_cache', 'b'),
      tool('c', 'Read', 'c'),
    ]);
    expect(explorationGroups(['a', 'b', 'c'], items).map((group) => group.ids)).toEqual([
      ['a'],
      ['b'],
      ['c'],
    ]);
  });
});
