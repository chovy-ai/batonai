import { expect, it, vi } from 'vitest';
import { clickButton, renderUi } from '../../test-support/render-ui';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import { RemovableChip } from './removable-chip';

it('keeps opening and removing independent keyboard-accessible actions', async () => {
  const open = vi.fn();
  const remove = vi.fn();
  await renderUi(
    <TooltipProvider>
      <RemovableChip label="Review" onOpen={open} onRemove={remove} removeLabel="Remove Review" />
    </TooltipProvider>,
  );
  await clickButton('Remove Review');
  expect(remove).toHaveBeenCalledOnce();
  expect(open).not.toHaveBeenCalled();
  await clickButton('Review');
  expect(open).toHaveBeenCalledOnce();
});
