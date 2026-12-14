import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import {
  buildCodeReviewGitStatus,
  buildCodeReviewTreeEntries,
  collectTreeDirectoryPaths,
} from './code-review-file-tree-logic';
import { CodeReviewToolbar } from './code-review-toolbar';
import { DiffCommentAnnotation } from './diff-comment-annotation';
import { parseCodeReviewFiles } from './diff-patch';
import { DiffUnavailableState } from './diff-unavailable-state';
import { InlineReviewThreadCard } from './inline-review-thread-card';
import { InlineReviewThreads } from './inline-review-threads';
import { OrphanReviewThreads } from './orphan-review-threads';
import { PendingReviewCommentCard } from './pending-review-comment-card';

describe('code-review-file-tree-logic', () => {
  it('builds git status entries marking viewed files as ignored and collects directories', () => {
    const files = parseCodeReviewFiles([
      { path: 'src/a/one.ts', status: 'added', additions: 5, deletions: 0, patch: '' },
      { path: 'src/b/two.ts', status: 'removed', additions: 0, deletions: 3, patch: '' },
    ]);
    const entries = buildCodeReviewTreeEntries(files, new Set(['src/a/one.ts']));
    expect(entries.map((e) => ({ p: e.path, s: e.status, v: e.viewed }))).toEqual([
      { p: 'src/a/one.ts', s: 'added', v: true },
      { p: 'src/b/two.ts', s: 'deleted', v: false },
    ]);
    expect(buildCodeReviewGitStatus(entries)).toEqual([
      { path: 'src/a/one.ts', status: 'ignored' },
      { path: 'src/b/two.ts', status: 'deleted' },
    ]);
    expect(collectTreeDirectoryPaths(entries.map((e) => e.path))).toEqual([
      'src/',
      'src/a/',
      'src/b/',
    ]);
  });
});

describe('CodeReviewToolbar & Inline Annotations', () => {
  it('toggles diff style and renders inline comment annotation, threads, and pending draft', async () => {
    const onDiffStyleChange = vi.fn();
    const onRemove = vi.fn();
    const resolvedThread = {
      nativeRef: 'th-resolved',
      path: 'src/app.ts',
      line: 14,
      isResolved: true,
      isOutdated: false,
      comments: [{ id: 1, author: { login: 'alice' }, body: 'Resolved feedback' }],
    };
    const cardLabels = {
      open: 'Open',
      resolved: 'Resolved',
      outdated: 'Outdated',
      commentCount: (count: number) => `${count} comments`,
      resolve: 'Resolve',
      unresolve: 'Unresolve',
      replyAction: 'Reply',
      replyPlaceholder: 'Reply…',
      cancel: 'Cancel',
    };
    const { container } = await renderUi(
      <div>
        <CodeReviewToolbar
          diffStyle="unified"
          wrapLines={false}
          ignoreWhitespace={false}
          hideTestFiles={false}
          showFileTree
          allCollapsed={false}
          fileCount={2}
          testFileCount={1}
          diffTruncated
          labels={{
            fileCount: '2 files',
            toggleTree: 'Toggle tree',
            unified: 'Unified',
            split: 'Split',
            wrapLines: 'Wrap',
            expandAll: 'Expand all',
            collapseAll: 'Collapse all',
            hideTests: 'Hide tests',
            viewedProgress: '1 / 2 viewed',
            diffTruncatedWarning: 'Diff truncated',
          }}
          onDiffStyleChange={onDiffStyleChange}
          onToggleWrap={() => {}}
          onToggleIgnoreWhitespace={() => {}}
          onToggleExpandAll={() => {}}
          onToggleHideTests={() => {}}
          onToggleFileTree={() => {}}
        />
        <OrphanReviewThreads
          threads={[resolvedThread]}
          headingLabel="Conversations not on the current diff"
          countAriaLabel={(c) => `${c} conversations`}
          lineLabel={(l) => `Line ${l}`}
          cardLabels={cardLabels}
          onReply={() => true}
          onToggleResolved={() => true}
        />
        <InlineReviewThreads
          threads={[resolvedThread]}
          resolvedLabel={(c) => `${c} resolved`}
          renderThread={(thread, hidden) => (
            <InlineReviewThreadCard
              key={thread.nativeRef}
              reviewThread={thread}
              hidden={hidden}
              labels={cardLabels}
              onReply={() => true}
              onToggleResolved={() => true}
            />
          )}
        />
        <DiffCommentAnnotation
          path="src/app.ts"
          lineNumber={14}
          side="RIGHT"
          placeholder="Add inline comment…"
          submitLabel="Add to review"
          cancelLabel="Cancel"
          onSubmit={() => {}}
          onCancel={() => {}}
        />
        <PendingReviewCommentCard
          id="draft-1"
          body="Consider extracting helper"
          pendingBadgeLabel="Pending. Sent when you submit the review"
          editLabel="Edit"
          deleteLabel="Delete"
          saveLabel="Save"
          cancelLabel="Cancel"
          onUpdate={() => {}}
          onRemove={onRemove}
        />
        <DiffUnavailableState
          title="Could not load pull request diff"
          description="Something went wrong."
          retryLabel="Try again"
          onRetry={() => {}}
        />
      </div>,
    );
    expect(container.textContent).toContain('2 files');
    expect(container.textContent).toContain('1 / 2 viewed');
    expect(container.textContent).toContain('Consider extracting helper');
    expect(container.textContent).toContain('Conversations not on the current diff');
    expect(container.textContent).toContain('Could not load pull request diff');
    // Resolved inline thread collapses to trailing avatar pill by default
    const pill = container.querySelector('button[data-resolved-threads]') as HTMLButtonElement;
    expect(pill).not.toBeNull();
    expect(pill.getAttribute('aria-expanded')).toBe('false');
    await act(async () => {
      pill.click();
    });
    expect(pill.getAttribute('aria-expanded')).toBe('true');
    expect(container.textContent).toContain('Resolved feedback');

    const splitBtn = container.querySelector('button[aria-label="Split"]') as HTMLButtonElement;
    await act(async () => {
      splitBtn.click();
    });
    expect(onDiffStyleChange).toHaveBeenCalledWith('split');

    const deleteBtn = container.querySelector('button[aria-label="Delete"]') as HTMLButtonElement;
    deleteBtn.click();
    expect(onRemove).toHaveBeenCalledWith('draft-1');
  });
});
