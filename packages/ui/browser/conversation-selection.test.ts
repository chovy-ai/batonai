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

test('offers a quote only for assistant prose and supports keyboard entry to its toolbar', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/iframe.html?id=components-conversation-message-body--messages&viewMode=story');
  const message = page.getByRole('article', { name: '用户消息' });
  const expand = message.locator('[data-slot=clamped-content] button[aria-controls]');
  await expect(expand).toHaveAttribute('aria-expanded', 'false');
  await expand.press('Enter');
  await expect(expand).toHaveAttribute('aria-expanded', 'true');
  const select = async (text: string) => {
    await page.getByText(text, { exact: true }).evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const selection = document.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      element.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    });
  };
  const toolbar = page.getByRole('toolbar', { name: '选中文字操作' });
  const quote = toolbar.getByRole('button', { name: '引用', exact: true });
  await select('复查更新并阅读附件。');
  await expect(toolbar).toBeVisible();
  await expect(quote).toHaveCount(0);
  await page.keyboard.press('Escape');

  await expand.press('Enter');
  await select('已经更新会话正文。可以选中这一段文字。');
  await expect(quote).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(toolbar.getByRole('button').first()).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(quote).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(toolbar).toBeHidden();
});
