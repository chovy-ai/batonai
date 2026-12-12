import { expect, it } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { CollapsibleRegion } from './collapsible-region';

it('keeps the subtree mounted but inert when collapsed, preserving its controls', async () => {
  const { container, rerender } = await renderUi(
    <CollapsibleRegion open>
      <input defaultValue="Saved filter" />
    </CollapsibleRegion>,
  );
  const input = container.querySelector('input');
  await rerender(
    <CollapsibleRegion open={false}>
      <input defaultValue="Saved filter" />
    </CollapsibleRegion>,
  );
  expect(container.querySelector('input')).toBe(input);
  expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
  expect(container.firstElementChild?.hasAttribute('inert')).toBe(true);
});
