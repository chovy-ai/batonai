import { expect, it, vi } from 'vitest';
import { clickButton, renderUi } from '../../test-support/render-ui';
import { AgentMedallion } from './agent-medallion';

it('exposes avatar identity and opens the replacement action only when editable', async () => {
  const edit = vi.fn();
  const { container, rerender } = await renderUi(
    <AgentMedallion name="代码审查员" size="profile" onEdit={edit} editLabel="点击更换" />,
  );
  expect(container.querySelector('[role=img]')?.getAttribute('aria-label')).toBe('代码审查员');
  await clickButton('点击更换');
  expect(edit).toHaveBeenCalledOnce();
  await rerender(<AgentMedallion name="代码审查员" status="available" />);
  expect(container.querySelector('button')).toBeNull();
  expect(container.querySelector('[data-slot=agent-status-dot]')).not.toBeNull();
});
