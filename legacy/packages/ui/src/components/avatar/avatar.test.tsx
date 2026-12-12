import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Avatar } from './avatar';

describe('Avatar', () => {
  it('defaults to a circular avatar with full rounding', () => {
    const container = document.createElement('div');
    container.innerHTML = renderToStaticMarkup(<Avatar name="林晓" />);

    const root = container.querySelector('[data-slot="avatar"]');
    expect(root?.getAttribute('data-shape')).toBe('circle');
    expect(root?.classList.contains('rounded-full')).toBe(true);
  });

  it.each([
    ['micro', 'rounded-xs'],
    ['sm', 'rounded-md'],
    ['default', 'rounded-lg'],
    ['lg', 'rounded-lg'],
  ] as const)('uses %s square radius tier %s', (size, radiusClass) => {
    const container = document.createElement('div');
    container.innerHTML = renderToStaticMarkup(
      <Avatar name="代码审查" shape="square" size={size} />,
    );

    const root = container.querySelector('[data-slot="avatar"]');
    expect(root?.getAttribute('data-shape')).toBe('square');
    expect(root?.classList.contains(radiusClass)).toBe(true);
    expect(root?.classList.contains('rounded-full')).toBe(false);
  });
});
