import {
  ModelPicker,
  type ModelProviderId,
  type PermissionModeChoice,
  PermissionModePicker,
  SessionSettingsBar,
  SharedTooltipProvider,
} from '@batonai/ui/components';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

const meta: Meta<typeof ModelPicker> = {
  title: 'Workspace/ModelPicker',
  component: ModelPicker,
  decorators: [
    (Story) => (
      <SharedTooltipProvider>
        <div className="min-h-64 bg-background p-6">
          <Story />
        </div>
      </SharedTooltipProvider>
    ),
  ],
};

export default meta;

type Story = StoryObj<typeof ModelPicker>;

const noop = () => undefined;

const MULTI_PROVIDERS = [
  { id: 'claude' as const, label: 'Claude', available: true },
  { id: 'codex' as const, label: 'Codex', available: true },
  {
    id: 'antigravity' as const,
    label: 'Antigravity',
    available: false,
    reason: 'CLI not signed in',
  },
];

const MULTI_MODELS = [
  {
    id: 'claude-sonnet-4-6',
    name: 'Claude Sonnet 4.6',
    provider: 'claude' as const,
    badge: 'new' as const,
    description: 'Balanced speed and coding intelligence',
    isDefault: true,
  },
  {
    id: 'claude-opus-4-6',
    name: 'Claude Opus 4.6',
    provider: 'claude' as const,
    description: 'Maximum depth for architecture and complex refactors',
  },
  {
    id: 'claude-haiku-4-5',
    name: 'Claude Haiku 4.5',
    provider: 'claude' as const,
    description: 'Fast lightweight edits and lookups',
  },
  {
    id: 'claude-3-7-sonnet',
    name: 'Claude 3.7 Sonnet',
    provider: 'claude' as const,
    isLegacy: true,
  },
  {
    id: 'gpt-5-4',
    name: 'GPT-5.4',
    provider: 'codex' as const,
    badge: 'new' as const,
    description: 'Flagship Codex reasoning model',
  },
  {
    id: 'gpt-5-3-codex',
    name: 'GPT-5.3 Codex',
    provider: 'codex' as const,
    subProvider: 'Responses',
    description: 'Fast iterative coding model',
  },
  {
    id: 'gpt-5-mini',
    name: 'GPT-5 Mini',
    provider: 'codex' as const,
    isLegacy: true,
  },
];

const EFFORT_OPTIONS = [
  { id: 'low', label: 'Low', description: 'Quick answers with minimal reasoning budget' },
  {
    id: 'medium',
    label: 'Medium',
    description: 'Balanced reasoning for everyday development',
    isDefault: true,
  },
  { id: 'high', label: 'High', description: 'Deeper verification on tricky changes' },
  { id: 'max', label: 'Max', description: 'Extended multi-step thinking' },
];

const TIER_OPTIONS = [
  { id: 'standard', label: 'Standard', description: 'Standard response latency' },
  { id: 'fast', label: 'Fast', description: 'Priority throughput' },
  { id: 'ultrafast', label: 'Ultrafast', description: 'Lowest latency tier' },
];

const PICKER_LABELS = {
  searchPlaceholder: 'Search models...',
  noModels: 'No models found',
  noFavorites: 'No favorites yet',
  selectModel: 'Select model',
  reasoningEffort: 'Effort',
  noEffortLevels: 'No effort levels',
  serviceTier: 'Speed',
  favorites: 'Favorites',
  providers: 'Providers',
  defaultBadge: 'Default',
  newBadge: 'New',
  unavailableBadge: 'Unavailable',
  showMore: 'Show more',
  showLess: 'Show less',
  addProvider: 'Add provider',
};

const FULL_ACCESS_KEY: PermissionModeChoice = 'full_access';
const POLICY_DISABLED_MODES: Readonly<Partial<Record<PermissionModeChoice, string>>> = {
  [FULL_ACCESS_KEY]: 'Organization policy limits conversations to Auto.',
};

