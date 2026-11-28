import { expect, test } from '@playwright/test';

for (const theme of ['light', 'dark']) {
  test(`preserves compact action icon sizes in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(
      `/iframe.html?id=agent-configuration-v2--detail-${theme}&viewMode=story&globals=theme:${theme}`,
    );
    const conversation = page.getByRole('button', { name: '发起对话', exact: true });
    await expect(conversation).toBeVisible();
    const title = page.getByRole('heading', { name: '代码审查员', exact: true });
    await expect(title).toHaveCSS('font-size', '22px');
    await expect(title).toHaveCSS('line-height', '28px');
    const rail = page.getByRole('navigation', { name: '功能入口' });
    const settingsIcon = rail
      .getByRole('button', { name: '设置', exact: true })
      .locator('svg')
      .first();
    await expect(settingsIcon).toHaveCSS('width', '18px');
    await expect(rail.locator('[data-slot=icon-rail-indicator]')).toHaveCSS('left', '2px');
    await expect(conversation.locator('svg')).toHaveCSS('width', '13.5px');
    await expect(conversation).toHaveCSS('height', '28px');
    await expect(
      page.getByRole('button', { name: '编辑指令', exact: true }).locator('svg'),
    ).toHaveCSS('width', '13px');
    await expect(
      page.getByRole('button', { name: '展开完整指令', exact: true }).locator('svg'),
    ).toHaveCSS('width', '12px');
    const instructions = page.locator('[data-slot=clamped-content]');
    const expand = instructions.getByRole('button', { name: '展开完整指令', exact: true });
    const viewport = instructions.locator('div[id]');
    await expect(viewport).toHaveCSS('max-height', '100px');
    await expect(instructions.locator('[inert]')).toHaveCount(1);
    await expand.click();
    await expect(viewport).toHaveCSS('mask-image', 'none');
    await expect(instructions.locator('[inert]')).toHaveCount(0);
    await expect(instructions.getByText('输出格式', { exact: true })).toBeVisible();
    await instructions.getByRole('button', { name: '收起', exact: true }).click();
    await expect(viewport).toHaveCSS('max-height', '100px');
    await expect(instructions.locator('[inert]')).toHaveCount(1);
    await page.getByRole('button', { name: '管理', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole('button', { name: '添加技能', exact: true }).locator('svg'),
    ).toHaveCSS('width', '14px');
    await expect(
      dialog.getByRole('button', { name: '刷新', exact: true }).locator('svg'),
    ).toHaveCSS('width', '14px');
    const paused = dialog.getByText('已暂停', { exact: true });
    await expect(paused).toHaveCSS('width', '49px');
    const pausedIcon = dialog
      .locator('[data-slot=semantic-icon]')
      .filter({ has: page.locator('svg.text-faint-foreground') });
    await expect(pausedIcon).toHaveCount(1);
  });
}
