import { expect, test } from '@playwright/test';

const story = '/iframe.html?id=validation-design-alignment--composer-short&viewMode=story';

test('preserves raw Markdown through inline formatting, copy, cut and paste', async ({ page }) => {
  await page.goto(story);
  const editor = page.getByRole('textbox', { name: 'Message', exact: true });
  const draft = page.getByLabel('Draft value');
  await editor.fill('');
  await editor.pressSequentially('run `pnpm test` and @tokens.css');
  await expect(draft).toHaveText('run `pnpm test` and @tokens.css');
  await expect(editor.locator('code')).toHaveText('pnpm test');
  await expect(editor.locator('span[style*="--baton-accent-surface"]')).toHaveText('@tokens.css');
  await editor.press('ControlOrMeta+A');
  const copied = await editor.evaluate((field) => {
    const clipboardData = new DataTransfer();
    field.dispatchEvent(
      new ClipboardEvent('copy', { clipboardData, bubbles: true, cancelable: true }),
    );
    return clipboardData.getData('text/plain');
  });
  expect(copied).toBe('run `pnpm test` and @tokens.css');
  await editor.evaluate((field) => {
    const clipboardData = new DataTransfer();
    field.dispatchEvent(
      new ClipboardEvent('cut', { clipboardData, bubbles: true, cancelable: true }),
    );
  });
  await expect(draft).toBeEmpty();
  await editor.evaluate((field, value) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', value);
    field.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }),
    );
  }, copied);
  await expect(draft).toHaveText(copied);
  await expect(editor.locator('code')).toHaveText('pnpm test');
  await editor.press('ControlOrMeta+z');
  await expect(draft).toBeEmpty();
  await editor.press('ControlOrMeta+Shift+z');
  await expect(draft).toHaveText(copied);
});

test('keeps a whole inline-code selection and Chinese composition intact', async ({ page }) => {
  await page.goto(story);
  const editor = page.getByRole('textbox', { name: 'Message', exact: true });
  const draft = page.getByLabel('Draft value');
  await editor.fill('');
  await editor.pressSequentially('`pnpm test`');
  await editor.press('ControlOrMeta+A');
  const copied = await editor.evaluate((field) => {
    const clipboardData = new DataTransfer();
    field.dispatchEvent(
      new ClipboardEvent('copy', { clipboardData, bubbles: true, cancelable: true }),
    );
    return clipboardData.getData('text/plain');
  });
  expect(copied).toBe('`pnpm test`');
  await editor.fill('');
  const client = await page.context().newCDPSession(page);
  await client.send('Input.imeSetComposition', {
    text: '中文',
    selectionStart: 2,
    selectionEnd: 2,
  });
  await editor.dispatchEvent('keydown', { key: 'Enter', metaKey: true, isComposing: true });
  await client.send('Input.insertText', { text: '中文' });
  await expect(draft).toHaveText('中文');
  await page.keyboard.insertText(' @文件.ts');
  await expect(draft).toHaveText('中文 @文件.ts');
  await expect(editor.locator('span[style*="--baton-accent-surface"]')).toHaveText('@文件.ts');
  await editor.fill('@');
  await client.send('Input.imeSetComposition', {
    text: '文件',
    selectionStart: 2,
    selectionEnd: 2,
  });
  await client.send('Input.insertText', { text: '文件' });
  await page.keyboard.insertText('.ts');
  await expect(draft).toHaveText('@文件.ts');
  await expect(editor.locator('span[style*="--baton-accent-surface"]')).toHaveText('@文件.ts');
  await editor.fill('email a@b.example and @file.ts');
  await expect(editor.locator('span[style*="--baton-accent-surface"]')).toHaveText('@file.ts');
  await client.detach();
});
