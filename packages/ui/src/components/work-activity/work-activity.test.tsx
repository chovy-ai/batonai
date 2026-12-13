import { describe, expect, it, vi } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { parseAnsiSpans } from './ansi-spans';
import { FileDiffView } from './file-diff-view';
import { SubagentGroup } from './subagent-group';
import { SubagentRow } from './subagent-row';
import { SubtasksPanel } from './subtasks-panel';
import { SystemEventRow } from './system-event-row';
import { ThreadNowRow } from './thread-now-row';
import { parseTodoWriteInput } from './todo-write-parser';
import {
  classifyWorkItem,
  extractLiveThoughtLine,
  summarizeWorkGroup,
} from './tool-classification';
import { WorkActivityGroup } from './work-activity-group';

describe('WorkActivity classification & ANSI parsing', () => {
  it('classifies tool categories, summarizes groups, and extracts live thoughts', () => {
    expect(classifyWorkItem({ tool: 'Read' })).toBe('read');
    expect(classifyWorkItem({ tool: 'MultiEdit' })).toBe('edit');
    expect(classifyWorkItem({ tool: 'Grep' })).toBe('search');
    expect(classifyWorkItem({ tool: 'WebFetch' })).toBe('web');
    expect(classifyWorkItem({ kind: 'command' })).toBe('terminal');
    expect(classifyWorkItem({ tool: 'query', server: 'postgres' })).toBe('mcp');
    expect(classifyWorkItem({ tool: 'TodoWrite' })).toBe('todo');
    expect(classifyWorkItem({ tool: 'Agent' })).toBe('subagent');
    expect(classifyWorkItem({ kind: 'reasoning' })).toBe('reasoning');

    expect(summarizeWorkGroup([{ tool: 'Read' }, { tool: 'Read' }]).summary).toBe('Read 2 files');
    expect(summarizeWorkGroup([{ kind: 'file_change' }]).summary).toBe('Edited 1 file');
    expect(extractLiveThoughtLine('## Plan\n- Inspect state\n- Verify live shimmer', true)).toBe(
      'Verify live shimmer',
    );
  });

  it('parses ANSI SGR escape codes into styled semantic spans without leaking escapes', () => {
    const esc = String.fromCharCode(0x1b);
    const spans = parseAnsiSpans(
      `${esc}[32mPASS${esc}[0m ${esc}[1;31mFAIL${esc}[0m ${esc}[38;5;196mERR${esc}[0m`,
    );
    expect(spans.map((s) => s.text).join('')).toBe('PASS FAIL ERR');
    expect(spans[0]?.className).toContain('text-success-foreground');
    expect(spans[2]?.className).toContain('font-semibold');
    expect(spans[2]?.className).toContain('text-error-foreground');
    expect(spans[4]?.className).toContain('text-error-foreground');
  });
});

