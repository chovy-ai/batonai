import { expect, test } from '@playwright/test';

for (const theme of ['light', 'dark']) {
  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    test(`keeps the project ring aligned after overlay motion in ${theme}/${reducedMotion}`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion });
      await page.goto(
        `/iframe.html?id=components-project-picker-dialog--default&viewMode=story&globals=theme:${theme}`,
      );
      const badge = page.locator('[data-slot=project-icon][data-tier=empty]');
      await expect(badge).toBeVisible();
      await badge.evaluate(async (node) => {
        await Promise.all(
          node
            .closest('[role=dialog]')
            ?.getAnimations()
            .map((animation) => animation.finished) ?? [],
        );
      });
      const readRing = () =>
        badge.evaluate((node) => {
          const style = getComputedStyle(node);
          const mask = style.getPropertyValue('--baton-badge-ring-mask');
          const svg = decodeURIComponent(mask.slice(mask.indexOf(',') + 1, mask.lastIndexOf('"')));
          const rect = new DOMParser().parseFromString(svg, 'image/svg+xml').querySelector('rect');
          return {
            width: Number(rect?.getAttribute('width')),
            height: Number(rect?.getAttribute('height')),
            layoutWidth: Number.parseFloat(style.width),
            layoutHeight: Number.parseFloat(style.height),
          };
        });
      const initial = await readRing();
      expect(initial.width).toBe(initial.layoutWidth);
      expect(initial.height).toBe(initial.layoutHeight);

      // Layout resizing under a transform must also retain native, fractional dimensions.
      await badge.evaluate((node) => {
        node.style.width = '23.5px';
        node.style.height = '21.25px';
        node.style.transform = 'scale(0.98)';
      });
      await expect.poll(readRing).toEqual({
        width: 23.5,
        height: 21.25,
        layoutWidth: 23.5,
        layoutHeight: 21.25,
      });
    });
  }
}