const PERMISSION_LABELS = {
  permissionMode: 'Permissions',
  permissionDefault: 'Supervised',
  permissionAuto: 'Auto',
  permissionFullAccess: 'Full access',
};

export const Default: Story = {
  render: () => (
    <div className="flex max-w-3xl flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-3">
        <ModelPicker
          provider="claude"
          modelId="claude-sonnet-4-6"
          providers={MULTI_PROVIDERS}
          models={MULTI_MODELS}
          reasoningEffort="high"
          reasoningOptions={EFFORT_OPTIONS}
          serviceTier="fast"
          serviceTierOptions={TIER_OPTIONS}
          permissionMode="auto"
          permissionLabels={PERMISSION_LABELS}
          labels={PICKER_LABELS}
          onSelectProvider={noop}
          onSelectModel={noop}
          onToggleFavorite={noop}
          onChangeReasoningEffort={noop}
          onChangeServiceTier={noop}
          onChangePermissionMode={noop}
        />
        <ModelPicker
          provider="codex"
          modelId="gpt-5-4"
          providers={MULTI_PROVIDERS}
          models={MULTI_MODELS}
          reasoningEffort="medium"
          reasoningOptions={EFFORT_OPTIONS}
          serviceTier="ultrafast"
          serviceTierOptions={TIER_OPTIONS}
          labels={PICKER_LABELS}
          onSelectProvider={noop}
          onSelectModel={noop}
          onChangeReasoningEffort={noop}
          onChangeServiceTier={noop}
        />
        <ModelPicker
          provider="claude"
          modelId="claude-opus-4-6"
          providers={MULTI_PROVIDERS}
          models={MULTI_MODELS}
          reasoningEffort="max"
          reasoningOptions={EFFORT_OPTIONS}
          effortDisplay="label"
          labels={PICKER_LABELS}
          onSelectProvider={noop}
          onSelectModel={noop}
          onChangeReasoningEffort={noop}
        />
        <ModelPicker
          provider="antigravity"
          modelId="ag-unavailable"
          size="xs"
          providers={MULTI_PROVIDERS}
          models={[
            {
              id: 'ag-unavailable',
              name: 'Gemini Pro Preview',
              provider: 'antigravity',
              isUnavailable: true,
            },
          ]}
          labels={PICKER_LABELS}
          onSelectProvider={noop}
          onSelectModel={noop}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3">
        <SessionSettingsBar
          reasoningEffort="high"
          reasoningOptions={EFFORT_OPTIONS}
          serviceTier="fast"
          serviceTierOptions={TIER_OPTIONS}
          permissionMode="auto"
          labels={{
            reasoningEffort: 'Effort',
            serviceTier: 'Speed',
            ...PERMISSION_LABELS,
          }}
          onChangeReasoningEffort={noop}
          onChangeServiceTier={noop}
          onChangePermissionMode={noop}
        />
        <div className="flex items-center gap-2">
          <PermissionModePicker value="default" labels={PERMISSION_LABELS} onChange={noop} />
          <PermissionModePicker
            value="auto"
            emphasized
            labels={PERMISSION_LABELS}
            onChange={noop}
          />
          <PermissionModePicker
            value="full_access"
            emphasized
            labels={PERMISSION_LABELS}
            onChange={noop}
          />
        </div>
      </div>
    </div>
  ),
};

