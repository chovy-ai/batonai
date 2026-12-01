import { expect, type Page, test } from '@playwright/test';

async function selectReplyText(page: Page) {
  const reply = page.getByText('共享分栏已更新。', { exact: true });
  await expect(reply).toBeVisible();
  const bounds = await reply.evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    return range.getBoundingClientRect().toJSON();
  });
  await page.mouse.move(bounds.x, bounds.y + bounds.height / 2);
  await page.mouse.down();
  await page.mouse.move(bounds.right, bounds.y + bounds.height / 2, { steps: 8 });
  await page.mouse.up();
}

test('dismisses selection actions when an outside control preserves the text selection', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/iframe.html?id=components-local-conversation--conversation&viewMode=story');
  await selectReplyText(page);
  const toolbar = page.getByRole('toolbar', { name: '选中文字操作' });
  await expect(toolbar).toBeVisible();
  const selected = await page.evaluate(() => document.getSelection()?.toString());
  expect(selected).toBe('共享分栏已更新。');

  await page.getByRole('button', { name: '切换资源' }).click();
  await expect(page.getByText('layout.tsx')).toBeVisible();
  expect(await page.evaluate(() => document.getSelection()?.toString())).toBe(selected);
  await expect(toolbar).toBeHidden();
});

test('restores the latest native caret when quoting before selectionchange fires', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/iframe.html?id=components-local-conversation--conversation&viewMode=story');
  const editor = page.locator('[data-slot=composer-input]');
  await editor.fill('Before after');
  await editor.evaluate((element) => {
    const text = document.createTreeWalker(element, NodeFilter.SHOW_TEXT).nextNode();
    if (!text) {
      throw new Error('Missing editor text');
    }
    // These actions share a task so the browser cannot publish selectionchange before blur.
    document.getSelection()?.collapse(text, 7);
    if (element instanceof HTMLElement) {
      element.blur();
    }
  });
  await selectReplyText(page);
  await page.getByRole('button', { name: '引用', exact: true }).click();
  await expect(editor).toBeFocused();
  await page.keyboard.insertText('quoted ');
  await expect(editor).toHaveText('Before quoted after');
});
