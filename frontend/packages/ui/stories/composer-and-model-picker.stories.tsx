import {
  Button,
  ComposerAttachButton,
  ComposerAttachments,
  ComposerEditor,
  ComposerQueuePanel,
  ComposerShell,
  ComposerTriggerMenu,
  ImageLightbox,
  ModelPicker,
  type ModelProviderId,
  type PermissionModeChoice,
  PermissionModePicker,
  SharedTooltipProvider,
} from '@batonai/ui/components';
import { Folder, Gauge } from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { ComposerPrimaryActions } from '../src/components/composer/composer-primary-actions';
import { EffortGlyph } from '../src/components/model-picker/effort-glyph';
import { FastBolt } from '../src/components/model-picker/fast-bolt';

const meta: Meta<typeof ComposerShell> = {
  title: 'Workspace/ComposerAndModelPicker',
  component: ComposerShell,
  decorators: [
    (Story) => (
      <SharedTooltipProvider>
        <div className="min-h-64 bg-background p-8">
          <Story />
        </div>
      </SharedTooltipProvider>
    ),
  ],
};

export default meta;

type Story = StoryObj<typeof ComposerShell>;

const noop = () => undefined;

const SAMPLE_IMAGE_A =
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><rect width="160" height="160" fill="%233b82f6"/><circle cx="80" cy="80" r="44" fill="%2393c5fd"/></svg>';
const SAMPLE_IMAGE_B =
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><rect width="160" height="160" fill="%2310b981"/><rect x="36" y="36" width="88" height="88" rx="16" fill="%236ee7b7"/></svg>';

const SAMPLE_MODELS = [
  {
    id: 'claude-sonnet-4',
    name: 'Claude Sonnet 4',
    provider: 'claude' as const,
    description: 'Balanced speed and coding intelligence',
    isDefault: true,
  },
  {
    id: 'claude-opus-4',
    name: 'Claude Opus 4',
    provider: 'claude' as const,
    description: 'Maximum depth for architecture and complex refactors',
  },
  {
    id: 'claude-haiku-4',
    name: 'Claude Haiku 4',
    provider: 'claude' as const,
    description: 'Ultra-fast lightweight edits and lookups',
  },
];

