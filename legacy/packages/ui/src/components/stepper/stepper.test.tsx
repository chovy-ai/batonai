import { expect, it } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { Stepper } from './stepper';

it('exposes the current step in the ordered list', async () => {
  const { container } = await renderUi(
    <Stepper steps={['选择 Provider', '配置', '完成']} current={1} />,
  );
  expect(container.querySelectorAll('li:not([aria-hidden=true])')).toHaveLength(3);
  expect(container.querySelector('li[aria-current=step]')?.textContent).toBe('2配置');
  expect(container.querySelector('li svg')).toBeTruthy();
});
