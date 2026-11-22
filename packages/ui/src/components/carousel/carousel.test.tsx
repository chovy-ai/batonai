import { expect, it } from 'vitest';
import { clickButton, keyDown, renderUi } from '../../test-support/render-ui';
import { Carousel } from './carousel';

it('moves through slides with buttons and keyboard arrows', async () => {
  const slides = [
    { id: 'one', content: '配置' },
    { id: 'two', content: '完成' },
  ];
  const { container } = await renderUi(<Carousel label="示例" slides={slides} />);
  expect(container.querySelector<HTMLButtonElement>('[aria-label=上一张]')?.disabled).toBe(true);
  await clickButton('下一张');
  expect(container.textContent).toContain('完成');
  await keyDown(container.querySelector('section'), 'ArrowLeft');
  expect(container.textContent).toContain('配置');
  expect(container.querySelector('[aria-live]')?.textContent).not.toContain('完成');
});
