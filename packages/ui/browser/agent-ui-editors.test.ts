import { expect, test } from '@playwright/test';
import { openAgentUiStory } from './agent-ui-story';

test('loads Monaco and its worker, renders highlighting and reports YAML syntax', async ({
  page,
}) => {
  const workerFuture = page.waitForEvent('worker', (worker) =>
    /editor[-.]worker/u.test(worker.url()),
  );
  await openAgentUiStory(page, 'documents', 'code-editor');
  const code = page.locator('[data-slot=code-editor]');
  await expect(code).toHaveAttribute('data-state', 'ready');
  await expect(code.locator('.line-numbers').filter({ hasText: /^1$/u })).toHaveText('1');
  const tokens = code.locator('.view-line');
  await expect(
    tokens.filter({ hasText: 'title:' }).locator('span[class^=mtk]').first(),
  ).toBeVisible();
  await expect(
    tokens.filter({ hasText: '按严重程度排序问题' }).last().locator('span[class^=mtk]').first(),
  ).toBeVisible();
  const input = code.getByRole('textbox', { name: /记忆文档/ });
  await input.focus();
  await page.keyboard.press('Control+Space');
  const worker = await workerFuture;
  await expect.poll(() => worker.evaluate(() => typeof self.postMessage)).toBe('function');
  await page.keyboard.press('Escape');
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText('---\ntitle: [\n---\n# 标题');
  await expect(code.getByText('YAML 错误').locator('..')).toContainText('1');
  await expect(code).toContainText('行 4，列 5');
  await expect(code).toContainText(/\d+ B \/ 8 KB/u);
});

test('loads the editor when the production build shortens theme colors', async ({ page }) => {
  await openAgentUiStory(page, 'documents', 'code-editor');
  const shorthand = await page
    .locator('html')
    .evaluate((root) =>
      getComputedStyle(root)
        .getPropertyValue('--baton-surface-panel')
        .trim()
        .replace(/(.)\1/gu, '$1'),
    );
  expect(shorthand).toHaveLength(4);
  await page.addInitScript((panel) => {
    document.addEventListener('DOMContentLoaded', () => {
      document.documentElement.style.setProperty('--baton-surface-panel', panel);
    });
  }, shorthand);
  await openAgentUiStory(page, 'documents', 'code-editor');
  const editor = page.locator('[data-slot=code-editor]');
  await expect(editor).toHaveAttribute('data-state', 'ready');
  await expect(editor.getByRole('textbox', { name: /记忆文档/ })).toBeVisible();
});

test('navigates memory folders with arrows and retains visible selection', async ({ page }) => {
  await openAgentUiStory(page, 'documents', 'file-tree');
  const tree = page.getByRole('tree');
  await tree.focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowLeft');
  await expect(tree.getByRole('treeitem', { name: /feedback/ })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await page.keyboard.press('ArrowRight');
  await expect(tree.getByRole('treeitem', { name: /feedback/ })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  await page.keyboard.press('ArrowDown');
  await expect(tree.getByRole('treeitem', { name: 'no-nitpick-format.md' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
});

test('hides the floating action bar after its save action', async ({ page }) => {
  await openAgentUiStory(page, 'documents', 'unsaved-bar');
  await expect(page.getByRole('status')).toHaveText('已修改：1 个文件');
  await page.getByRole('button', { name: '保存修改' }).click();
  await expect(page.getByRole('region', { name: '未保存的改动' })).toHaveCount(0);
});
