import { expect, it, vi } from 'vitest';
import { clickButton, renderUi } from '../../test-support/render-ui';
import { PriorityCheckbox } from './priority-checkbox';

it('emits completion intent and preserves the priority slot when checked changes', async () => {
  const change = vi.fn();
  const { container, rerender } = await renderUi(
    <PriorityCheckbox
      priority={<span>Urgent</span>}
      checked={false}
      label="Complete task"
      onCheckedChange={change}
    />,
  );
  await clickButton('Complete task', container);
  expect(change).toHaveBeenCalledWith(true);
  await rerender(
    <PriorityCheckbox
      priority={<span>Urgent</span>}
      checked
      label="Complete task"
      onCheckedChange={change}
    />,
  );
  expect(container.querySelector('[role="checkbox"]')?.getAttribute('aria-checked')).toBe('true');
  expect(container.textContent).toContain('Urgent');
});
