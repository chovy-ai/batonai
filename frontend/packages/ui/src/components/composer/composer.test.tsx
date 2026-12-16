import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { ContextChip } from '../context-chip/context-chip';
import { ContextChipLabel } from '../context-chip/context-chip-label';
import { ComposerAttachButton } from './composer-attach-button';
import { ComposerAttachments } from './composer-attachments';
import { ComposerBanner } from './composer-banner';
import { toComposerEditorHtml } from './composer-editor-helpers';
import {
  detectComposerTrigger,
  formatAttachmentBytes,
  PASTE_COLLAPSE_CHAR_LIMIT,
  replaceComposerTrigger,
  shouldCollapsePaste,
  splitMentionDirectoryQuery,
} from './composer-helpers';
import { formatMentionDisplayLabel } from './composer-inline-mention';
import { ComposerPrimaryActions } from './composer-primary-actions';
import { ComposerQueuePanel } from './composer-queue-panel';
import { ComposerShell } from './composer-shell';
import { ComposerTriggerMenu } from './composer-trigger-menu';

describe('Composer helpers and components', () => {
  it('detects large pastes, @ mentions, subdirectory queries, byte formatting, and / commands', () => {
    expect(shouldCollapsePaste('a'.repeat(PASTE_COLLAPSE_CHAR_LIMIT))).toBe(true);
    expect(shouldCollapsePaste('short')).toBe(false);
    expect(formatAttachmentBytes(512)).toBe('512 B');
    expect(formatAttachmentBytes(2048)).toBe('2.0 KB');
    expect(formatAttachmentBytes(3 * 1024 * 1024)).toBe('3.0 MB');
    expect(splitMentionDirectoryQuery('packages/ui/com')).toEqual({
      dirPrefix: 'packages/ui',
      filterTerm: 'com',
    });
    expect(splitMentionDirectoryQuery('readme')).toEqual({
      dirPrefix: '',
      filterTerm: 'readme',
    });

    const mention = detectComposerTrigger('inspect @src/app', 16);
    expect(mention).toEqual({
      kind: 'mention',
      query: 'src/app',
      startOffset: 8,
      endOffset: 16,
    });
    expect(
      mention ? replaceComposerTrigger('inspect @src/app', mention, '@src/app.tsx ') : '',
    ).toBe('inspect @src/app.tsx ');

    const command = detectComposerTrigger('/comp', 5);
    expect(command).toEqual({
      kind: 'command',
      query: 'comp',
      startOffset: 0,
      endOffset: 5,
    });
  });

  it('renders glass shell with quote/edit drawers, two-tier attachments, and trigger menu', async () => {
    const onRemove = vi.fn();
    const onPreview = vi.fn();
    const onSelect = vi.fn();
    const onClearQuote = vi.fn();
    const onCancelEdit = vi.fn();

    const { container } = await renderUi(
      <ComposerShell
        cwd="/workspace/batonai"
        dragActive
        editBanner={{
          label: 'Editing queued message',
          cancelLabel: 'Cancel',
          onCancel: onCancelEdit,
        }}
        quoteBanner={{
          text: 'Selected reply snippet from assistant',
          clearLabel: 'Clear quote',
          onClear: onClearQuote,
        }}
        triggerMenu={
          <ComposerTriggerMenu
            open={true}
            activeIndex={0}
            emptyLabel="No matches"
            items={[
              {
                id: 'compact',
                label: '/compact',
                description: 'Compact history',
                badge: 'Command',
                kind: 'command',
              },
            ]}
            onSelect={onSelect}
          />
        }
        attachments={
          <ComposerAttachments
            items={[
              {
                id: 'img1',
                name: 'shot.png',
                kind: 'image',
                previewUrl: 'data:image/png;base64,iVBORw0KGgo=',
              },
              { id: 'f1', name: 'notes.md', kind: 'file', sizeBytes: 4096 },
            ]}
            removeLabel="Remove attachment"
            onRemove={onRemove}
            onPreviewImage={onPreview}
          />
        }
        leadingActions={<ComposerAttachButton label="Attach file" onSelectFiles={vi.fn()} />}
        editor={<div>Editor area</div>}
      />,
    );

    expect(container.textContent).toContain('/workspace/batonai');
    expect(container.textContent).toContain('Editing queued message');
    expect(container.textContent).toContain('Selected reply snippet from assistant');
    expect(container.textContent).toContain('4.0 KB');
    expect(container.querySelector('[data-drag-over="true"]')).not.toBeNull();

    container.querySelector<HTMLButtonElement>('button[aria-label="Clear quote"]')?.click();
    expect(onClearQuote).toHaveBeenCalledTimes(1);

    container.querySelector<HTMLButtonElement>('button[aria-label="shot.png"]')?.click();
    expect(onPreview).toHaveBeenCalledWith('data:image/png;base64,iVBORw0KGgo=', 'shot.png', 0);

    container.querySelector<HTMLButtonElement>('button[role="option"]')?.click();
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'compact' }));

    const removeButtons = container.querySelectorAll<HTMLButtonElement>(
      'button[aria-label="Remove attachment"]',
    );
    removeButtons[1]?.click();
    expect(onRemove).toHaveBeenCalledWith('f1', 'file');
  });

  it('switches ComposerPrimaryActions across stop, steer, queue, and edit states', async () => {
    const onSubmit = vi.fn();
    const onAlternate = vi.fn();
    const onInterrupt = vi.fn();
    const labels = {
      send: 'Send',
      stop: 'Stop',
      stopping: 'Stopping…',
      steer: 'Steer',
      queue: 'Queue',
      saveEdit: 'Save',
    };

    const { container: runningEmpty } = await renderUi(
      <ComposerPrimaryActions
        isRunning={true}
        canSend={false}
        labels={labels}
        onSubmit={onSubmit}
        onInterrupt={onInterrupt}
      />,
    );
    const stopBtn = runningEmpty.querySelector<HTMLButtonElement>(
      '[data-slot="composer-stop-button"]',
    );
    expect(stopBtn).not.toBeNull();
    expect(runningEmpty.querySelector('[data-slot="composer-submit-button"]')).toBeNull();
    act(() => {
      stopBtn?.click();
    });
    expect(onInterrupt).toHaveBeenCalledTimes(1);

    const { container: runningSteer } = await renderUi(
      <ComposerPrimaryActions
        isRunning={true}
        canSend={true}
        runningAction="steer"
        labels={labels}
        onSubmit={onSubmit}
        onAlternateSubmit={onAlternate}
        onInterrupt={onInterrupt}
      />,
    );
    const steerBtn = runningSteer.querySelector<HTMLButtonElement>(
      '[data-slot="composer-submit-button"]',
    );
    expect(steerBtn?.dataset.dispatchMode).toBe('steer');
    expect(runningSteer.querySelector('[data-slot="composer-stop-button"]')).toBeNull();
    steerBtn?.click();
    expect(onSubmit).toHaveBeenCalledTimes(1);

    const onResume = vi.fn();
    const onToggleKeepFullHistory = vi.fn();
    const { container: extraStates } = await renderUi(
      <div>
        <ComposerPrimaryActions
          isRunning={true}
          canSend={true}
          canSteer={false}
          runningAction="steer"
          labels={labels}
          onSubmit={onSubmit}
          onInterrupt={onInterrupt}
        />
        <ComposerPrimaryActions
          isRunning={false}
          canSend={false}
          canResume={true}
          labels={{ ...labels, resume: 'Resume thread' }}
          onSubmit={onSubmit}
          onResume={onResume}
          onInterrupt={onInterrupt}
        />
        <ComposerPrimaryActions
          isRunning={false}
          canSend={true}
          compactTokensLabel="128k"
          keepFullHistory={false}
          labels={labels}
          onSubmit={onSubmit}
          onToggleKeepFullHistory={onToggleKeepFullHistory}
          onInterrupt={onInterrupt}
        />
      </div>,
    );
    const buttons = extraStates.querySelectorAll<HTMLButtonElement>(
      '[data-slot="composer-submit-button"]',
    );
    expect(buttons[0]?.dataset.dispatchMode).toBe('queue');
    expect(buttons[1]?.dataset.dispatchMode).toBe('resume');
    buttons[1]?.click();
    expect(onResume).toHaveBeenCalledTimes(1);
    extraStates.querySelector<HTMLButtonElement>('[data-slot="composer-compact-toggle"]')?.click();
    expect(onToggleKeepFullHistory).toHaveBeenCalledTimes(1);
  });

  it('supports video/preparing/reattach attachments, attach folder menu, and queue panel semantics', async () => {
    const onRemove = vi.fn();
    const onRetry = vi.fn();
    const onPreviewFile = vi.fn();
    const onPickFolder = vi.fn();

    const { container } = await renderUi(
      <div>
        <ComposerAttachButton
          label="Attach files or folder"
          onSelectFiles={vi.fn()}
          onPickFolder={onPickFolder}
        />
        <ComposerAttachments
          items={[
            {
              id: 'vid1',
              name: 'demo.mp4',
              kind: 'video',
              previewUrl: 'data:image/png;base64,iVBORw0KGgo=',
            },
            {
              id: 'prep1',
              name: 'compressing.png',
              kind: 'image',
              previewUrl: 'data:image/png;base64,iVBORw0KGgo=',
              preparing: true,
              nonPersisted: true,
            },
            {
              id: 'err1',
              name: 'broken.png',
              kind: 'image',
              previewUrl: 'data:image/png;base64,iVBORw0KGgo=',
              uploadError: 'Upload failed',
            },
            {
              id: 'doc1',
              name: 'design.pdf',
              kind: 'file',
              sizeBytes: 12_288,
            },
            {
              id: 'reattach1',
              name: 'stale.csv',
              kind: 'file',
              needsReattach: true,
              canReattach: true,
            },
          ]}
          removeLabel="Remove attachment"
          retryLabel="Retry upload"
          onRemove={onRemove}
          onRetryUpload={onRetry}
          onPreviewFile={onPreviewFile}
        />
        <ComposerQueuePanel
          paused={false}
          isRunning={true}
          steerShortcutKeyParts={['⌘', 'Enter']}
          items={[
            {
              submissionId: 'only-1',
              text: 'Single queued follow-up',
              attachmentCount: 4,
              thumbnails: [
                { id: 't1', name: '1.png', previewUrl: 'data:image/png;base64,iVBORw0KGgo=' },
                { id: 't2', name: '2.png', previewUrl: 'data:image/png;base64,iVBORw0KGgo=' },
                { id: 't3', name: '3.png', previewUrl: 'data:image/png;base64,iVBORw0KGgo=' },
                { id: 't4', name: '4.png', previewUrl: 'data:image/png;base64,iVBORw0KGgo=' },
              ],
            },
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
            steerNow: 'Steer now',
            remove: 'Remove',
          }}
          onTogglePaused={vi.fn()}
          onEdit={vi.fn()}
          onMove={vi.fn()}
          onSendNow={vi.fn()}
          onRemove={vi.fn()}
        />
      </div>,
    );

    expect(container.querySelector('[data-slot="composer-video-tile"]')).not.toBeNull();
    expect(container.textContent).toContain('Preparing');
    expect(container.textContent).toContain('Attach again');
    expect(container.textContent).toContain('+1');
    expect(container.querySelector('[data-slot="kbd-group"]')).not.toBeNull();
    expect(container.querySelector('button[aria-label="Move up"]')).toBeNull();

    container.querySelector<HTMLButtonElement>('button[aria-label="Retry upload"]')?.click();
    expect(onRetry).toHaveBeenCalledWith('err1');

    const docBtn = Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find(
      (btn) => btn.textContent?.trim() === 'design.pdf',
    );
    docBtn?.click();
    expect(onPreviewFile).toHaveBeenCalledWith('doc1');
  });

  it('renders inline @file, @directory, and /skill mention pills and compact display labels', () => {
    expect(formatMentionDisplayLabel('packages/ui/src/tokens.css', 'file')).toBe('tokens.css');
    expect(formatMentionDisplayLabel('packages/ui/src/', 'directory')).toBe('src');
    expect(formatMentionDisplayLabel('review', 'skill')).toBe('review');

    const html = toComposerEditorHtml(
      'Run /review on @packages/ui/src/tokens.css',
      [{ path: 'packages/ui/src/tokens.css', kind: 'file' }],
      ['review'],
    );
    expect(html).toContain('data-composer-mention="true" data-path="review" data-kind="skill"');
    expect(html).toContain(
      'data-composer-mention="true" data-path="packages/ui/src/tokens.css" data-kind="file"',
    );
  });

  it('syncs trigger menu pointer highlight, alert banners, and ContextChip variants', async () => {
    const onActiveIndexChange = vi.fn();
    const { container } = await renderUi(
      <div>
        <ComposerBanner
          variant="warning"
          label="Context window high"
          description="Run /compact soon"
        />
        <ComposerTriggerMenu
          open={true}
          listId="test-listbox"
          activeIndex={0}
          emptyLabel="No matches"
          onActiveIndexChange={onActiveIndexChange}
          onSelect={vi.fn()}
          items={[
            {
              id: '1',
              label: '/compact',
              description: 'Compact',
              badge: 'Command',
              kind: 'command',
            },
            { id: '2', label: '/review', description: 'Review', badge: 'Skill', kind: 'skill' },
          ]}
        />
        <ContextChip kind="pr-merged">
          <ContextChipLabel>PR 389</ContextChipLabel>
        </ContextChip>
      </div>,
    );

    expect(container.querySelector('[role="alert"]')?.textContent).toContain('Context window high');
    expect(container.querySelector('#test-listbox-option-1')).not.toBeNull();
    const secondOption = container.querySelector<HTMLButtonElement>('#test-listbox-option-1');
    act(() => {
      secondOption?.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }));
    });
    expect(onActiveIndexChange).toHaveBeenCalledWith(1);
  });

  it('keeps attach leading on the left and pairs trailing model controls beside primary send button', async () => {
    const { container } = await renderUi(
      <ComposerShell
        editor={<div>Editor area</div>}
        leadingActions={<ComposerAttachButton label="Attach file" onSelectFiles={vi.fn()} />}
        trailingActions={<span data-testid="model-trigger">4 Neon High</span>}
        primaryActions={{
          isRunning: false,
          canSend: true,
          labels: {
            send: 'Send',
            stop: 'Stop',
            steer: 'Steer',
            queue: 'Queue',
            saveEdit: 'Save',
          },
          onSubmit: vi.fn(),
          onInterrupt: vi.fn(),
        }}
      />,
    );

    const footer = container.querySelector('[data-slot="composer-footer"]');
    expect(footer).not.toBeNull();
    expect(footer?.querySelector('button[aria-label="Attach file"]')).not.toBeNull();
    expect(footer?.querySelector('[data-testid="model-trigger"]')).not.toBeNull();
    expect(footer?.querySelector('[data-slot="composer-submit-button"]')).not.toBeNull();
    expect(container.querySelector('[data-slot="composer-context-strip"]')).toBeNull();
  });
});
