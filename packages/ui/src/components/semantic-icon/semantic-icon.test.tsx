import { expect, it } from 'vitest';
import { BookOpen } from '../../icons';
import { renderUi } from '../../test-support/render-ui';
import { SemanticIcon } from './semantic-icon';

it('keeps decorative artwork outside the accessible name of its labelled row', async () => {
  const { container } = await renderUi(
    <SemanticIcon tone="mcp" size="compact">
      <BookOpen />
    </SemanticIcon>,
  );
  expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
  expect(container.querySelector('svg')).not.toBeNull();
});
