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

test('tabs into source and diff only when their content needs scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(display);
  await page.getByRole('button', { name: /查看源代码/ }).press('Enter');

  const source = page.getByRole('region', { name: 'format.ts', exact: true });
  const code = source.locator('pre');
  const diff = page.getByRole('region', { name: '差异内容' });
  await expect(code).not.toHaveAttribute('tabindex', '0');
  await expect(diff).not.toHaveAttribute('tabindex', '0');

  await page.setViewportSize({ width: 390, height: 844 });
  const codeScroll = source.getByRole('region', { name: 'format.ts内容' });
  for (const [copy, viewport] of [
    [source.getByRole('button', { name: '复制代码' }), codeScroll],
    [page.getByRole('button', { name: '复制差异' }), diff],
  ] as const) {
    await expect(viewport).toHaveAttribute('tabindex', '0');
    await copy.focus();
    await page.keyboard.press('Tab');
    await expect(viewport).toBeFocused();
    const before = await viewport.evaluate((element) => element.scrollLeft);
    await page.keyboard.press(before === 0 ? 'ArrowRight' : 'ArrowLeft');
    await expect.poll(() => viewport.evaluate((element) => element.scrollLeft)).not.toBe(before);
  }
});

test('uses one palette surface and preserves keyboard focus in a short window', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 420 });
  await page.goto(
    '/iframe.html?id=components-page-compositions--workbench&viewMode=story&globals=theme:dark',
  );
  const trigger = page.getByRole('button', { name: /打开命令面板/ });
  await trigger.press('Enter');

  const palette = page.getByRole('dialog', { name: '命令面板' });
  const search = palette.getByRole('combobox');
  await expect(search).toBeFocused();
  const transparent = await search.evaluate((input) => getComputedStyle(input).backgroundColor);
  await expect(search.locator('..')).toHaveCSS('background-color', transparent);
  await expect(palette.locator('footer')).toBeInViewport();
  await expect(palette.locator('footer')).toHaveCSS('background-color', transparent);

  const activeOption = palette.getByRole('option', { selected: true });
  const initialOptionId = (await activeOption.getAttribute('id')) ?? '';
  expect(initialOptionId).not.toBe('');
  await expect(search).toHaveAttribute('aria-activedescendant', initialOptionId);
  await page.emulateMedia({ forcedColors: 'active' });
  await expect(activeOption).toHaveCSS('outline-width', '2px');
  await search.press('ArrowDown');
  await expect(activeOption).not.toHaveAttribute('id', initialOptionId);
  const nextOptionId = (await activeOption.getAttribute('id')) ?? '';
  expect(nextOptionId).not.toBe('');
  await expect(search).toHaveAttribute('aria-activedescendant', nextOptionId);
  await search.press('Escape');
  await expect(palette).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('keeps one mobile catalog entry and a compact header with no matching tokens', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 820 });
  const managerNavigation = page.getByRole('button', { name: 'Open navigation menu' });
  const regularStory = '/?path=/story/components-agent-ui-documents--markdown-editor';
  await page.goto(regularStory);
  await expect(managerNavigation).toBeVisible();

  await page.goto('/?path=/story/foundations-theme--tokens');
  const preview = page.frameLocator('#storybook-preview-iframe');
  const directory = preview.getByRole('button', { name: '展开目录' });
  await expect(directory).toBeVisible();
  await expect(managerNavigation).toBeHidden();

  const sidebar = preview.getByRole('complementary', { name: 'BatonAI 设计库' });
  const headerHeight = await sidebar.evaluate((element) => element.getBoundingClientRect().height);
  await preview.getByRole('searchbox').fill('不存在的主题变量');
  await expect(preview.getByRole('navigation', { name: '变量分类' })).toHaveCount(0);
  await expect(sidebar).toHaveCSS('height', `${headerHeight}px`);

  await directory.press('Enter');
  await expect(preview.getByRole('link', { name: '文字与间距' })).toBeVisible();
  await page.goto(regularStory);
  await expect(managerNavigation).toBeVisible();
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
