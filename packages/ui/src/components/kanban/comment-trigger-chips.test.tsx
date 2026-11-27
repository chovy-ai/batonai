import { expect, it } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { CommentTriggerChips } from './comment-trigger-chips';

it('announces the supplied execution behavior only when a trigger exists', async () => {
  const { container, rerender } = await renderUi(
    <CommentTriggerChips label="Add to current run" />,
  );
  expect(container.querySelector('[role="status"]')?.textContent).toContain('Add to current run');
  await rerender(<CommentTriggerChips label="Add to current run" visible={false} />);
  expect(container.querySelector('[role="status"]')).toBeNull();
});
