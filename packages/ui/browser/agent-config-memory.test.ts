import { expect, test } from '@playwright/test';

for (const theme of ['light', 'dark']) {
  test(`renders the memory body independently from frontmatter in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(
      `/iframe.html?id=agent-configuration-v2--memory-${theme}&viewMode=story&globals=theme:${theme}`,
    );
    const dialog = page.getByRole('dialog');
    const preview = dialog.locator('.agent-memory-markdown');
    await expect(preview.getByRole('heading', { level: 1 })).toHaveText(
      'PR 审查结论优先给出可执行修复方案',
    );
    await expect(preview.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(preview.locator('code').first()).toHaveCSS('display', 'inline');
    await expect(preview.locator('code').first()).toHaveCSS('position', 'static');
    await expect(
      dialog.getByRole('button', { name: /PR 审查优先给出可执行修复方案/ }),
    ).toBeVisible();

    await dialog.getByRole('radio', { name: '源码', exact: true }).click();
    const editor = dialog.locator('[data-slot=code-editor]');
    await expect(editor).toHaveAttribute('data-state', 'ready');
    await editor.getByRole('textbox').focus();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.insertText(
      '---\ntitle: 仅用于导航的标题\ndescription: 仅用于搜索的说明\n---\n# 正文自己的标题\n\n正文内容。',
    );
    await dialog.getByRole('radio', { name: '文档', exact: true }).click();
    await expect(preview.getByRole('heading', { level: 1 })).toHaveText('正文自己的标题');
    await expect(preview).toHaveText('正文自己的标题 正文内容。');
    await expect(dialog.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(dialog.getByRole('button', { name: '保存', exact: true })).toBeVisible();

    await dialog.getByRole('radio', { name: '源码', exact: true }).click();
    await expect(editor).toHaveAttribute('data-state', 'ready');
    await editor.getByRole('textbox').focus();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.insertText(
      '---\ntitle: 仅用于导航的标题\ndescription: 仅用于搜索的说明\n---\n没有一级标题的正文。',
    );
    await dialog.getByRole('radio', { name: '文档', exact: true }).click();
    await expect(preview.getByRole('heading')).toHaveCount(0);
    await expect(preview).toHaveText('没有一级标题的正文。');
    await expect(dialog.getByRole('heading', { level: 1 })).toHaveCount(0);
  });
}
