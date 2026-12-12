import { ConversationDetailsPanel, ConversationHeader } from '@batonai/ui/components';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta: Meta<typeof ConversationDetailsPanel> = {
  title: 'Workspace/ConversationDetails',
  component: ConversationDetailsPanel,
};

export default meta;

type Story = StoryObj<typeof ConversationDetailsPanel>;

const noop = () => undefined;

export const Default: Story = {
  render: () => (
    <div className="flex h-[480px] flex-col border border-border bg-background">
      <ConversationHeader
        projectTitle="batonai"
        title="Complete Phase 2-5 assembly"
        canMutate
        detailsOpen={true}
        rightPanelOpen={false}
        labels={{
          untitled: 'Untitled',
          actions: 'Actions',
          rename: 'Rename',
          fork: 'Fork',
          compact: 'Compact',
          toggleDetails: 'Toggle details',
          toggleRightPanel: 'Toggle right panel',
        }}
        onRename={noop}
        onFork={noop}
        onCompact={noop}
        onToggleDetails={noop}
        onToggleRightPanel={noop}
      />
      <div className="flex min-h-0 flex-1 justify-end">
        <ConversationDetailsPanel
          cwd="/Users/demo/batonai"
          subtaskCount={2}
          waitingSubtaskCount={1}
          usage={{
            usedTokens: 48200,
            limitTokens: 200000,
            windows: [{ id: 'w1', label: '5-hour window', usedPercent: 32 }],
          }}
          resources={[
            { id: '1', kind: 'change', label: 'packages/ui/src/tokens.css', badge: 'update' },
            { id: '2', kind: 'file', label: 'screenshot.png' },
          ]}
          labels={{
            title: 'Details',
            workingDirectory: 'Working directory',
            subtasks: 'Subtasks',
            openSubtasks: 'Open subtasks panel',
            usage: 'Usage',
            refreshUsage: 'Refresh usage',
            resources: 'Resources & changes',
            noResources: 'No resources yet',
          }}
          onOpenSubtasks={noop}
          onRefreshUsage={noop}
        />
      </div>
    </div>
  ),
};
