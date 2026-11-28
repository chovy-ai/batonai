import { expect, it, vi } from 'vitest';
import { clickButton, renderUi } from '../../test-support/render-ui';
import { SegmentedControl } from './segmented-control';

it('keeps a selected mode and ignores deselection and disabled choices', async () => {
  const change = vi.fn();
  const options = [
    { value: 'document', label: '文档' },
    { value: 'source', label: '源码' },
    { value: 'disabled', label: '不可用', disabled: true },
  ];
  await renderUi(
    <SegmentedControl label="显示模式" options={options} value="document" onValueChange={change} />,
  );
  await clickButton('文档');
  expect(change).not.toHaveBeenCalled();
  await clickButton('不可用');
  expect(change).not.toHaveBeenCalled();
  await clickButton('源码');
  expect(change).toHaveBeenCalledExactlyOnceWith('source');
});
