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
  it('toggles diff style and renders inline comment annotation and pending draft', async () => {
    const onDiffStyleChange = vi.fn();
    const onRemove = vi.fn();
    const { container } = await renderUi(
      <div>
        <CodeReviewToolbar
          diffStyle="unified"
          wrapLines={false}
          hideTestFiles={false}
          showFileTree
          allCollapsed={false}
          pendingCommentCount={1}
          labels={{
            toggleTree: 'Toggle tree',
            unified: 'Unified',
            split: 'Split',
            wrapLines: 'Wrap',
            expandAll: 'Expand all',
            collapseAll: 'Collapse all',
            hideTests: 'Hide tests',
            viewedProgress: '1 / 2 viewed',
            pendingComments: '1 pending',
          }}
          onDiffStyleChange={onDiffStyleChange}
          onToggleWrap={() => {}}
          onToggleExpandAll={() => {}}
          onToggleHideTests={() => {}}
          onToggleFileTree={() => {}}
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
          pendingBadgeLabel="Pending"
          editLabel="Edit"
          deleteLabel="Delete"
          saveLabel="Save"
          cancelLabel="Cancel"
          onUpdate={() => {}}
          onRemove={onRemove}
        />
        <DiffUnavailableState
          path="assets/logo.png"
          title="Diff not available"
          description="Binary file"
          statusBadge="added"
        />
      </div>,
    );
    expect(container.textContent).toContain('1 / 2 viewed');
    expect(container.textContent).toContain('src/app.ts:14');
    expect(container.textContent).toContain('Consider extracting helper');
    expect(container.textContent).toContain('assets/logo.png');

    const splitBtn = [...container.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Split'),
    );
    await act(async () => {
      splitBtn?.click();
    });
    expect(onDiffStyleChange).toHaveBeenCalledWith('split');

    const deleteBtn = container.querySelector('button[aria-label="Delete"]') as HTMLButtonElement;
    deleteBtn.click();
    expect(onRemove).toHaveBeenCalledWith('draft-1');
  });
});
