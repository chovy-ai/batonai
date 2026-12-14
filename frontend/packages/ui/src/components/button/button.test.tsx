import assert from 'node:assert/strict';
import { expect, it, vi } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { Button } from './button';

it('renders a button with data-slot, merges caller classes, and invokes onClick', async () => {
  const onClick = vi.fn();
  const { container } = await renderUi(
    <Button variant="outline" size="sm" className="custom-btn" onClick={onClick}>
      保存
    </Button>,
  );
  const button = container.querySelector<HTMLButtonElement>('[data-slot="button"]');
  assert(button);
  expect(button.classList.contains('custom-btn')).toBe(true);
  button.click();
  expect(onClick).toHaveBeenCalledOnce();
});
