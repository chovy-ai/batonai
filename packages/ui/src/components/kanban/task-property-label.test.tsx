import { expect, it } from 'vitest';
import { TaskCircle } from '../../icons';
import { renderUi } from '../../test-support/render-ui';
import { TaskPropertyLabel } from './task-property-label';

it('keeps translated property names readable without exposing a second icon label', async () => {
  const { container, rerender } = await renderUi(
    <TaskPropertyLabel label="一个较长的项目名称" icon={<TaskCircle />} />,
  );
  expect(container.textContent).toBe('一个较长的项目名称');
  expect(container.querySelector('svg')?.closest('[aria-hidden="true"]')).not.toBeNull();
  await rerender(<TaskPropertyLabel label="An extended task status" icon={<TaskCircle />} />);
  expect(container.textContent).toBe('An extended task status');
});
