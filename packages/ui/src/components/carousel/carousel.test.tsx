import { expect, it } from 'vitest';
import { clickButton, keyDown, renderUi } from '../../test-support/render-ui';
import { Carousel } from './carousel';

it('wraps through slides with buttons and keyboard arrows', async () => {
  const slides = [
    { id: 'one', content: '配置' },
    { id: 'two', content: '完成' },
  ];
  const { container } = await renderUi(<Carousel label="示例" slides={slides} />);
  await clickButton('上一张');
  expect(container.textContent).toContain('完成');
  await keyDown(container.querySelector('section'), 'ArrowRight');
  expect(container.textContent).toContain('配置');
  expect(container.textContent).not.toContain('完成');
});
