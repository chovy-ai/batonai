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
  const name = dialog.getByRole('textbox', { name: '任务名称' });
  await expect(name).toBeFocused();
  await name.fill('检查构建结果');

  await page.keyboard.press('Escape');
  const discard = page.getByRole('alertdialog', { name: '放弃未保存的输入' });
  await expect(discard.getByRole('button', { name: '继续编辑' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(discard).toBeHidden();
  await expect(name).toBeFocused();
  await expect(name).toHaveValue('检查构建结果');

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
