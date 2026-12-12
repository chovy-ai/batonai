import { ComposerQueuePanel, ModelPicker, SessionSettingsBar } from '@batonai/ui/components';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta: Meta<typeof ModelPicker> = {
  title: 'Workspace/ModelPicker',
  component: ModelPicker,
};

export default meta;

type Story = StoryObj<typeof ModelPicker>;

const noop = () => undefined;

export const Default: Story = {
  render: () => (
    <div className="flex flex-col gap-4 p-6">
      <div className="flex items-center gap-2">
        <ModelPicker
          provider="claude"
          modelId="claude-sonnet-4"
          providers={[
            { id: 'claude', label: 'Claude', available: true },
            { id: 'codex', label: 'Codex', available: true },
            { id: 'antigravity', label: 'Antigravity', available: true },
          ]}
          models={[
            { id: 'claude-sonnet-4', name: 'Claude Sonnet 4', description: 'Fast and capable' },
            { id: 'claude-opus-4', name: 'Claude Opus 4', description: 'Deep reasoning' },
          ]}
          labels={{
            searchPlaceholder: 'Search models',
            noModels: 'No matching models',
            selectModel: 'Select model',
          }}
          onSelectProvider={noop}
          onSelectModel={noop}
        />
        <SessionSettingsBar
          reasoningEffort="high"
          reasoningOptions={[
            { id: 'low', label: 'Low' },
            { id: 'medium', label: 'Medium' },
            { id: 'high', label: 'High' },
          ]}
          serviceTier="standard"
          serviceTierOptions={[
            { id: 'standard', label: 'Standard' },
            { id: 'priority', label: 'Priority' },
          ]}
          permissionMode="auto"
          labels={{
            reasoningEffort: 'Reasoning effort',
            serviceTier: 'Service tier',
            permissionMode: 'Permission mode',
            permissionDefault: 'Ask',
            permissionAuto: 'Auto',
            permissionFullAccess: 'Full access',
          }}
          onChangeReasoningEffort={noop}
          onChangeServiceTier={noop}
          onChangePermissionMode={noop}
        />
      </div>
      <ComposerQueuePanel
        paused={false}
        items={[
          { submissionId: 'q1', text: 'Run full build after tests pass', attachmentCount: 0 },
        ]}
        labels={{
          title: 'Queued',
          paused: 'Paused',
          pause: 'Pause',
          resume: 'Resume',
          edit: 'Edit',
          moveUp: 'Move up',
          moveDown: 'Move down',
          sendNow: 'Send now',
          remove: 'Remove',
        }}
        onTogglePaused={noop}
        onEdit={noop}
        onMove={noop}
        onSendNow={noop}
        onRemove={noop}
      />
    </div>
  ),
};