const SAMPLE_EFFORTS = [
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

const SAMPLE_TIERS = [
  { id: 'standard', label: 'Standard', description: 'Standard response latency' },
  { id: 'fast', label: 'Fast', description: 'Priority throughput' },
  { id: 'ultrafast', label: 'Ultrafast', description: 'Lowest latency tier' },
];

const PRIMARY_LABELS = {
  send: 'Send',
  sending: 'Submitting message',
  sendingWhenReady: 'Sending when ready',
  stop: 'Stop generating',
  stopping: 'Stopping…',
  steer: 'Steer current turn',
  queue: 'Queue message',
  saveEdit: 'Save changes',
  resume: 'Resume thread',
  steerTooltip: 'Click to steer, ⌘-click or Alt+Enter to queue',
  queueTooltip: 'Click to queue, ⌘-click or Alt+Enter to steer',
  compact: 'Compact',
  keep: 'Keep',
};

const PERMISSION_LABELS = {
  permissionMode: 'Permissions',
  permissionDefault: 'Ask',
  permissionAuto: 'Auto',
  permissionFullAccess: 'Full access',
};

const QUEUE_LABELS = {
  title: 'Queued',
  paused: 'Paused',
  pause: 'Pause',
  resume: 'Resume',
  edit: 'Edit',
  moveUp: 'Move up',
  moveDown: 'Move down',
  sendNow: 'Send now',
  steerNow: 'Steer now',
  remove: 'Remove',
  cancelEdit: 'Cancel',
  showAll: 'Show all 5',
  showLess: 'Show less',
};

export const GlassComposerWithDrawers: Story = {
  render: function GlassComposerWithDrawersStory() {
    const [text, setText] = useState(
      'Refactor @packages/ui/src/tokens.css and keep glass seams aligned:\n```ts\nexport const drawerInset = "1.375rem";\n```',
    );
    const [quote, setQuote] = useState<string | undefined>(
      'We should unify attached drawers under ComposerBannerSurface so dark-mode seams stay crisp.',
    );
    const [editing, setEditing] = useState(true);
    return (
      <div className="flex flex-col gap-6">
        <ComposerShell
          cwd="/Users/demo/batonai"
          editBanner={
            editing
              ? {
                  label: 'Editing queued message',
                  cancelLabel: 'Cancel',
                  onCancel: () => setEditing(false),
                }
              : undefined
          }
          quoteBanner={
            quote
              ? {
                  text: quote,
                  clearLabel: 'Clear quote',
                  onClear: () => setQuote(undefined),
                }
              : undefined
          }
          editor={
            <ComposerEditor
              value={text}
              placeholder="Ask anything… Use @ for files or / for commands"
              isEditing={editing}
              mentionPaths={[{ path: 'packages/ui/src/tokens.css', kind: 'file' }]}
              onChange={setText}
              onSubmit={noop}
              onCancelEdit={() => setEditing(false)}
            />
          }
          leadingActions={<ComposerAttachButton label="Attach file" onSelectFiles={noop} />}
          primaryActions={{
            isRunning: false,
            canSend: text.trim().length > 0,
            isEditing: editing,
            labels: PRIMARY_LABELS,
            onSubmit: noop,
            onInterrupt: noop,
          }}
        />
        <ComposerShell
          cwd="/Users/demo/batonai"
          dragActive
          editor={
            <ComposerEditor
              value=""
              placeholder="Drop files anywhere onto the glass card…"
              onChange={noop}
              onSubmit={noop}
            />
          }
          leadingActions={<ComposerAttachButton label="Attach file" onSelectFiles={noop} />}
          primaryActions={{
            isRunning: false,
            canSend: false,
            labels: PRIMARY_LABELS,
            onSubmit: noop,
            onInterrupt: noop,
          }}
        />
      </div>
    );
  },
};

export const TwoTierAttachments: Story = {
  render: function TwoTierAttachmentsStory() {
    const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
    return (
      <>
        <ComposerShell
          cwd="/Users/demo/batonai"
          attachments={
            <ComposerAttachments
              items={[
                {
                  id: 'img-1',
                  name: 'composer-light.png',
                  kind: 'image',
                  previewUrl: SAMPLE_IMAGE_A,
                },
                {
                  id: 'img-2',
                  name: 'uploading.png',
                  kind: 'image',
                  previewUrl: SAMPLE_IMAGE_B,
                  uploadProgress: 0.64,
                },
                {
                  id: 'img-prep',
                  name: 'preparing-shot.heic',
                  kind: 'image',
                  previewUrl: SAMPLE_IMAGE_A,
                  preparing: true,
                  nonPersisted: true,
                },
                {
                  id: 'img-3',
                  name: 'failed-shot.png',
                  kind: 'image',
                  previewUrl: SAMPLE_IMAGE_B,
                  uploadError: 'Network timeout',
                },
                {
                  id: 'vid-1',
                  name: 'repro-recording.mp4',
                  kind: 'video',
                  previewUrl: SAMPLE_IMAGE_A,
                },
                { id: 'file-1', name: 'architecture-spec.pdf', kind: 'file', sizeBytes: 248_320 },
                {
                  id: 'file-2',
                  name: 'metrics-export.csv',
                  kind: 'file',
                  sizeBytes: 84_100,
                  uploadProgress: 0.42,
                },
                {
                  id: 'file-3',
                  name: 'broken-archive.zip',
                  kind: 'file',
                  sizeBytes: 1_920_000,
                  uploadError: 'Upload timed out',
                },
                {
                  id: 'file-4',
                  name: 'stale-draft-attachment.json',
                  kind: 'file',
                  needsReattach: true,
                  canReattach: true,
                },
                {
                  id: 'paste-1',
                  name: 'pasted-stacktrace.txt',
                  kind: 'pasted',
                  sizeBytes: 14_600,
                  pastedText:
                    'Error: ECONNREFUSED 127.0.0.1:4190\n  at Socket.onError (daemon.ts:42)',
                },
              ]}
              removeLabel="Remove attachment"
              retryLabel="Retry upload"
              onRemove={noop}
              onRetryUpload={noop}
              onPreviewFile={noop}
              onPreviewImage={(src) => setLightboxSrc(src)}
            />
          }
          editor={
            <ComposerEditor
              value="Compare the screenshots, watch the repro clip, and inspect the pasted trace."
              placeholder="Ask anything…"
              onChange={noop}
              onSubmit={noop}
            />
          }
          leadingActions={
            <ComposerAttachButton
              label="Attach files or folder"
              onSelectFiles={noop}
              onPickFolder={noop}
            />
          }
          primaryActions={{
            isRunning: false,
            canSend: true,
            labels: PRIMARY_LABELS,
            onSubmit: noop,
            onInterrupt: noop,
          }}
        />
        <ImageLightbox
          images={lightboxSrc ? [{ src: lightboxSrc, alt: 'Attachment preview' }] : undefined}
          onClose={() => setLightboxSrc(null)}
        />
      </>
    );
  },
};

export const PrimaryActionsMatrix: Story = {
  render: function PrimaryActionsMatrixStory() {
    const [keepFull, setKeepFull] = useState(false);
    return (
      <div className="mx-auto grid max-w-3xl grid-cols-2 gap-4 rounded-2xl border border-border bg-card p-6">
        <div className="flex items-center justify-between rounded-lg border border-border/70 px-3 py-2 text-xs">
          <span>Idle disabled</span>
          <ComposerPrimaryActions
            isRunning={false}
            canSend={false}
            labels={PRIMARY_LABELS}
            onSubmit={noop}
            onInterrupt={noop}
          />
        </div>
        <div className="flex items-center justify-between rounded-lg border border-border/70 px-3 py-2 text-xs">
          <span>Idle ready</span>
          <ComposerPrimaryActions
            isRunning={false}
            canSend={true}
            labels={PRIMARY_LABELS}
            onSubmit={noop}
            onInterrupt={noop}
          />
        </div>
        <div className="flex items-center justify-between rounded-lg border border-border/70 px-3 py-2 text-xs">
          <span>Resume thread</span>
          <ComposerPrimaryActions
            isRunning={false}
            canSend={false}
            canResume={true}
            labels={PRIMARY_LABELS}
            onSubmit={noop}
            onResume={noop}
            onInterrupt={noop}
          />
        </div>
        <div className="flex items-center justify-between gap-2 rounded-lg border border-border/70 px-3 py-2 text-xs">
          <span className="whitespace-nowrap">Compact before send</span>
          <ComposerPrimaryActions
            isRunning={false}
            canSend={true}
            compactTokensLabel="128k"
            keepFullHistory={keepFull}
            labels={PRIMARY_LABELS}
            onSubmit={noop}
            onToggleKeepFullHistory={() => setKeepFull((prev) => !prev)}
            onInterrupt={noop}
          />
        </div>
        <div className="flex items-center justify-between rounded-lg border border-border/70 px-3 py-2 text-xs">
          <span>Running stop only</span>
          <ComposerPrimaryActions
            isRunning={true}
            canSend={false}
            stopShortcutLabel="Esc"
            labels={PRIMARY_LABELS}
            onSubmit={noop}
            onInterrupt={noop}
          />
        </div>
        <div className="flex items-center justify-between rounded-lg border border-border/70 px-3 py-2 text-xs">
          <span>Running steer</span>
          <ComposerPrimaryActions
            isRunning={true}
            canSend={true}
            runningAction="steer"
            alternateShortcutLabel="Alt+Enter"
            labels={PRIMARY_LABELS}
            onSubmit={noop}
            onAlternateSubmit={noop}
            onInterrupt={noop}
          />
        </div>
        <div className="flex items-center justify-between rounded-lg border border-border/70 px-3 py-2 text-xs">
          <span>Running queue</span>
          <ComposerPrimaryActions
            isRunning={true}
            canSend={true}
            runningAction="queue"
            alternateShortcutLabel="Alt+Enter"
            labels={PRIMARY_LABELS}
            onSubmit={noop}
            onAlternateSubmit={noop}
            onInterrupt={noop}
          />
        </div>
        <div className="flex items-center justify-between rounded-lg border border-border/70 px-3 py-2 text-xs">
          <span>Running queue-only (no steer)</span>
          <ComposerPrimaryActions
            isRunning={true}
            canSend={true}
            canSteer={false}
            runningAction="steer"
            labels={PRIMARY_LABELS}
            onSubmit={noop}
            onInterrupt={noop}
          />
        </div>
        <div className="flex items-center justify-between rounded-lg border border-border/70 px-3 py-2 text-xs">
          <span>Editing queued</span>
          <ComposerPrimaryActions
            isRunning={false}
            canSend={true}
            isEditing={true}
            labels={PRIMARY_LABELS}
            onSubmit={noop}
            onInterrupt={noop}
          />
        </div>
        <div className="flex items-center justify-between rounded-lg border border-border/70 px-3 py-2 text-xs">
          <span>Sending / held spinner</span>
          <ComposerPrimaryActions
            isRunning={false}
            canSend={true}
            isSendHeld={true}
            labels={PRIMARY_LABELS}
            onSubmit={noop}
            onInterrupt={noop}
          />
        </div>
      </div>
    );
  },
};

export const AttachedTriggerMenus: Story = {
  render: () => (
    <div className="flex flex-col gap-10 pt-4">
      <ComposerShell
        triggerMenu={
          <ComposerTriggerMenu
            open={true}
            activeIndex={1}
            emptyLabel="No files"
            items={[
              { id: 'd1', label: 'packages/ui/src/components', badge: 'Folder', kind: 'directory' },
              {
                id: 'f1',
                label: 'packages/ui/src/components/composer/composer-shell.tsx',
                kind: 'file',
              },
              {
                id: 'f2',
                label: 'packages/ui/src/components/composer/composer-banner.tsx',
                kind: 'file',
              },
            ]}
            onSelect={noop}
          />
        }
        editor={
          <ComposerEditor
            value="@packages/ui/"
            placeholder="Ask anything…"
            onChange={noop}
            onSubmit={noop}
          />
        }
      />
      <ComposerShell
        triggerMenu={
          <ComposerTriggerMenu
            open={true}
            activeIndex={0}
            emptyLabel="No commands"
            items={[
              {
                id: 'cmd:compact',
                label: '/compact',
                description: 'Compact earlier conversation context',
                badge: 'Command',
                kind: 'command',
              },
              {
                id: 'skill:review',
                label: '/code-review',
                description: 'Run structured diff review across modified files',
                badge: 'Skill',
                kind: 'skill',
              },
            ]}
            onSelect={noop}
          />
        }
        editor={
          <ComposerEditor value="/" placeholder="Ask anything…" onChange={noop} onSubmit={noop} />
        }
      />
    </div>
  ),
};

export const ThreeColumnModelPicker: Story = {
  render: function ThreeColumnModelPickerStory() {
    const [provider, setProvider] = useState<ModelProviderId>('claude');
    const [modelId, setModelId] = useState('claude-sonnet-4');
    const [effort, setEffort] = useState('high');
    const [tier, setTier] = useState('fast');
    const [permission, setPermission] = useState<PermissionModeChoice>('auto');
    const [favorites, setFavorites] = useState([
      { provider: 'claude' as ModelProviderId, modelId: 'claude-sonnet-4' },
    ]);

    const toggleFavorite = (prov: ModelProviderId, id: string) => {
      setFavorites((prev) =>
        prev.some((f) => f.provider === prov && f.modelId === id)
          ? prev.filter((f) => !(f.provider === prov && f.modelId === id))
          : [...prev, { provider: prov, modelId: id }],
      );
    };

    return (
      <div className="flex flex-col gap-6 pt-96">
        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span>Effort glyphs:</span>
            <EffortGlyph count={3} filled={1} />
            <EffortGlyph count={3} filled={2} />
            <EffortGlyph count={3} filled={3} />
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span>Speed bolts:</span>
            <FastBolt ultra={false} />
            <FastBolt ultra={true} />
          </span>
        </div>

        <ModelPicker
          defaultOpen
          provider={provider}
          modelId={modelId}
          providers={[
            { id: 'claude', label: 'Claude', available: true },
            { id: 'codex', label: 'Codex', available: true },
            {
              id: 'antigravity',
              label: 'Antigravity',
              available: false,
              reason: 'CLI not signed in',
            },
          ]}
          models={SAMPLE_MODELS}
          favoriteModels={favorites}
          reasoningEffort={effort}
          reasoningOptions={SAMPLE_EFFORTS}
          serviceTier={tier}
          serviceTierOptions={SAMPLE_TIERS}
          permissionMode={permission}
          permissionLabels={PERMISSION_LABELS}
          labels={{
            searchPlaceholder: 'Search models…',
            noModels: 'No matching models',
            noFavorites: 'No favorite models yet',
            selectModel: 'Select model',
            reasoningEffort: 'Effort',
            serviceTier: 'Speed',
          }}
          onSelectProvider={setProvider}
          onSelectModel={setModelId}
          onToggleFavorite={toggleFavorite}
          onChangeReasoningEffort={setEffort}
          onChangeServiceTier={setTier}
          onChangePermissionMode={setPermission}
        />
      </div>
    );
  },
};

export const ContextStripAndPermissions: Story = {
  render: function ContextStripStory() {
    const [permission, setPermission] = useState<PermissionModeChoice>('default');
    return (
      <div className="pt-40">
        <ComposerShell
          editor={
            <ComposerEditor value="" placeholder="Ask anything…" onChange={noop} onSubmit={noop} />
          }
          leadingActions={<ComposerAttachButton label="Attach file" onSelectFiles={noop} />}
          contextStrip={
            <>
              <Button
                variant="ghost"
                size="xs"
                className="h-6 gap-1.5 px-1.5 text-muted-foreground"
              >
                <Folder className="size-3.5 opacity-75" aria-hidden />
                <span className="font-mono text-xs">batonai-t3-ui-port</span>
              </Button>
              <div className="flex items-center gap-2">
                <span className="inline-flex h-6 items-center gap-1 px-1.5 text-xs text-muted-foreground tabular-nums">
                  <Gauge className="size-3 opacity-75" aria-hidden />
                  <span>24%</span>
                </span>
                <PermissionModePicker
                  value={permission}
                  labels={PERMISSION_LABELS}
                  onChange={setPermission}
                />
              </div>
            </>
          }
        />
      </div>
    );
  },
};

export const QueuedSubmissionsDrawer: Story = {
  render: function QueuedSubmissionsStory() {
    const [paused, setPaused] = useState(true);
    const [editingId, setEditingId] = useState<string | undefined>('q1');
    return (
      <div className="flex flex-col gap-10">
        <div>
          <ComposerQueuePanel
            paused={paused}
            pauseReason="Paused automatically after tool failure"
            isRunning={true}
            editingSubmissionId={editingId}
            steerShortcutKeyParts={['⌘', 'Enter']}
            items={[
              {
                submissionId: 'q1',
                text: 'Verify glass seam contrast in dark theme screenshots',
                attachmentCount: 4,
                thumbnails: [
                  { id: 't1', name: 'light.png', previewUrl: SAMPLE_IMAGE_A },
                  { id: 't2', name: 'dark.png', previewUrl: SAMPLE_IMAGE_B },
                  { id: 't3', name: 'hover.png', previewUrl: SAMPLE_IMAGE_A },
                  { id: 't4', name: 'focus.png', previewUrl: SAMPLE_IMAGE_B },
                ],
              },
              {
                submissionId: 'q2',
                text: 'Run pnpm biome check and arch-check across all packages',
                attachmentCount: 0,
                pending: true,
              },
            ]}
            labels={QUEUE_LABELS}
            onTogglePaused={setPaused}
            onEdit={setEditingId}
            onCancelEdit={() => setEditingId(undefined)}
            onMove={noop}
            onSendNow={noop}
            onRemove={noop}
            onPreviewImage={noop}
          />
          <ComposerShell
            editor={
              <ComposerEditor
                value="Verify glass seam contrast in dark theme screenshots"
                placeholder="Ask anything…"
                onChange={noop}
                onSubmit={noop}
              />
            }
            leadingActions={<ComposerAttachButton label="Attach file" onSelectFiles={noop} />}
            primaryActions={{
              isRunning: true,
              canSend: true,
              isEditing: Boolean(editingId),
              labels: PRIMARY_LABELS,
              onSubmit: noop,
              onInterrupt: noop,
            }}
          />
        </div>

        <div>
          <ComposerQueuePanel
            paused={false}
            isRunning={false}
            steerShortcutKeyParts={['⌘', 'Enter']}
            items={[
              {
                submissionId: 'single-1',
                text: 'Single queued follow-up waiting for current turn',
                attachmentCount: 1,
                thumbnails: [{ id: 's1', name: 'single.png', previewUrl: SAMPLE_IMAGE_B }],
              },
            ]}
            labels={QUEUE_LABELS}
            onTogglePaused={noop}
            onEdit={noop}
            onMove={noop}
            onSendNow={noop}
            onRemove={noop}
            onPreviewImage={noop}
          />
          <ComposerShell
            editor={
              <ComposerEditor
                value=""
                placeholder="Ask anything…"
                onChange={noop}
                onSubmit={noop}
              />
            }
            leadingActions={<ComposerAttachButton label="Attach file" onSelectFiles={noop} />}
            primaryActions={{
              isRunning: false,
              canSend: false,
              labels: PRIMARY_LABELS,
              onSubmit: noop,
              onInterrupt: noop,
            }}
          />
        </div>

        <div>
          <ComposerQueuePanel
            paused={false}
            isRunning={false}
            items={[
              { submissionId: 'f1', text: 'Step 1: Audit token variables', attachmentCount: 0 },
              { submissionId: 'f2', text: 'Step 2: Align ModelPicker columns', attachmentCount: 1 },
              {
                submissionId: 'f3',
                text: 'Step 3: Wire Context Strip switcher',
                attachmentCount: 0,
              },
              { submissionId: 'f4', text: 'Step 4: Add Storybook scenarios', attachmentCount: 0 },
              { submissionId: 'f5', text: 'Step 5: Verify Biome and Vitest', attachmentCount: 0 },
            ]}
            labels={QUEUE_LABELS}
            onTogglePaused={noop}
            onEdit={noop}
            onMove={noop}
            onSendNow={noop}
            onRemove={noop}
          />
          <ComposerShell
            editor={
              <ComposerEditor
                value=""
                placeholder="Ask anything…"
                onChange={noop}
                onSubmit={noop}
              />
            }
          />
        </div>
      </div>
    );
  },
};
