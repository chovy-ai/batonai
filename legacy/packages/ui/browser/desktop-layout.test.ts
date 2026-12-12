import { expect, test } from '@playwright/test';

const workbench = '/iframe.html?id=components-desktop-layout--workbench&viewMode=story';

test('keeps the focused run when switching between split and compact views', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 640 });
  await page.goto(workbench);
  const separator = page.getByRole('separator', { name: '调整运行列表宽度' });
  const row = page.getByRole('button', { name: '渲染进程检查', exact: true });

  await expect(separator).toBeVisible();
  await row.focus();
  await page.setViewportSize({ width: 390, height: 640 });
  await expect(separator).toBeHidden();
  await expect(row).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: '返回运行列表' })).toBeFocused();
  await page.setViewportSize({ width: 1440, height: 640 });
  await expect(separator).toBeVisible();
  await expect(row).toBeFocused();
  await expect(row).toHaveAttribute('aria-pressed', 'true');
});

test('scrolls overflowing tabs without moving the page until the strip reaches its edge', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 640 });
  await page.goto(workbench);
  const strip = page.getByRole('tablist');
  await strip.hover();
  await expect
    .poll(() => strip.evaluate((element) => element.scrollWidth - element.clientWidth))
    .toBeGreaterThan(0);

  await page.mouse.wheel(0, 100);
  await expect.poll(() => strip.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);

  await strip.evaluate((element) => {
    element.scrollLeft = element.scrollWidth;
  });
  await page.mouse.wheel(0, 100);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
});
