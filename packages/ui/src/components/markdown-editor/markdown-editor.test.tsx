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

it('shows a file toolbar and preserves whitespace in a plain text preview', async () => {
  const { container } = await renderUi(
    <MarkdownEditor
      label="notes.txt"
      value={'# Text\n  indented'}
      onChange={vi.fn()}
      variant="file"
      previewFormat="text"
      fileActions={<button type="button">删除文件</button>}
    />,
  );
  expect(container.querySelector('code')?.textContent).toBe('notes.txt');
  expect(container.querySelector('textarea')?.value).toBe('# Text\n  indented');
  await keyDown(container.querySelector('[role=tab]'), 'Enter');
  expect(container.querySelector('pre')?.textContent).toBe('# Text\n  indented');
  expect(container.textContent).toContain('删除文件');
});
