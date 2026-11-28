import { expect, test } from '@playwright/test';

for (const theme of ['light', 'dark']) {
  test(`recovers configuration save and catalog failures in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(
      `/iframe.html?id=agent-configuration-v2--failure-recovery&viewMode=story&globals=theme:${theme}`,
    );
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const name = dialog.getByRole('textbox', { name: '名称', exact: true });
    await name.fill('重试后保存的智能体');
    await expect(dialog.getByText('保存失败', { exact: true })).toBeVisible();
    await expect(name).toHaveValue('重试后保存的智能体');
    await dialog.getByRole('button', { name: '重试', exact: true }).click();
    await expect(dialog.getByText('已保存', { exact: true })).toBeVisible();
    await expect(name).toHaveValue('重试后保存的智能体');

    const navigation = dialog.locator('[data-slot=settings-navigation]');
    await navigation.locator('[data-section=skills]').click();
    await expect(dialog.getByRole('alert')).toBeVisible();
    await dialog.getByRole('button', { name: '刷新', exact: true }).click();
    await expect(dialog.getByRole('alert')).toHaveCount(0);
    await expect(dialog.getByText('git-commit-helper', { exact: true })).toBeVisible();

    await navigation.locator('[data-section=mcp]').click();
    await expect(dialog.getByRole('alert')).toBeVisible();
    await dialog.getByRole('button', { name: '重试', exact: true }).click();
    await expect(dialog.getByRole('alert')).toHaveCount(0);
    await expect(dialog.getByText('继承中', { exact: true })).toBeVisible();
    await expect(dialog.getByText('已覆盖', { exact: true })).toBeVisible();

    await navigation.locator('[data-section=memory]').click();
    await expect(dialog.getByText('无法读取记忆', { exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: '重试', exact: true }).click();
    await expect(dialog.getByText('无法读取记忆', { exact: true })).toHaveCount(0);
    await expect(
      dialog.getByRole('heading', { name: 'PR 审查结论优先给出可执行修复方案', exact: true }),
    ).toBeVisible();
    await dialog.getByRole('button', { name: /描边统一使用 ring-shadow/ }).click();
    await expect(dialog.getByRole('heading', { name: '约定', exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  });
}
