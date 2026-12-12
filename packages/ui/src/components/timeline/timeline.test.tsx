import { describe, expect, it, vi } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { TimelineFindBar } from './timeline-find-bar';
import { TimelineViewport } from './timeline-viewport';

describe('Timeline components', () => {
  it('renders load older trigger and children inside TimelineViewport', async () => {
    const onLoadOlder = vi.fn();
    const { container } = await renderUi(
      <TimelineViewport
        hasOlder={true}
        labels={{
          loadOlder: 'Load earlier turns',
          loadingOlder: 'Loading…',
          jumpToBottom: 'Jump to bottom',
        }}
        onLoadOlder={onLoadOlder}
      >
        <div>Message 1</div>
      </TimelineViewport>,
    );

    const loadButton = Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find(
      (btn) => btn.textContent?.includes('Load earlier turns'),
    );
    loadButton?.click();
    expect(onLoadOlder).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('Message 1');
  });

  it('handles query changes and navigation inside TimelineFindBar', async () => {
    const onNext = vi.fn();
    const onClose = vi.fn();

    const { container } = await renderUi(
      <TimelineFindBar
        open={true}
        query="hello"
        matchCount={3}
        activeMatchIndex={1}
        labels={{
          placeholder: 'Find in conversation',
          previous: 'Previous match',
          next: 'Next match',
          close: 'Close find bar',
        }}
        onQueryChange={vi.fn()}
        onPrevious={vi.fn()}
        onNext={onNext}
        onClose={onClose}
      />,
    );

    expect(container.textContent).toContain('2 / 3');
    container.querySelector<HTMLButtonElement>('button[aria-label="Next match"]')?.click();
    expect(onNext).toHaveBeenCalledTimes(1);
    container.querySelector<HTMLButtonElement>('button[aria-label="Close find bar"]')?.click();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
