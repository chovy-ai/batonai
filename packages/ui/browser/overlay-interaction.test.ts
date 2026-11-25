import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 720 });
  await page.goto(
    '/iframe.html?id=components-overlays--workbench&viewMode=story&globals=theme:dark',
  );
});

test('returns keyboard focus from discard confirmation to the underlying draft', async ({
  page,
}) => {
  const trigger = page.getByRole('button', { name: '创建任务', exact: true }).first();
  await trigger.press('Enter');
  const dialog = page.getByRole('dialog', { name: '创建任务' });
  await expect(dialog).toHaveCSS('overflow', 'hidden');
  const name = dialog.getByRole('textbox', { name: '任务名称' });
  await expect(name).toBeFocused();
  await name.fill('检查构建结果');

  await page.keyboard.press('Escape');
  const discard = page.getByRole('alertdialog', { name: '放弃未保存的输入' });
  const keepEditing = discard.getByRole('button', { name: '继续编辑' });
  await expect(keepEditing).toBeFocused();
  // Focus can arrive before Radix activates the dialog's dismissable layer.
  await keepEditing.click({ trial: true });
  await page.keyboard.press('Escape');
  await expect(discard).toBeHidden();
  await expect(name).toBeFocused();
  await expect(name).toHaveValue('检查构建结果');

  await name.click({ trial: true });
  await page.keyboard.press('Escape');
  await discard.getByRole('button', { name: '放弃输入' }).click();
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('dismisses a popover whose trigger scrolls out of the viewport', async ({ page }) => {
  const trigger = page.getByRole('button', { name: '显示设置' });
  const popover = page.getByRole('dialog', { name: '显示设置' });
  await trigger.press('Enter');
  await expect(popover.getByRole('switch')).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(popover).toBeHidden();
  await expect(trigger).toBeFocused();
  await trigger.press('Enter');
  await expect(popover).toBeVisible();

  await page.evaluate(() => {
    document.body.style.minHeight = '200vh';
    window.scrollBy(0, 550);
  });
  await expect(trigger).not.toBeInViewport();
  await expect(popover).toBeHidden();
  await expect(trigger).not.toBeFocused();

  await trigger.scrollIntoViewIfNeeded();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
});

test('opens the context menu from the keyboard and dismisses one menu level at a time', async ({
  page,
}) => {
  const task = page.getByRole('button', { name: '检查构建结果', exact: true });
  await task.press('Shift+F10');
  const menu = page.locator('[data-slot="context-menu"]');
  await expect(menu.getByRole('menuitem', { name: '复制链接' })).toBeFocused();

  await page.keyboard.press('ArrowDown');
  await expect(menu.getByRole('menuitemcheckbox', { name: '置顶任务' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  const submenuTrigger = menu.getByRole('menuitem', { name: '打开方式' });
  await expect(submenuTrigger).toBeFocused();
  await page.keyboard.press('ArrowRight');
  const submenu = page.getByRole('menu', { name: '打开方式' });
  const firstAction = submenu.getByRole('menuitem', { name: '在此打开' });
  await expect(firstAction).toBeFocused();
  await firstAction.click({ trial: true });

  await page.keyboard.press('Escape');
  await expect(submenu).toBeHidden();
  await expect(submenuTrigger).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(task).toBeFocused();
});

test('keeps the dropdown submenu in the viewport near the right edge', async ({ page }) => {
  await page.getByRole('button', { name: '任务操作' }).press('Enter');
  const submenuTrigger = page.getByRole('menuitem', { name: '打开方式' });
  await submenuTrigger.press('ArrowRight');
  const submenu = page.getByRole('menu', { name: '打开方式' });
  await expect(submenu.getByRole('menuitem', { name: '在此打开' })).toBeFocused();
  await expect(submenu).toBeInViewport({ ratio: 1 });
});

test('restores focus to an available action after deleting the example task', async ({ page }) => {
  const trigger = page.getByRole('button', { name: '删除任务' });
  await trigger.press('Enter');
  const dialog = page.getByRole('alertdialog', { name: '删除任务' });
  await expect(dialog.getByRole('button', { name: '取消' })).toBeFocused();
  await dialog.getByRole('button', { name: '删除任务' }).click();
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeDisabled();
  await expect(
    page.getByRole('region', { name: '状态对照' }).getByRole('button', { name: '创建任务' }),
  ).toBeFocused();
});

test('checks the copy control in place without introducing a page message', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const matrix = page.getByRole('region', { name: '状态对照' });
  const copy = matrix.getByRole('button', { name: '复制任务链接' });
  const heading = page.getByRole('heading', { name: '交互预览' });
  const top = (await heading.boundingBox())?.y;
  await copy.press('Enter');
  const copied = matrix.getByRole('button', { name: '已复制任务链接' });
  await expect(copied).toBeFocused();
  await expect(copied.locator('svg')).toHaveAttribute('data-icon', 'check');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    'https://example.com/tasks/build-results',
  );
  expect((await heading.boundingBox())?.y).toBe(top);
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0);

  const row = page.getByRole('region', { name: '实际场景' });
  const menuTrigger = row.getByRole('button', { name: '任务操作' });
  await menuTrigger.press('Enter');
  await page.getByRole('menuitem', { name: '复制链接' }).press('Enter');
  await expect(menuTrigger).toHaveAttribute('data-copy-status', 'copied');
  await expect(menuTrigger.locator('svg')).toHaveAttribute('data-icon', 'check');
  await expect(menuTrigger).toBeFocused();
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0);
});

test('updates visible state in the row and uses a Toast for a simulated navigation', async ({
  page,
}) => {
  const row = page.getByRole('region', { name: '实际场景' });
  const status = row.getByText('已完成', { exact: true });
  await expect(status).toBeVisible();
  await page.getByRole('button', { name: '显示设置' }).press('Enter');
  const setting = page.getByRole('dialog', { name: '显示设置' }).getByRole('switch');
  await setting.press('Space');
  await expect(status).toBeHidden();
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0);
  await setting.press('Escape');

  await page.getByRole('button', { name: '搜索命令' }).press('Enter');
  await page.getByRole('option', { name: '查看我的任务' }).click();
  await expect(page.locator('[data-sonner-toast]')).toHaveText(/已选择「查看我的任务」/);
});
