import { describe, expect, it, vi } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { ComposerAttachments } from './composer-attachments';
import {
  detectComposerTrigger,
  PASTE_COLLAPSE_CHAR_LIMIT,
  replaceComposerTrigger,
  shouldCollapsePaste,
} from './composer-helpers';
import { ComposerShell } from './composer-shell';
import { ComposerTriggerMenu } from './composer-trigger-menu';

describe('Composer helpers and components', () => {
  it('detects large pastes, @ mentions, and / commands', () => {
    expect(shouldCollapsePaste('a'.repeat(PASTE_COLLAPSE_CHAR_LIMIT))).toBe(true);
    expect(shouldCollapsePaste('short')).toBe(false);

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

  it('renders attachments, trigger menu, and shell context bar', async () => {
    const onRemove = vi.fn();
    const onSelect = vi.fn();
    const { container } = await renderUi(
      <ComposerShell
        cwd="/workspace/batonai"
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
                kind: 'command',
              },
            ]}
            onSelect={onSelect}
          />
        }
        attachments={
          <ComposerAttachments
            items={[{ id: 'f1', name: 'notes.md', kind: 'file' }]}
            removeLabel="Remove attachment"
            onRemove={onRemove}
          />
        }
        editor={<div>Editor area</div>}
      />,
    );

    expect(container.textContent).toContain('/workspace/batonai');
    const option = container.querySelector<HTMLButtonElement>('button[role="option"]');
    option?.click();
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'compact' }));

    container.querySelector<HTMLButtonElement>('button[aria-label="Remove attachment"]')?.click();
    expect(onRemove).toHaveBeenCalledWith('f1', 'file');
  });
});
