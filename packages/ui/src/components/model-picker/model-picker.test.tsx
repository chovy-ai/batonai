import { describe, expect, it, vi } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { ComposerQueuePanel } from '../composer/composer-queue-panel';
import { resolveEffortGlyph, resolveServiceTierSpeed } from './effort-glyph-helpers';
import { ModelPicker } from './model-picker';
import { PermissionModePicker } from './permission-mode-picker';
import { SessionSettingsBar } from './session-settings-bar';

describe('ModelPicker, EffortGlyph, PermissionModePicker, and ComposerQueuePanel', () => {
  it('resolves effort glyph bars and service tier speed correctly', () => {
    const options = [
      { id: 'low', label: 'Low' },
      { id: 'medium', label: 'Medium' },
      { id: 'high', label: 'High' },
      { id: 'max', label: 'Max' },
    ];
    expect(resolveEffortGlyph(options, 'medium')).toEqual({
      count: 3,
      filled: 2,
      special: null,
      label: 'Medium',
    });
    expect(resolveEffortGlyph(options, 'max')).toEqual({
      count: 3,
      filled: 3,
      special: 'Max',
      label: 'Max',
    });
    expect(resolveServiceTierSpeed('fast')).toEqual({ fast: true, ultra: false });
    expect(resolveServiceTierSpeed('ultrafast')).toEqual({ fast: true, ultra: true });
    expect(resolveServiceTierSpeed('standard')).toEqual({ fast: false, ultra: false });
  });

  it('renders model trigger with EffortGlyph and FastBolt, settings controls, and queue panel folding', async () => {
    const onTogglePaused = vi.fn();
    const onEdit = vi.fn();
    const onCancelEdit = vi.fn();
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
            { id: 'codex', label: 'Codex', available: false, reason: 'CLI not signed in' },
          ]}
          models={[
            {
              id: 'claude-sonnet-4',
              name: 'Claude Sonnet 4',
              description: 'Balanced',
              isDefault: true,
            },
          ]}
          reasoningEffort="high"
          reasoningOptions={[
            { id: 'low', label: 'Low' },
            { id: 'medium', label: 'Medium', isDefault: true },
            { id: 'high', label: 'High', description: 'Deeper reasoning' },
          ]}
          serviceTier="fast"
          serviceTierOptions={[
            { id: 'standard', label: 'Standard' },
            { id: 'fast', label: 'Fast', description: 'Priority throughput' },
          ]}
          labels={{
            searchPlaceholder: 'Search models',
            noModels: 'No models',
            selectModel: 'Select model',
            reasoningEffort: 'Effort',
            serviceTier: 'Speed',
          }}
          onSelectProvider={vi.fn()}
          onSelectModel={vi.fn()}
          onToggleFavorite={vi.fn()}
          onChangeReasoningEffort={vi.fn()}
          onChangeServiceTier={vi.fn()}
        />
        <PermissionModePicker
          value="auto"
          labels={{
            permissionMode: 'Permissions',
            permissionDefault: 'Ask',
            permissionAuto: 'Auto',
            permissionFullAccess: 'Full access',
          }}
          onChange={vi.fn()}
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
          editingSubmissionId="s1"
          items={[
            { submissionId: 's1', text: 'First queued message', attachmentCount: 1 },
            { submissionId: 's2', text: 'Second queued message', attachmentCount: 0 },
            { submissionId: 's3', text: 'Third queued message', attachmentCount: 0 },
            { submissionId: 's4', text: 'Fourth queued message', attachmentCount: 0 },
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
            cancelEdit: 'Cancel',
            showAll: 'Show all 4',
            showLess: 'Show less',
          }}
          onTogglePaused={onTogglePaused}
          onEdit={onEdit}
          onCancelEdit={onCancelEdit}
          onMove={onMove}
          onSendNow={onSendNow}
          onRemove={onRemove}
        />
      </div>,
    );

    expect(container.textContent).toContain('Claude Sonnet 4');
    expect(container.querySelector('[data-composer-effort-glyph="true"]')).not.toBeNull();
    expect(container.textContent).toContain('First queued message');
    expect(container.textContent).not.toContain('Fourth queued message');
    expect(container.textContent).toContain('Show all 4');

    const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>('button'));
    buttons.find((btn) => btn.textContent?.includes('Pause'))?.click();
    expect(onTogglePaused).toHaveBeenCalledWith(true);

    buttons.find((btn) => btn.textContent?.trim() === 'Cancel')?.click();
    expect(onCancelEdit).toHaveBeenCalledTimes(1);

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