export const OpenMultiProviderPicker: Story = {
  render: function OpenMultiProviderPickerStory() {
    const [provider, setProvider] = useState<ModelProviderId>('claude');
    const [modelId, setModelId] = useState('claude-sonnet-4-6');
    const [effort, setEffort] = useState('high');
    const [tier, setTier] = useState('fast');
    const [permission, setPermission] = useState<PermissionModeChoice>('auto');
    const [favorites, setFavorites] = useState([
      { provider: 'claude' as ModelProviderId, modelId: 'claude-sonnet-4-6' },
      { provider: 'codex' as ModelProviderId, modelId: 'gpt-5-4' },
    ]);

    const toggleFavorite = (prov: ModelProviderId, id: string) => {
      setFavorites((prev) =>
        prev.some((f) => f.provider === prov && f.modelId === id)
          ? prev.filter((f) => !(f.provider === prov && f.modelId === id))
          : [...prev, { provider: prov, modelId: id }],
      );
    };

    return (
      <div className="flex min-h-112 items-end p-4">
        <ModelPicker
          defaultOpen
          provider={provider}
          modelId={modelId}
          providers={MULTI_PROVIDERS}
          models={MULTI_MODELS}
          favoriteModels={favorites}
          reasoningEffort={effort}
          reasoningOptions={EFFORT_OPTIONS}
          serviceTier={tier}
          serviceTierOptions={TIER_OPTIONS}
          permissionMode={permission}
          permissionLabels={PERMISSION_LABELS}
          labels={PICKER_LABELS}
          onSelectProvider={setProvider}
          onSelectModel={setModelId}
          onToggleFavorite={toggleFavorite}
          onChangeReasoningEffort={setEffort}
          onChangeServiceTier={setTier}
          onChangePermissionMode={setPermission}
          onAddProvider={noop}
        />
      </div>
    );
  },
};

export const OpenNoEffortLevels: Story = {
  render: () => (
    <div className="flex min-h-112 items-end p-4">
      <ModelPicker
        defaultOpen
        provider="claude"
        modelId="claude-haiku-4-5"
        providers={MULTI_PROVIDERS}
        models={MULTI_MODELS}
        reasoningOptions={[]}
        serviceTier="standard"
        serviceTierOptions={TIER_OPTIONS}
        permissionMode="default"
        permissionLabels={PERMISSION_LABELS}
        labels={PICKER_LABELS}
        onSelectProvider={noop}
        onSelectModel={noop}
        onToggleFavorite={noop}
        onChangeReasoningEffort={noop}
        onChangeServiceTier={noop}
        onChangePermissionMode={noop}
      />
    </div>
  ),
};

export const OpenLockedProvider: Story = {
  render: () => (
    <div className="flex min-h-112 items-end p-4">
      <ModelPicker
        defaultOpen
        lockedProvider
        provider="codex"
        modelId="gpt-5-4"
        providers={MULTI_PROVIDERS}
        models={MULTI_MODELS}
        favoriteModels={[{ provider: 'codex', modelId: 'gpt-5-4' }]}
        reasoningEffort="medium"
        reasoningOptions={EFFORT_OPTIONS}
        serviceTier="ultrafast"
        serviceTierOptions={TIER_OPTIONS}
        permissionMode="full_access"
        permissionLabels={PERMISSION_LABELS}
        labels={PICKER_LABELS}
        onSelectProvider={noop}
        onSelectModel={noop}
        onToggleFavorite={noop}
        onChangeReasoningEffort={noop}
        onChangeServiceTier={noop}
        onChangePermissionMode={noop}
      />
    </div>
  ),
};

export const OpenEmptyList: Story = {
  render: () => (
    <div className="flex min-h-112 items-end p-4">
      <ModelPicker
        defaultOpen
        provider="antigravity"
        modelId=""
        providers={MULTI_PROVIDERS}
        models={[]}
        reasoningOptions={[]}
        permissionMode="default"
        permissionLabels={PERMISSION_LABELS}
        labels={PICKER_LABELS}
        onSelectProvider={noop}
        onSelectModel={noop}
        onToggleFavorite={noop}
        onChangeReasoningEffort={noop}
        onChangePermissionMode={noop}
      />
    </div>
  ),
};

export const PermissionModeMenuOpen: Story = {
  render: function PermissionModeMenuOpenStory() {
    const [mode, setMode] = useState<PermissionModeChoice>('auto');
    return (
      <div className="flex min-h-56 items-end justify-end gap-6 p-6">
        <PermissionModePicker
          defaultOpen
          value={mode}
          emphasized
          labels={PERMISSION_LABELS}
          disabledModes={POLICY_DISABLED_MODES}
          onChange={setMode}
        />
      </div>
    );
  },
};
