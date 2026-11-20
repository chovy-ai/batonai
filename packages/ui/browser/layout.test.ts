import { expect, test } from '@playwright/test';

const layouts = ['list', 'detail'] as const;
const themes = ['light', 'dark'] as const;
const widths = [1440, 960, 390] as const;

for (const layout of layouts) {
  for (const theme of themes) {
    for (const width of widths) {
      test(`${layout} at ${width}px in ${theme} mode`, async ({ page }) => {
        await page.setViewportSize({ width, height: 640 });
        await page.goto(
          `/iframe.html?id=browser-layout--${layout}&viewMode=story&globals=theme:${theme}`,
        );

        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        const shell = page.locator('[data-slot="app-shell"]');
        await expect(shell).toHaveAttribute('data-layout', width === 390 ? 'compact' : 'wide');
        if (layout === 'detail') {
          const mode = width === 1440 ? 'wide' : width === 960 ? 'medium' : 'compact';
          await expect(page.locator('[data-slot="detail-layout"]')).toHaveAttribute(
            'data-mode',
            mode,
          );
        }
        await expect(shell).toHaveScreenshot(`${layout}-${theme}-${width}.png`);
        if (layout === 'detail' && width === 390) {
          await page.keyboard.press('Tab');
          await expect(page.getByRole('tab', { selected: true })).toBeFocused();
          await expect(shell).toHaveScreenshot(`detail-${theme}-390-focused.png`);
        }
      });
    }
  }
}
