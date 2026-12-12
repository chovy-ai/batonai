import { SubagentRow, SystemEventRow, WorkActivityGroup } from '@batonai/ui/components';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta: Meta<typeof WorkActivityGroup> = {
  title: 'Workspace/WorkActivity',
  component: WorkActivityGroup,
};

export default meta;

type Story = StoryObj<typeof WorkActivityGroup>;

const noop = () => undefined;

export const Default: Story = {
  render: () => (
    <div className="mx-auto flex max-w-2xl flex-col gap-3 p-6">
      <WorkActivityGroup
        summary="2 steps in progress"
        status="in_progress"
        items={[
          {
            id: '1',
            kind: 'command',
            status: 'completed',
            title: 'pnpm typecheck',
            command: 'pnpm typecheck',
            output: 'Tasks: 8 successful, 8 total',
            exitCode: 0,
          },
          {
            id: '2',
            kind: 'file_change',
            status: 'completed',
            title: 'Updated tokens.css',
            changes: [
              {
                path: 'packages/ui/src/tokens.css',
                kind: 'update',
                diff: '@@ -1,2 +1,2 @@\n-old\n+new',
              },
            ],
          },
        ]}
      />
      <SubagentRow
        id="sub-1"
        title="Verify Storybook build"
        provider="codex"
        status="in_progress"
        inspectLabel="Inspect"
        onInspect={noop}
      />
      <SystemEventRow kind="compaction" title="Earlier context compacted" />
    </div>
  ),
};
