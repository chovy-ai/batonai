import { expect, it } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { TaskPill } from './task-pill';

it('keeps the label readable while treating its marker as decoration', async () => {
  const { container, rerender } = await renderUi(
    <TaskPill label="待处理的本地任务" dotColor="currentColor" outlined />,
  );
  expect(container.textContent).toBe('待处理的本地任务');
  expect(container.querySelector('[aria-hidden="true"]')).not.toBeNull();
  await rerender(<TaskPill label="A much longer project label" />);
  expect(container.textContent).toBe('A much longer project label');
});

it('uses the same project hue for its repository and isolated worktree', async () => {
  const { container, rerender } = await renderUi(
    <TaskPill label="Core" projectColorKey="/projects/core" />,
  );
  const initial = container.firstElementChild?.className;
  await rerender(<TaskPill label="Core" projectColorKey="/projects/core/.claude/worktrees/fix" />);
  expect(container.firstElementChild?.className).toBe(initial);
});
