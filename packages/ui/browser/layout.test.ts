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
        await expect(shell).toHaveAttribute('data-navigation', 'rail');
        await expect(shell.locator('[data-slot="app-shell-rail"]')).toHaveCSS('width', '48px');
        await expect(shell.locator('[data-slot="app-shell-titlebar"]')).toHaveCSS('height', '40px');
        await expect(shell.locator('[data-slot="app-shell-titlebar"]')).toHaveCSS(
          'border-bottom-width',
          '0px',
        );
        await expect(shell.getByRole('tablist')).toHaveCount(0);
        const panel = shell.locator('[data-slot="app-shell-panel"]');
        await expect(panel).toHaveCSS('border-radius', '10px');
        await expect(panel).toHaveCSS('border-top-width', '0px');
        await expect
          .poll(() => panel.evaluate((element) => getComputedStyle(element, '::after').boxShadow))
          .toMatch(/0px 0px 0px 1px/);
        await expect
          .poll(() =>
            panel.evaluate((element) => getComputedStyle(element, '::after').pointerEvents),
          )
          .toBe('none');
        if (layout === 'detail') {
          const mode = width === 1440 ? 'wide' : width === 960 ? 'medium' : 'compact';
          await expect(page.locator('[data-slot="detail-layout"]')).toHaveAttribute(
            'data-mode',
            mode,
          );
        }
        await expect(shell).toHaveScreenshot(`${layout}-${theme}-${width}.png`);
        if (layout === 'detail' && width === 390) {
          const backButton = shell.getByRole('button', { name: '后退', exact: true });
          await page.keyboard.press('Tab');
          await expect(backButton).toBeFocused();
          await expect(shell).toHaveScreenshot(`detail-${theme}-390-focused.png`);
        }
      });
    }
  }
}
