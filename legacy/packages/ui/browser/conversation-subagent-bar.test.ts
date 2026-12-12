import { expect, test } from '@playwright/test';

for (const theme of ['light', 'dark']) {
  for (const state of ['completed', 'working']) {
    test(`keeps the ${state} model readable and parent action reachable in ${theme}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(
        `/iframe.html?id=conversation-subagent-bar--${state}&viewMode=story&globals=theme:${theme}`,
      );
      const bar = page.locator('[data-slot=conversation-subagent-bar]');
      const model = bar.locator('[data-slot=conversation-subagent-model]');
      await expect(model).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      // scrollWidth/clientWidth round to integers and miss the fractional clipping
      // that previously replaced the model suffix with an ellipsis.
      expect(
        await model.evaluate((node) => {
          const text = document.createRange();
          text.selectNodeContents(node);
          return text.getBoundingClientRect().width <= node.getBoundingClientRect().width;
        }),
      ).toBe(true);
      await expect(bar.locator('input,textarea,[contenteditable]')).toHaveCount(0);
      await page.setViewportSize({ width: 390, height: 700 });
      const parent = bar.getByRole('button', { name: 'Open parent' });
      await parent.focus();
      await expect(parent).toBeFocused();
      await expect(parent).toBeInViewport();
      expect(await bar.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
    });
  }
}
