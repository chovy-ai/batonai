import { usePersistCallback } from '@batonai/ui';
import {
  AttentionDot,
  Avatar,
  Badge,
  Button,
  CommentTriggerChips,
  CreateRunHint,
  DraftDot,
  ExecutionHistogram,
  ExecutionLogEntry,
  ExecutionLogPanel,
  IssueAgentHeaderChip,
  PriorityCheckbox,
  PullRequestPanel,
  Switch,
  TaskCommentCard,
  TaskPill,
  ThreadMinimap,
} from '@batonai/ui/components';
import { ClaudeLogo, KanbanPriorityIcon, SquarePen, TaskCircleCheck } from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

const meta = { title: 'Components/Task board v3', parameters: { layout: 'padded' } } satisfies Meta;
export default meta;

function PriorityRow() {
  const [checked, setChecked] = useState(false);
  return (
    <div className="group/subissue flex h-8.5 w-180 items-center gap-2 rounded-lg bg-sidebar px-3">
      <PriorityCheckbox
        checked={checked}
        onCheckedChange={setChecked}
        priority={<KanbanPriorityIcon priority="high" size={14} />}
        label="Complete BAT-142.2"
      />
      <span className="text-label">Update Wire providers & remove standalone modules/project</span>
    </div>
  );
}
function HeaderChip() {
  const [working, setWorking] = useState(true);
  const stop = usePersistCallback(() => setWorking(false));
  return working ? (
    <IssueAgentHeaderChip
      icon={<ClaudeLogo size={13} />}
      label="Claude Code is working"
      stopLabel="Stop"
      onStop={stop}
    />
  ) : (
    <span className="text-caption text-muted-foreground">Stopped</span>
  );
}
const sampleValues = [
  10, 14, 12, 18, 9, 15, 22, 16, 11, 20, 25, 17, 13, 19, 24, 15, 21, 14, 18, 28,
];
const samples = sampleValues.map((value, index) => ({
  id: String(index),
  value,
  label: `Run ${index + 1}: ${value} tokens`,
  success: [3, 6, 10, 14, 16].includes(index),
  active: index === 19,
}));
const requests = [
  {
    id: '64',
    title: 'Consolidate project module…',
    href: 'https://github.com/chovy-ai/batonai/pull/64',
    number: 64,
    added: 64,
    removed: 14,
    checks: 'passed' as const,
    checksLabel: 'Checks passed',
  },
];
const ticks = Array.from({ length: 22 }, (_, index) => ({
  id: String(index),
  label: `Section ${index + 1}`,
  major: index % 4 === 0,
  active: index >= 3 && index <= 14,
}));
const noop = () => {};
export const PrioritySwap: StoryObj<typeof meta> = { render: () => <PriorityRow /> };
export const RunningCommandDot: StoryObj<typeof meta> = {
  render: () => <AttentionDot size="task" tone="accent" pulse />,
};
export const MetadataPills: StoryObj<typeof meta> = {
  render: () => (
    <div className="task-board-surface flex flex-wrap items-center gap-1.5">
      <TaskPill label="Desktop" size="card" projectColorKey="/projects/desktop" />
      <TaskPill label="UI" size="card" dotColor="var(--baton-accent-fill)" outlined />
      <TaskPill label="In Progress" variant="warning" dotColor="var(--baton-task-status-active)" />
      <TaskPill label="Claude Code" size="actor" icon={<ClaudeLogo size={14} />} outlined />
      <TaskPill label="包含较长名称的本地项目" size="project" />
      <TaskPill label="@Claude Code" size="mention" variant="info" />
      <TaskPill label="@负责处理很长项目名称的智能体" size="mention" variant="info" />
      <TaskPill label="Checks passed" size="check" variant="success" />
      <TaskPill label="Git · HEAD" size="directory" variant="success" />
      <TaskPill label="Non-Git" size="directory" />
      <TaskPill label="In-place only (auto-detected)" size="notice" />
    </div>
  ),
};
export const CreateAnother: StoryObj<typeof meta> = {
  render: () => <Switch size="compact" aria-label="Create another" />,
};
export const WorkingChip: StoryObj<typeof meta> = { render: () => <HeaderChip /> };
export const CommentTrigger: StoryObj<typeof meta> = {
  render: () => <CommentTriggerChips label="Add to current run" icon={<ClaudeLogo size={13} />} />,
};
export const RunHint: StoryObj<typeof meta> = {
  render: () => (
    <CreateRunHint visible icon={<ClaudeLogo size={14} />}>
      Claude Code will start working right after creation.
    </CreateRunHint>
  ),
};
export const DraftIndicator: StoryObj<typeof meta> = {
  render: () => (
    <span className="relative inline-flex">
      <Button size="icon-xs" variant="subtle" aria-label="New issue">
        <SquarePen size={16} />
      </Button>
      <DraftDot visible label="Saved draft" />
    </span>
  ),
};
export const Comment: StoryObj<typeof meta> = {
  render: () => (
    <div className="w-180">
      <TaskCommentCard
        author="Chovy"
        avatar={<Avatar name="Chovy" fallback="C" size="micro" tone="accent" decorative />}
        timestamp="2m ago"
        mention={
          <Badge variant="info" size="xs">
            @Claude Code
          </Badge>
        }
      >
        Keep the 208xxx error codes unchanged so desktop callers stay backwards compatible.
      </TaskCommentCard>
    </div>
  ),
};
export const PullRequests: StoryObj<typeof meta> = {
  render: () => (
    <div className="w-71">
      <PullRequestPanel
        title="Pull requests"
        emptyLabel="No linked pull request data"
        items={requests}
      />
    </div>
  ),
};
export const EmptyPullRequests: StoryObj<typeof meta> = {
  render: () => (
    <div className="w-71">
      <PullRequestPanel title="Pull requests" emptyLabel="No linked pull request data" items={[]} />
    </div>
  ),
};
export const Execution: StoryObj<typeof meta> = {
  render: () => (
    <div className="task-board-surface w-71">
      <ExecutionLogPanel
        title="Execution log"
        activeCount={1}
        summary="3 runs · $0.42"
        active={
          <ExecutionLogEntry
            selected
            icon={<ClaudeLogo size={14} />}
            title="Comment trigger"
            meta="Run #3 · Claude Sonnet 4.6"
            trailing="1m 24s"
          />
        }
        totals={[
          { label: 'Spent', value: '$0.42' },
          { label: 'Tokens', value: '48k' },
          { label: 'Time', value: '4m 36s' },
        ]}
        chart={
          <ExecutionHistogram label="Tokens per execution step" samples={samples} maximum={34} />
        }
      >
        <ExecutionLogEntry
          icon={<TaskCircleCheck size={14} />}
          title="Assign trigger"
          meta="Run #2 · Succeeded · 3m 12s"
          trailing="$0.18"
        />
      </ExecutionLogPanel>
    </div>
  ),
};
export const Minimap: StoryObj<typeof meta> = {
  render: () => (
    <div className="relative h-150 w-202.5 bg-card">
      <ThreadMinimap entries={ticks} onSelect={noop} />
    </div>
  ),
};