describe('WorkActivity components', () => {
  it('renders single-step direct tool, reasoning, diffs, viewed images, subagents, thread-now & system events', async () => {
    expect(
      parseTodoWriteInput({
        todos: [
          { content: 'Build markdown renderer', status: 'completed' },
          { content: 'Wire model picker', status: 'in_progress', activeForm: 'Wiring picker…' },
        ],
      }),
    ).toHaveLength(2);

    const onInspect = vi.fn();
    const onNavigate = vi.fn();
    const onApproveTask = vi.fn();
    const onLoadDiff = vi.fn();
    const onOpenDiff = vi.fn();
    const onStopBg = vi.fn();
    const onLineageAction = vi.fn();
    const esc = String.fromCharCode(0x1b);

    const { container } = await renderUi(
      <div>
        <WorkActivityGroup
          status="completed"
          items={[
            {
              id: 'single-read',
              kind: 'tool_call',
              status: 'failed',
              title: 'Read src/app.ts',
              tool: 'Read',
              error: { code: 404, msg: 'ENOENT: no such file' },
              result: { ok: false },
            },
          ]}
        />
        <WorkActivityGroup
          status="in_progress"
          startedAt={new Date(Date.now() - 4000).toISOString()}
          items={[
            {
              id: 'r1',
              kind: 'reasoning',
              status: 'in_progress',
              title: 'Reasoning',
              text: 'Checking timeline alignment\n**Verifying shimmer animation**',
            },
          ]}
        />
        <WorkActivityGroup
          summary="2 steps"
          status="completed"
          items={[
            {
              id: 'i1',
              kind: 'tool_call',
              status: 'completed',
              title: 'TodoWrite',
              tool: 'TodoWrite',
              input: {
                todos: [
                  { content: 'Run checks', status: 'completed' },
                  { content: 'Review diff', status: 'in_progress', activeForm: 'Reviewing diff…' },
                ],
              },
            },
            {
              id: 'i2',
              kind: 'command',
              status: 'completed',
              title: 'pnpm test',
              command: 'pnpm test',
              cwd: '/repo',
              output: `${esc}[32mAll passed${esc}[0m`,
              exitCode: 0,
            },
            {
              id: 'img1',
              kind: 'image',
              status: 'completed',
              title: 'Screenshot 1',
              imageUrl: 'data:image/svg+xml;utf8,<svg/>',
            },
          ]}
        />
        <FileDiffView
          path="src/old.ts"
          movePath="src/new.ts"
          kind="move"
          diff={'@@ -1,2 +1,2 @@\n-const a = 1;\n+const a = 2;'}
          incomplete
          onLoadChangeDiff={onLoadDiff}
          onOpenDiff={onOpenDiff}
        />
        <SubagentRow
          id="d1"
          title="Audit accessibility"
          provider="claude"
          status="completed"
          lastMessagePreview="Checked 12 components"
          rounds={3}
          inspectLabel="Inspect"
          onNavigate={onNavigate}
          onInspect={onInspect}
        />
        <SubagentGroup
          inspectLabel="Inspect"
          items={[
            { id: 'sg1', title: 'Frontend audit', provider: 'claude', status: 'running' },
            { id: 'sg2', title: 'Backend tests', provider: 'openai', status: 'completed' },
          ]}
          onInspect={onInspect}
        />
        <ThreadNowRow
          waitingSubtask={{
            taskId: 't1',
            title: 'Subtask needs approval',
            kind: 'approval',
            actionLabel: 'Open approval',
            onAction: onInspect.bind(null, 't1'),
          }}
          backgroundWork={{
            count: 2,
            label: '2 background tasks running',
            stopLabel: 'Stop',
            onStop: onStopBg,
          }}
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
        <SystemEventRow kind="compaction" title="Compacting…" active />
        <SystemEventRow kind="interrupted" title="Run interrupted" />
        <SystemEventRow kind="error" title="Execution failed" detail="Detailed multi-line error" />
        <SystemEventRow
          kind="lineage"
          lineageKind="fork"
          title="Forked from"
          detail="Main thread"
          actionLabel="Open parent"
          onAction={onLineageAction}
        />
      </div>,
    );

    // Single-step direct render shows the item directly without a multi-step wrapper
    expect(container.textContent).toContain('Read src/app.ts');
    // Pure reasoning collapsed shows latest thought line
    expect(container.textContent).toContain('Verifying shimmer animation');
    // ViewedImagesStrip stays visible even when WorkActivityGroup is collapsed
    expect(container.querySelector('[data-slot="viewed-images-strip"]')).not.toBeNull();
    // Diff shows move path & +/- counts
    expect(container.textContent).toContain('src/new.ts');
    expect(container.textContent).toContain('+1');
    expect(container.textContent).toContain('-1');
    // SubagentGroup summary
    expect(container.textContent).toContain('2 subagents · 1 running');
    // System events
    expect(container.textContent).toContain('Run interrupted');
    expect(container.textContent).toContain('Detailed multi-line error');

    const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>('button'));
    buttons.find((btn) => btn.textContent?.includes('Read src/app.ts'))?.click();
    await Promise.resolve();
    expect(container.textContent).toContain('ENOENT: no such file');

    buttons.find((btn) => btn.textContent?.includes('Load full diff'))?.click();
    expect(onLoadDiff).toHaveBeenCalledWith(0);

    buttons.find((btn) => btn.textContent?.includes('Open diff'))?.click();
    expect(onOpenDiff).toHaveBeenCalledWith('src/new.ts');

    buttons.find((btn) => btn.textContent?.includes('Audit accessibility'))?.click();
    expect(onNavigate).toHaveBeenCalledWith('d1');

    buttons.find((btn) => btn.textContent?.includes('Stop'))?.click();
    expect(onStopBg).toHaveBeenCalled();

    buttons.find((btn) => btn.textContent?.includes('Forked from'))?.click();
    expect(onLineageAction).toHaveBeenCalled();

    buttons.find((btn) => btn.textContent?.includes('Approve'))?.click();
    expect(onApproveTask).toHaveBeenCalledWith('t1', 'int-1');
  });
});
