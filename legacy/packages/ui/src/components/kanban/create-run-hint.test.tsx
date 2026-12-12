import { expect, it } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { CreateRunHint } from './create-run-hint';

it('does not promise an automatic run when the caller says it will not start', async () => {
  const { container, rerender } = await renderUi(
    <CreateRunHint visible={false} icon={<span>Agent</span>}>
      Starts after creation
    </CreateRunHint>,
  );
  expect(container.textContent).toBe('');
  await rerender(
    <CreateRunHint visible icon={<span>Agent</span>}>
      Starts after creation
    </CreateRunHint>,
  );
  expect(container.textContent).toContain('Starts after creation');
});
