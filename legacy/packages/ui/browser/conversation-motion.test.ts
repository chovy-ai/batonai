import { expect, test } from '@playwright/test';

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`conversation disclosure, selection and composer respect ${reducedMotion} motion`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion });
    await page.goto('/iframe.html?id=conversation-motion--interactive&viewMode=story');
    const marker = page.locator('[data-slot=icon-rail-indicator]');
    const content = page.locator('[data-slot=collapsible-content]');
    const spinner = page.locator('[data-slot=spinner]');
    const tool = page.getByRole('button', { name: 'Tool output' });
    const editor = page.locator('[data-slot=composer-input]');
    await expect(marker).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 18)');
    await expect(page.locator('[data-slot=icon-rail-item] svg').first()).toHaveCSS('width', '20px');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(marker).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 62)');
    await tool.click();
    await expect(content).toHaveCSS('height', '132px');
    await tool.click();
    await expect(content).toHaveAttribute('inert');
    await tool.click();
    await expect(content).toHaveCSS('height', '132px');
    await expect(content).not.toHaveAttribute('inert');
    await tool.click();
    await expect(content).toHaveCSS('height', '0px');
    await expect(content).toHaveAttribute('aria-hidden', 'true');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeVisible();
    await expect(editor).toHaveCSS('height', '52px');
    await expect(editor).toHaveCSS('outline-style', 'none');
    const durations = await page
      .locator('[data-slot=collapsible-content],[data-slot=composer-input]')
      .evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).transitionDuration));
    expect(durations).toEqual(reducedMotion === 'reduce' ? ['0s', '0s'] : ['0.22s', '0.22s']);
    if (reducedMotion === 'reduce') {
      await expect(spinner).toHaveCSS('animation-name', 'none');
      await expect(spinner).toHaveCSS('clip-path', 'circle(20%)');
    } else {
      await expect(spinner).toHaveCSS('animation-duration', '1.4s');
    }
  });
}
