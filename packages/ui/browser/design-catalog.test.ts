import { expect, test } from '@playwright/test';

const display = '/iframe.html?id=components-data-display--workbench&viewMode=story';

test('keeps data display within the catalog at 390px in both themes', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });

  for (const theme of ['light', 'dark']) {
    await page.goto(`${display}&globals=theme:${theme}`);
    await expect(page.getByRole('heading', { name: '数据展示', exact: true })).toBeVisible();
    const canvas = page.locator('.catalog-content');
    await expect
      .poll(() => canvas.evaluate((element) => element.scrollWidth - element.clientWidth))
      .toBe(0);
  }
});

test('makes the full file path available on keyboard focus', async ({ page }) => {
  await page.goto(display);
  const path = '/Users/alice/workspace/batonai/packages/ui/src/format.ts';
  const value = page.getByRole('button', { name: path, exact: true });
  await value.focus();
  await expect(page.getByRole('tooltip')).toHaveText(path);
});

test.describe('touch path controls', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('shows hover-revealed copy controls on a touch screen', async ({ page }) => {
    await page.goto(display);
    const path = page
      .locator('[data-slot="path-text"]')
      .filter({ has: page.getByRole('button', { name: /src\/format\.ts$/ }) });
    const copy = path.getByRole('button', { name: '复制路径' });
    await expect(copy.locator('..')).toHaveCSS('opacity', '1');
  });
});
