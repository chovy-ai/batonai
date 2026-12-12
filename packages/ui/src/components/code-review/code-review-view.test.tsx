import { describe, expect, it } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { CodeReviewView } from './code-review-view';
import { parseCodeReviewFiles } from './diff-patch';

describe('CodeReviewView', () => {
  it('mounts @pierre/diffs CodeView for parsed pull request files', async () => {
    const files = parseCodeReviewFiles([
      {
        path: 'src/example.ts',
        status: 'modified',
        additions: 1,
        deletions: 1,
        patch: '@@ -1,1 +1,1 @@\n-export const value = 1;\n+export const value = 2;\n',
      },
    ]);
    const { container } = await renderUi(<CodeReviewView files={files} disableWorkerPool />);
    expect(container.firstElementChild).not.toBeNull();
  });
});
