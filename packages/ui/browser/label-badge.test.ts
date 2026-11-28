import { expect, test } from '@playwright/test';

for (const theme of ['light', 'dark']) {
  test(`positions MCP badges and preserves long labels in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(
      `/iframe.html?id=agent-configuration-v2--mcp-${theme}&viewMode=story&globals=theme:${theme}`,
    );
    const rows = page.getByRole('dialog').locator('[data-slot=label-badge]');
    await expect(rows).toHaveCount(2);
    await page.evaluate(() => document.fonts.ready);
    const positions = await rows.evaluateAll((elements) =>
      elements.map((element) => {
        const badge = element.querySelector('[data-slot=badge]');
        return badge?.getBoundingClientRect().x;
      }),
    );
    // Coordinates from the managed MCP rows in the configuration SVG.
    expect(positions).toEqual([644, 671]);

    await page.goto(
      `/iframe.html?id=components-agent-ui-config-controls--${theme}&viewMode=story&globals=theme:${theme}`,
    );
    const row = page.locator('[data-slot=label-badge]');
    const label = row.getByRole('button', { name: '用于验证超长名称截断的本地浏览器服务' });
    await expect(label).toBeVisible();
    const bounds = await row.evaluate((element) => {
      const label = element.querySelector('[data-slot=truncated-text]');
      const badge = element.querySelector('[data-slot=badge]');
      return {
        right: element.getBoundingClientRect().right,
        labelRight: label?.getBoundingClientRect().right,
        badgeLeft: badge?.getBoundingClientRect().left,
        badgeRight: badge?.getBoundingClientRect().right,
      };
    });
    expect(bounds.labelRight).toBeLessThan(bounds.badgeLeft ?? 0);
    expect(bounds.badgeRight).toBeLessThanOrEqual(bounds.right);
    await label.focus();
    await expect(label).toHaveCSS('outline-style', 'none');
    await expect(page.getByRole('tooltip')).toHaveText('用于验证超长名称截断的本地浏览器服务');
  });
}
