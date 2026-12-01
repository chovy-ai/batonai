import { describe, expect, it } from 'vitest';
import type { IItemModel } from '../../session-base/session-base.interface';
import {
  reasoningBody,
  reasoningPreview,
  structuredToolText,
  toolDuration,
  toolInputText,
  toolMetric,
  toolPlanSteps,
  toolTarget,
} from './tool-presentation';

function item(
  source: Partial<
    IItemModel['data'] & Pick<IItemModel, 'kind' | 'status' | 'text' | 'output' | 'parentItemId'>
  > & { itemId?: string },
  output = source.output ?? '',
): IItemModel {
  const {
    itemId: _itemId,
    kind = 'tool_call',
    status = 'completed',
    text = '',
    parentItemId,
    output: _output,
    ...data
  } = source;
  return { kind, status, text, output, parentItemId, data, firstSeq: 1, lastSeq: 1 };
}
describe('provider tool presentation', () => {
  it('uses the search query instead of its working directory and avoids coercing object inputs', () => {
    expect(
      toolTarget(
        item({
          itemId: '1',
          kind: 'tool_call',
          status: 'completed',
          tool: 'Grep',
          input: { pattern: 'ring-shadow', path: 'packages/ui' },
        }),
      ),
    ).toBe('ring-shadow');
    expect(toolInputText({ path: { name: 'file.ts' } }, 'path')).toBeUndefined();
    expect(toolInputText(['file.ts'], 'path')).toBeUndefined();
  });
  it('derives ranges only from explicit positive input numbers and otherwise retains measured duration', () => {
    const read = item({
      itemId: '1',
      kind: 'tool_call',
      status: 'completed',
      tool: 'Read',
      input: { offset: 2, limit: 12 },
      durationMs: 280,
    });
    expect(toolMetric(read)).toBe('L2–13');
    expect(toolDuration(read)).toBe('280ms');
    expect(toolMetric(item({ ...read.data, input: { offset: 0, limit: -2 } }))).toBe('280ms');
    expect(toolDuration(item({ ...read.data, durationMs: -1 }))).toBeUndefined();
  });
  it('keeps structured output and strips only a leading Markdown heading from reasoning prose', () => {
    expect(structuredToolText({ result: 'ok' })).toContain('"result": "ok"');
    expect(reasoningPreview('**Inspect inputs**\n\nA **bold** conclusion')).toBe('Inspect inputs');
    expect(reasoningBody('**Inspect inputs**\n\nA **bold** conclusion')).toBe(
      'A **bold** conclusion',
    );
    expect(reasoningBody('Ordinary first line\nSecond line')).toBe(
      'Ordinary first line\nSecond line',
    );
  });
  it('reads supported local plan snapshots and keeps other tool inputs on the generic path', () => {
    const todos = [
      { content: 'Inspect', status: 'completed' },
      { content: 'Run checks', status: 'in_progress' },
    ];
    expect(toolPlanSteps(item({ tool: 'TodoWrite', input: { todos } }))).toBe(todos);
    expect(toolPlanSteps(item({ tool: 'TodoWrite', input: { todos: [] } }))).toEqual([]);
    expect(
      toolPlanSteps(item({ tool: 'TodoWrite', server: 'other', input: { todos } })),
    ).toBeUndefined();
    expect(
      toolPlanSteps(item({ tool: 'TodoWrite', input: { todos: [{ content: 'Invalid' }] } })),
    ).toBeUndefined();
  });
});
