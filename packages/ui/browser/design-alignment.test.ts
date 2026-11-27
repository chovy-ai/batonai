import { expect, test } from '@playwright/test';

const story = (name: string) =>
  `/iframe.html?id=validation-design-alignment--${name}&viewMode=story`;

test('returns focus without reopening a tooltip over adjacent actions', async ({ page }) => {
  await page.goto(story('overlay-focus'));
  const trigger = page.getByRole('button', { name: 'Appearance', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Appearance' });
  const tooltip = page.getByRole('tooltip');
  await trigger.press('Enter');
  await expect(dialog.getByRole('button')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(tooltip).toBeHidden();
  await page.getByRole('button', { name: 'Adjacent action' }).click();
  await trigger.hover();
  await expect(tooltip).toHaveText('Appearance');
  await page.keyboard.press('Escape');
  await expect(tooltip).toBeHidden();
  await trigger.focus();
  await expect(tooltip).toBeVisible();
});

for (const [variant, height] of [
  ['short', 140],
  ['medium', 184],
  ['long', 260],
  ['max', 284],
  ['running', 166],
] as const) {
  test(`keeps the v5 ${variant} draft height with native editing`, async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 700 });
    await page.goto(story(`composer-${variant}`));
    const editor = page.locator('textarea');
    const tray = page.locator('[data-slot="message-composer-tray"]');
    await expect.poll(async () => (await tray.boundingBox())?.height).toBe(height);
    const original = await editor.inputValue();
    await editor.focus();
    await editor.evaluate((field: HTMLTextAreaElement) =>
      field.setSelectionRange(field.value.length, field.value.length),
    );
    await editor.press('Shift+Enter');
    await editor.pressSequentially('edited');
    await expect(editor).toHaveValue(`${original}\nedited`);
    await expect(page.locator('[data-slot="composer-editor"] [aria-hidden="true"]')).toContainText(
      'edited',
    );
    await expect(
      page.getByRole('button', { name: variant === 'running' ? 'Stop' : 'Send', exact: true }),
    ).toBeInViewport();
  });
}

test('keeps decoration, scrolling and IME on the native text value', async ({ page }) => {
  await page.goto(story('composer-max'));
  const editor = page.locator('textarea');
  const draft = '请检查 @tokens.css 和 `min-h: 48px`\n'.repeat(30);
  await editor.fill(draft);
  await editor.evaluate((field: HTMLTextAreaElement) => {
    field.scrollTop = 100;
    field.dispatchEvent(new Event('scroll', { bubbles: true }));
  });
  await expect
    .poll(() =>
      page
        .locator('[data-slot="composer-editor"] [aria-hidden="true"]')
        .evaluate((el) => el.scrollTop),
    )
    .toBe(100);
  await editor.dispatchEvent('compositionstart', { data: '中' });
  await editor.dispatchEvent('keydown', {
    key: 'Enter',
    code: 'Enter',
    isComposing: true,
    bubbles: true,
    cancelable: true,
  });
  await expect(editor).toHaveValue(draft);
  await editor.dispatchEvent('compositionend', { data: '中' });
  await expect(editor).toHaveValue(draft);
  const fonts = await editor.evaluate((field) => {
    const mirror = field.parentElement?.querySelector('[aria-hidden="true"] > div');
    return { field: getComputedStyle(field).font, mirror: mirror && getComputedStyle(mirror).font };
  });
  expect(fonts.mirror).toBe(fonts.field);
});

test('loads and filters additional slash commands without losing keyboard selection', async ({
  page,
}) => {
  await page.goto(story('composer-slash'));
  const editor = page.locator('textarea');
  await editor.fill('/');
  const panel = page.getByRole('dialog');
  await expect(panel.getByRole('option')).toHaveCount(5);
  await panel.getByRole('button', { name: 'Load more commands' }).click();
  await expect(panel.getByRole('option')).toHaveCount(6);
  await editor.fill('/help');
  await expect(panel.getByRole('option')).toHaveCount(1);
  await editor.press('Enter');
  await expect(editor).toHaveValue('/help ');
  await editor.fill('/');
  await expect(panel.getByRole('option')).toHaveCount(5);
});

test('searches and selects branches through controlled picker callbacks', async ({ page }) => {
  await page.goto(story('composer-short'));
  await page.getByRole('button', { name: /codex\/devin-ui/ }).click();
  const panel = page.getByRole('dialog');
  await panel.getByRole('textbox', { name: 'Search or create a branch…' }).fill('main');
  await expect(panel.getByRole('option')).toHaveCount(1);
  await panel.getByRole('option').click();
  await expect(panel.getByRole('option')).toHaveAttribute('aria-selected', 'true');
});

test.describe('touch editing metrics', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 700 } });
  for (const name of ['composer-short', 'compact']) {
    test(`preserves native caret metrics for ${name} on a touch viewport`, async ({ page }) => {
      await page.goto(
        name === 'compact'
          ? '/iframe.html?id=components-message-composer--workbench&viewMode=story'
          : story(name),
      );
      const editor = page.locator('textarea');
      await editor.fill('A wrapped draft with @tokens.css and inline `code` '.repeat(5));
      const metrics = await editor.evaluate((field) => {
        const mirror = field.parentElement?.querySelector('[aria-hidden="true"] > div');
        return {
          field: getComputedStyle(field).font,
          mirror: mirror && getComputedStyle(mirror).font,
          width: field.clientWidth,
          scrollWidth: field.scrollWidth,
        };
      });
      expect(metrics.mirror).toBe(metrics.field);
      expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.width);
    });
  }
});

test('restores short-draft line metrics after leaving the height cap', async ({ page }) => {
  await page.goto(story('composer-max'));
  const editor = page.locator('textarea');
  const owner = page.locator('[data-slot="composer-editor"]');
  await expect(owner).toHaveAttribute('data-capped', 'true');
  await expect(editor).toHaveCSS('line-height', '20.5px');
  await editor.fill('A short draft');
  await expect(owner).not.toHaveAttribute('data-capped');
  await expect(editor).toHaveCSS('line-height', '21.5px');
  await expect(page.locator('[data-slot="message-composer-tray"]')).toHaveCSS('height', '140px');
});

test('keeps the model selection marker beside its label while reasoning changes', async ({
  page,
}) => {
  await page.goto(story('composer-short'));
  await page
    .getByRole('button', { name: 'Model & reasoning effort Claude Sonnet 4.6 High', exact: true })
    .click();
  const model = page.getByRole('option', { name: /Claude Sonnet 4.6/ });
  await expect(model.locator('[data-slot="command-item-label"] svg')).toBeVisible();
  await page.getByRole('radio', { name: 'Low', exact: true }).click();
  await expect(model).toHaveAttribute('data-current', 'true');
  const divider = await page.getByRole('group', { name: 'Model provider' }).evaluate((rail) => {
    const style = getComputedStyle(rail, '::after');
    return {
      width: Number.parseFloat(style.width),
      height: Number.parseFloat(style.height),
      shadow: style.boxShadow,
    };
  });
  expect(divider.width).toBeGreaterThan(0);
  expect(divider.height).toBeGreaterThan(0);
  expect(divider.shadow).not.toBe('none');
  await expect(model.locator('[data-slot="command-item-label"] svg')).toBeVisible();
});
