import { expect, it, vi } from 'vitest';
import { clickButton, renderUi } from '../../test-support/render-ui';
import { UnsavedBar } from './unsaved-bar';

it('hides for a clean workspace and dispatches distinct actions for pending changes', async () => {
  const onDiscard = vi.fn();
  const onSave = vi.fn();
  const { container, rerender } = await renderUi(
    <UnsavedBar count={0} onDiscard={onDiscard} onSave={onSave} />,
  );
  expect(container.childElementCount).toBe(0);
  await rerender(<UnsavedBar count={3} onDiscard={onDiscard} onSave={onSave} />);
  expect(container.querySelector('[role=status]')?.textContent).toBe('已修改：3 个文件');
  await clickButton('丢弃');
  await clickButton('保存修改');
  expect(onDiscard).toHaveBeenCalledOnce();
  expect(onSave).toHaveBeenCalledOnce();
});
