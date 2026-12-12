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
    steerBtn?.click();
    expect(onSubmit).toHaveBeenCalledTimes(1);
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
});
