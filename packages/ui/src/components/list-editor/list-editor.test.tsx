import { expect, it, vi } from 'vitest';
import { clickButton, renderUi } from '../../test-support/render-ui';
import { ListEditor } from './list-editor';

it('edits a row inline and preserves the order of the remaining rows on delete', async () => {
  const onChange = vi.fn();
  const { container } = await renderUi(
    <ListEditor label="参数" items={['--quiet', '--verbose', '--debug']} onChange={onChange} />,
  );
  await clickButton('编辑第 2 项');
  expect(container.querySelector('input')?.value).toBe('--verbose');
  await clickButton('取消');
  expect(container.querySelector('input')).toBeNull();
  await clickButton('删除第 2 项');
  expect(onChange).toHaveBeenCalledExactlyOnceWith(['--quiet', '--debug']);
});
