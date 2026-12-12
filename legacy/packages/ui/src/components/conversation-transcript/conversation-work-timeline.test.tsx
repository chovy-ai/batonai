import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ConversationCompactionDivider,
  ConversationFileChangeEntry,
  ConversationToolDetails,
  ConversationTurnBlock,
  ConversationWorkTimeline,
  compactWorkdir,
  countDiffLines,
  formatTurnDuration,
  summarizeTurnWork,
} from '../../components';

const roots: Array<{ root: Root; container: HTMLDivElement }> = [];

function render(node: React.ReactNode) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(node);
  });
  roots.push({ root, container });
  return container;
}

afterEach(() => {
  while (roots.length > 0) {
    const entry = roots.pop();
    if (entry) {
      act(() => {
        entry.root.unmount();
      });
      entry.container.remove();
    }
  }
});

describe('Conversation transcript shared primitives', () => {
  it('formats workdirs, durations, diff stats, and turn work summaries', () => {
    expect(compactWorkdir('/Users/alice/workspace/batonai')).toBe('~/workspace/batonai');
    expect(compactWorkdir('/Users/alice/a/b/c/file.ts')).toBe('~/c/file.ts');
    expect(formatTurnDuration('2026-11-26T10:00:00.000Z', '2026-11-26T10:00:18.200Z')).toBe(
      '18.2s',
    );
    expect(formatTurnDuration('2026-11-26T10:00:00.000Z', '2026-11-26T10:01:24.000Z')).toBe(
      '1m 24s',
    );
    expect(countDiffLines('--- a/x.ts\n+++ b/x.ts\n+added\n-removed\n+added2')).toEqual({
      additions: 2,
      deletions: 1,
    });
    expect(summarizeTurnWork(['file_change', 'command'])).toBeTruthy();
  });

  it('renders file changes with stats and invokes onOpenFile', () => {
    const onOpenFile = vi.fn();
    const container = render(
      <ConversationFileChangeEntry
        files={[
          {
            path: '/Users/alice/repo/packages/ui/button.tsx',
            stats: { additions: 12, deletions: 3 },
          },
        ]}
        onOpenFile={onOpenFile}
      />,
    );

    expect(container.textContent).toContain('~/ui/button.tsx');
    expect(container.textContent).toContain('+12');
    expect(container.textContent).toContain('-3');

    const btn = container.querySelector<HTMLButtonElement>('button');
    act(() => {
      btn?.click();
    });
    expect(onOpenFile).toHaveBeenCalledWith('/Users/alice/repo/packages/ui/button.tsx');
  });

  it('toggles collapsible work timeline and renders compaction divider and failure retry', () => {
    const onRetry = vi.fn();
    const container = render(
      <ConversationTurnBlock
        workToggle={{ label: '已处理 12.0s', summary: '执行了命令' }}
        work={
          <ConversationWorkTimeline>
            <ConversationToolDetails title="Shell" command="pnpm test" output="ok" />
            <ConversationCompactionDivider />
          </ConversationWorkTimeline>
        }
        failure={{ status: 'failed', errorMessage: 'Exit 1', onRetry }}
      >
        <p>最终结论</p>
      </ConversationTurnBlock>,
    );

    // Work timeline starts collapsed with a divider below the work duration toggle
    expect(container.querySelector('[data-slot="conversation-work-timeline"]')).toBeNull();
    expect(container.querySelector('[data-slot="conversation-work-divider"]')).not.toBeNull();
    expect(container.textContent).toContain('最终结论');
    expect(container.textContent).toContain('Exit 1');

    // Expand work timeline
    const toggle = container.querySelector<HTMLButtonElement>(
      '[data-slot="conversation-work-toggle"] button',
    );
    act(() => {
      toggle?.click();
    });
    expect(container.querySelector('[data-slot="conversation-work-timeline"]')).not.toBeNull();
    expect(container.querySelector('[data-slot="conversation-compaction-divider"]')).not.toBeNull();

    // Retry button triggers callback
    const buttons = Array.from(container.querySelectorAll('button'));
    const retryBtn = buttons.at(-1);
    act(() => {
      retryBtn?.click();
    });
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
