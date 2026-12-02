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
  ['short', 156],
  ['medium', 202],
  ['long', 280],
  ['max', 308],
  ['running', 156],
] as const) {
  test(`keeps the v6 ${variant} draft height with native editing`, async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 700 });
    await page.goto(story(`composer-${variant}`));
    const editor = page.locator('[data-slot=composer-input]');
    const tray = page.locator('[data-slot="message-composer-tray"]');
    await expect.poll(async () => (await tray.boundingBox())?.height).toBe(height);
    const draftValue = page.getByLabel('Draft value');
    const original = await draftValue.textContent();
    await editor.focus();
    await editor.press('ControlOrMeta+A');
    await editor.press('ArrowRight');
    await editor.press('Shift+Enter');
    await editor.pressSequentially('edited');
    await expect(draftValue).toHaveText(`${original}\nedited`);
    await expect(editor).toContainText('edited');
    await expect(
      page.getByRole('button', { name: variant === 'running' ? 'Stop' : 'Send', exact: true }),
    ).toBeInViewport();
  });
}

test('keeps mixed glyphs, scrolling and composition in the same editable surface', async ({
  page,
}) => {
  await page.goto(story('composer-max'));
  const editor = page.locator('[data-slot=composer-input]');
  const draft = '请检查 @tokens.css 和 `min-h: 48px`\n'.repeat(30);
  await editor.fill(draft);
  await editor.hover();
  await page.mouse.wheel(0, -100);
  expect(await editor.evaluate((field) => field.scrollHeight > field.clientHeight)).toBe(true);
  const draftValue = page.getByLabel('Draft value');
  const before = await draftValue.textContent();
  await editor.dispatchEvent('compositionstart', { data: '中' });
  await editor.dispatchEvent('keydown', {
    key: 'Enter',
    code: 'Enter',
    isComposing: true,
    bubbles: true,
    cancelable: true,
  });
  await expect(draftValue).toHaveText(before ?? '');
  await editor.dispatchEvent('compositionend', { data: '中' });
  await expect(draftValue).toHaveText(before ?? '');
  await expect(editor.locator('span[style*="--baton-accent-surface"]').first()).toHaveCSS(
    'font-size',
    '12.5px',
  );
});

test('loads and filters additional slash commands without losing keyboard selection', async ({
  page,
}) => {
  await page.goto(story('composer-slash'));
  const editor = page.locator('[data-slot=composer-input]');
  await editor.fill('/');
  const panel = page.getByRole('dialog');
  await expect(panel.getByRole('option')).toHaveCount(5);
  await panel.getByRole('button', { name: 'Load more commands' }).click();
  await expect(panel.getByRole('option')).toHaveCount(6);
  await editor.fill('/help');
  await expect(panel.getByRole('option')).toHaveCount(1);
  await editor.press('Enter');
  await expect(editor).toHaveText('');
  await editor.fill('Before  after');
  await editor.press('ControlOrMeta+A');
  await editor.press('ArrowLeft');
  for (let step = 0; step < 7; step++) {
    await editor.press('ArrowRight');
  }
  await page.keyboard.insertText('/verify');
  await expect(panel.getByRole('option', { name: /verify-ui/ })).toBeVisible();
  await editor.press('Tab');
  await expect(editor).toHaveText('Before /verify-ui after');
  await page.keyboard.insertText('again ');
  await expect(editor).toHaveText('Before /verify-ui again after');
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
      const editor = page.locator('[data-slot=composer-input]');
      await editor.fill('A wrapped draft with @tokens.css and inline `code` '.repeat(5));
      const metrics = await editor.evaluate((field) => {
        return {
          field: getComputedStyle(field).font,

          width: field.clientWidth,
          scrollWidth: field.scrollWidth,
        };
      });
      expect(metrics.field).toContain('16px');
      expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.width);
    });
  }
});

test('restores short-draft line metrics after leaving the height cap', async ({ page }) => {
  await page.goto(story('composer-max'));
  const editor = page.locator('[data-slot=composer-input]');
  const owner = page.locator('[data-slot="composer-editor"]');
  await expect(owner).toHaveAttribute('data-capped', 'true');
  await expect(editor).toHaveCSS('line-height', '22.5px');
  await editor.fill('A short draft');
  await expect(owner).not.toHaveAttribute('data-capped');
  await expect(editor).toHaveCSS('line-height', '22.5px');
  await expect(page.locator('[data-slot="message-composer-tray"]')).toHaveCSS('height', '156px');
});

test('keeps the model selection marker visible while reasoning changes', async ({ page }) => {
  await page.goto(story('composer-short'));
  await page
    .getByRole('button', { name: 'Model & reasoning effort Claude Sonnet 4.6 High', exact: true })
    .click();
  const model = page.getByRole('option', { name: /Claude Sonnet 4.6/ });
  await expect(model.locator('svg[data-icon="check"]')).toBeVisible();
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
  await expect(model.locator('svg[data-icon="check"]')).toBeVisible();
});
