import { describe, expect, it, vi } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { SubagentRow } from './subagent-row';
import { SubtasksPanel } from './subtasks-panel';
import { SystemEventRow } from './system-event-row';
import { parseTodoWriteInput } from './todo-write-parser';
import { WorkActivityGroup } from './work-activity-group';

describe('WorkActivity components', () => {
  it('parses TodoWrite input and renders work items, subagents, and system events', async () => {
    expect(
      parseTodoWriteInput({
        todos: [
          { content: 'Build markdown renderer', status: 'completed' },
          { content: 'Wire model picker', status: 'in_progress' },
        ],
      }),
    ).toHaveLength(2);

    const onInspect = vi.fn();
    const onApproveTask = vi.fn();

    const { container } = await renderUi(
      <div>
        <WorkActivityGroup
          summary="3 steps completed"
          status="in_progress"
          items={[
            {
              id: 'i1',
              kind: 'tool_call',
              status: 'completed',
              title: 'TodoWrite',
              tool: 'TodoWrite',
              input: { todos: [{ content: 'Run checks', status: 'completed' }] },
            },
            {
              id: 'i2',
              kind: 'command',
              status: 'completed',
              title: 'pnpm test',
              command: 'pnpm test',
              output: 'All passed',
              exitCode: 0,
            },
          ]}
        />
        <SubagentRow
          id="d1"
          title="Audit accessibility"
          provider="claude"
          status="completed"
          inspectLabel="Inspect"
          onInspect={onInspect}
        />
        <SubtasksPanel
          tasks={[
            {
              taskId: 't1',
              title: 'Verify build',
              targetName: 'claude',
              status: 'waiting_approval',
              preview: 'Needs shell approval',
              pendingInteractionId: 'int-1',
              pendingKind: 'approval',
            },
          ]}
          labels={{
            emptyTitle: 'No subtasks',
            emptyDescription: 'Delegated subtasks appear here.',
            approveOnce: 'Approve',
            decline: 'Decline',
          }}
          onApproveTask={onApproveTask}
        />
        <SystemEventRow kind="compaction" title="Conversation compacted" />
      </div>,
    );

    expect(container.textContent).toContain('Run checks');
    const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>('button'));
    buttons.find((btn) => btn.textContent?.includes('pnpm test'))?.click();
    await Promise.resolve();
    expect(container.textContent).toContain('Conversation compacted');

    buttons.find((btn) => btn.textContent?.includes('Inspect'))?.click();
    expect(onInspect).toHaveBeenCalledWith('d1');

    buttons.find((btn) => btn.textContent?.includes('Approve'))?.click();
    expect(onApproveTask).toHaveBeenCalledWith('t1', 'int-1');
  });
});
