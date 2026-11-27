import { expect, it, vi } from 'vitest';
import { clickButton, renderUi } from '../../test-support/render-ui';
import { ThreadMinimap } from './thread-minimap';

it('navigates using the real section ID and exposes the active reading location', async () => {
  const select = vi.fn();
  const { container } = await renderUi(
    <ThreadMinimap
      entries={[
        { id: 'title', label: 'Task title', major: true },
        { id: 'comment-2', label: 'Comment 2', active: true },
      ]}
      onSelect={select}
    />,
  );
  await clickButton('Comment 2', container);
  expect(select).toHaveBeenCalledWith('comment-2');
  expect(container.querySelector('[aria-current="location"]')?.getAttribute('aria-label')).toBe(
    'Comment 2',
  );
});
