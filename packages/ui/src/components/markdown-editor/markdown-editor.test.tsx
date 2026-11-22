import { expect, it, vi } from 'vitest';
import { keyDown, renderUi } from '../../test-support/render-ui';
import { MarkdownEditor } from './markdown-editor';

it('switches to rendered Markdown and retains the count and save action', async () => {
  const { container } = await renderUi(
    <MarkdownEditor
      label="指令"
      value="# 使用技能"
      onChange={vi.fn()}
      maxLength={100}
      actions={<button type="button">保存</button>}
    />,
  );
  expect(container.querySelector('textarea')?.value).toBe('# 使用技能');
  await keyDown(container.querySelectorAll('[role=tab]')[1] ?? null, 'Enter');
  expect(container.querySelector('h1')?.textContent).toBe('使用技能');
  expect(container.textContent).toContain('6 / 100');
  expect(container.textContent).toContain('保存');
});
