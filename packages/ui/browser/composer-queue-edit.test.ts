import { expect, test } from '@playwright/test';

for (const theme of ['light', 'dark']) {
  test(`keeps the queue edit prefix aligned with native input and preserves save/stop in ${theme}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(
      `/iframe.html?id=components-message-composer--queue-edit&viewMode=story&globals=theme:${theme}`,
    );
    const editor = page.getByRole('textbox');
    const badge = page.locator('[data-slot="composer-edit-header"]');
    const surface = page.locator('[data-slot="message-composer-surface"]');
    const save = page.getByRole('button', { name: 'Save', exact: true });
    await expect(editor).toBeEditable();
    await expect(editor).toHaveAttribute('aria-description', 'Editing #2');
    await expect(save).toBeVisible();
    await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeVisible();
    await expect(surface).toHaveCSS('height', '112px');
    const geometry = await editor.evaluate((field) => {
      const marker = document.querySelector('[data-slot="composer-edit-header"]');
      if (!marker) {
        throw new Error('Missing inline queue edit marker');
      }
      return {
        indent: parseFloat(getComputedStyle(field.firstElementChild ?? field).textIndent),
        width: marker.getBoundingClientRect().width,
        top: field.getBoundingClientRect().top - marker.getBoundingClientRect().top,
      };
    });
    expect(geometry.indent).toBe(geometry.width + 6);
    expect(geometry.top).toBe(1);
    await editor.fill('Saved queue revision');
    await editor.press('Control+Enter');
    await expect(page.getByLabel('Saved message')).toHaveText('Saved queue revision');
    await expect(page.getByLabel('Stop count')).toHaveText('0');
    await expect(editor).toHaveText('Unsent draft');
    await expect(badge).toHaveCount(0);
    await expect(editor).toHaveCSS('text-indent', '0px');
    await page.getByRole('button', { name: 'Edit queue item' }).click();
    await editor.fill(
      Array.from(
        { length: 30 },
        () => 'Long edited message wraps and scrolls without shifting the native caret.',
      ).join('\n'),
    );
    await expect(editor).toHaveCSS('height', '204px');
    expect(await editor.evaluate((field) => field.scrollHeight > field.clientHeight)).toBe(true);
    await expect(save).toBeInViewport();
    await editor.press('Escape');
    await expect(editor).toHaveText('Unsent draft');
    await expect(page.getByLabel('Saved message')).toHaveText('Saved queue revision');
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    await expect(page.getByLabel('Stop count')).toHaveText('1');
  });
}
