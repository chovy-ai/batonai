import { expect, it, vi } from 'vitest';
import { clickButton, renderUi } from '../../test-support/render-ui';
import { ClampedContent } from './clamped-content';

it('offers an expansion control only when measurement finds overflow', async () => {
  const height = vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(96);
  const viewport = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(96);
  try {
    const { container, rerender } = await renderUi(<ClampedContent>指令</ClampedContent>);
    expect(container.querySelector('button')).toBeNull();
    height.mockReturnValue(120);
    await rerender(<ClampedContent key="long">较长的指令</ClampedContent>);
    expect(container.querySelector('[inert]')).toBeTruthy();
    await clickButton('查看详情');
    expect(container.querySelector('button')?.getAttribute('aria-expanded')).toBe('true');
    expect(container.querySelector('[inert]')).toBeNull();
  } finally {
    height.mockRestore();
    viewport.mockRestore();
  }
});
