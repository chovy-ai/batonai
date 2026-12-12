import { act } from 'react';
import { expect, it, vi } from 'vitest';
import { Paperclip } from '../../icons';
import { clickButton, renderUi } from '../../test-support/render-ui';
import { FilePickerButton } from './file-picker-button';

it('opens the native picker and forwards selected files without retaining the input value', async () => {
  const added = vi.fn();
  const { container, rerender } = await renderUi(
    <FilePickerButton label="Attach" icon={<Paperclip />} onFilesAdded={added} />,
  );
  const input = container.querySelector('input');
  if (!input) {
    throw new Error('Missing native picker');
  }
  const open = vi.spyOn(input, 'click');
  await clickButton('Attach', container);
  expect(open).toHaveBeenCalledOnce();
  const file = new File(['text'], 'notes.txt', { type: 'text/plain' });
  Object.defineProperty(input, 'files', { configurable: true, value: [file] });
  await act(async () => {
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  expect(added).toHaveBeenCalledWith([file]);
  expect(input.value).toBe('');
  await rerender(
    <FilePickerButton label="Attach" icon={<Paperclip />} disabled onFilesAdded={added} />,
  );
  await clickButton('Attach', container);
  expect(open).toHaveBeenCalledOnce();
});
