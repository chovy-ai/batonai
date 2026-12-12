import { expect, it, vi } from 'vitest';
import { clickButton, renderUi } from '../../test-support/render-ui';
import { Select } from './select';

it('clears a property independently without opening or changing the selection menu', async () => {
  const clear = vi.fn();
  const change = vi.fn();
  const { container } = await renderUi(
    <Select
      aria-label="Project"
      appearance="pill"
      value="core"
      options={[{ value: 'core', label: 'Core Engine' }]}
      onValueChange={change}
      clearLabel="Remove project"
      onClear={clear}
    />,
  );
  await clickButton('Remove project', container);
  expect(clear).toHaveBeenCalledOnce();
  expect(change).not.toHaveBeenCalled();
  expect(document.querySelector('[role="listbox"]')).toBeNull();
  expect(container.querySelector('[role="combobox"]')?.textContent).toContain('Core Engine');
});
