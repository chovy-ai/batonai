import { expect, it } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { DraftDot } from './draft-dot';

it('removes the saved-draft announcement when the draft is cleared', async () => {
  const { container, rerender } = await renderUi(<DraftDot visible label="Saved draft" />);
  expect(container.querySelector('[role="status"]')?.getAttribute('aria-label')).toBe(
    'Saved draft',
  );
  await rerender(<DraftDot visible={false} label="Saved draft" />);
  expect(container.textContent).toBe('');
  expect(container.querySelector('[role="status"]')).toBeNull();
});
