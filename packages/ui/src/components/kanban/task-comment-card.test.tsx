import { expect, it, vi } from 'vitest';
import { clickButton, renderUi } from '../../test-support/render-ui';
import { TaskCommentCard } from './task-comment-card';

it('keeps comment actions reachable and preserves the link target independently of text', async () => {
  const copy = vi.fn();
  const { container } = await renderUi(
    <TaskCommentCard
      id="comment-2"
      author="Chovy"
      timestamp="2m ago"
      mention={<span>@Claude Code</span>}
      actions={
        <button type="button" onClick={copy}>
          Copy link
        </button>
      }
    >
      Keep the existing status codes.
    </TaskCommentCard>,
  );
  await clickButton('Copy link', container);
  expect(copy).toHaveBeenCalledOnce();
  expect(container.querySelector('#comment-2')?.textContent).toContain('@Claude Code');
  expect(container.textContent).toContain('Keep the existing status codes.');
});
