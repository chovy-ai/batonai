import { describe, expect, it, vi } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { ComposerQueuePanel } from '../composer/composer-queue-panel';
import { ModelPicker } from './model-picker';
import { SessionSettingsBar } from './session-settings-bar';

describe('ModelPicker, SessionSettingsBar, and ComposerQueuePanel', () => {
  it('renders model trigger, settings controls, and queue panel actions', async () => {
    const onTogglePaused = vi.fn();
    const onEdit = vi.fn();
    const onMove = vi.fn();
    const onSendNow = vi.fn();
    const onRemove = vi.fn();

    const { container } = await renderUi(
      <div>
        <ModelPicker
          provider="claude"
          modelId="claude-sonnet-4"
          providers={[
            { id: 'claude', label: 'Claude', available: true },
            { id: 'codex', label: 'Codex', available: true },
          ]}
          models={[{ id: 'claude-sonnet-4', name: 'Claude Sonnet 4', description: 'Balanced' }]}
          labels={{
            searchPlaceholder: 'Search models',
            noModels: 'No models',
            selectModel: 'Select model',
          }}
          onSelectProvider={vi.fn()}
          onSelectModel={vi.fn()}
        />
        <SessionSettingsBar
          reasoningEffort="medium"
          reasoningOptions={[
            { id: 'low', label: 'Low' },
            { id: 'medium', label: 'Medium' },
          ]}
          serviceTier="standard"
          serviceTierOptions={[{ id: 'standard', label: 'Standard' }]}
          permissionMode="default"
          labels={{
            reasoningEffort: 'Reasoning effort',
            serviceTier: 'Service tier',
            permissionMode: 'Permission mode',
            permissionDefault: 'Ask',
            permissionAuto: 'Auto',
            permissionFullAccess: 'Full access',
          }}
          onChangeReasoningEffort={vi.fn()}
          onChangeServiceTier={vi.fn()}
          onChangePermissionMode={vi.fn()}
        />
        <ComposerQueuePanel
          paused={false}
          items={[
            { submissionId: 's1', text: 'First queued message', attachmentCount: 0 },
            { submissionId: 's2', text: 'Second queued message', attachmentCount: 0 },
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
          onTogglePaused={onTogglePaused}
          onEdit={onEdit}
          onMove={onMove}
          onSendNow={onSendNow}
          onRemove={onRemove}
        />
      </div>,
    );

    expect(container.textContent).toContain('Claude Sonnet 4');
    expect(container.textContent).toContain('First queued message');

    const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>('button'));
    buttons.find((btn) => btn.textContent?.includes('Pause'))?.click();
    expect(onTogglePaused).toHaveBeenCalledWith(true);

    container.querySelector<HTMLButtonElement>('button[aria-label="Edit"]')?.click();
    expect(onEdit).toHaveBeenCalledWith('s1');

    container.querySelector<HTMLButtonElement>('button[aria-label="Move down"]')?.click();
    expect(onMove).toHaveBeenCalledWith('s1', 1);

    container.querySelector<HTMLButtonElement>('button[aria-label="Send now"]')?.click();
    expect(onSendNow).toHaveBeenCalledWith('s1');

    container.querySelector<HTMLButtonElement>('button[aria-label="Remove"]')?.click();
    expect(onRemove).toHaveBeenCalledWith('s1');
  });
});
