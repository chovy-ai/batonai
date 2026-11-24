import { expect, test } from '@playwright/test';

test('drags the vertical thumb from its transparent edge without resizing the content', async ({
  page,
}) => {
  await page.goto('/iframe.html?id=components-scrollbars--workbench&viewMode=story');

  const viewport = page.getByRole('region', { name: '溢出时显示 · 内容已溢出' });
  const area = viewport.locator('..');
  const thumb = area.locator('[data-slot="scroll-area-thumb"]');
  await expect(thumb).toBeVisible();
  const bounds = await thumb.boundingBox();
  if (!bounds) {
    throw new Error('Expected a visible scrollbar thumb');
  }
  expect(bounds.width).toBe(8);
  await expect(thumb).toHaveCSS('background-clip', 'content-box');
  const contentWidth = await viewport.evaluate((element) => element.clientWidth);

  await page.mouse.move(bounds.x + 0.5, bounds.y + bounds.height / 2);
  await page.mouse.down();
  expect(await viewport.evaluate((element) => element.scrollTop)).toBe(0);
  await page.mouse.move(bounds.x + 0.5, bounds.y + bounds.height / 2 + 16, { steps: 4 });
  await page.mouse.up();

  await expect.poll(() => viewport.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  expect(await viewport.evaluate((element) => element.clientWidth)).toBe(contentWidth);
});

test('uses the opaque system thumb color in dark forced colors', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active', colorScheme: 'dark' });
  await page.goto(
    '/iframe.html?id=components-scrollbars--workbench&viewMode=story&globals=theme:dark',
  );

  const viewport = page.getByRole('region', { name: '溢出时显示 · 内容已溢出' });
  const thumb = viewport.locator('..').locator('[data-slot="scroll-area-thumb"]');
  await expect(thumb).toBeVisible();
  const systemText = await viewport.evaluate((element) => getComputedStyle(element).color);
  await expect(thumb).toHaveCSS('background-color', systemText);
  await thumb.hover();
  await expect(thumb).toHaveCSS('background-color', systemText);
});

test('scrolls static dialog records by keyboard in a short window', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 460 });
  await page.goto(
    '/iframe.html?id=components-scrollbars--workbench&viewMode=story&globals=theme:dark',
  );

  const trigger = page.getByRole('button', { name: '查看检查记录' });
  await trigger.press('Enter');
  const dialog = page.getByRole('dialog', { name: '构建检查记录' });
  const records = dialog.getByRole('region', { name: '检查记录' });
  await expect(records).toBeFocused();

  await page.keyboard.press('End');
  await expect
    .poll(() =>
      records.evaluate(
        ({ scrollTop, scrollHeight, clientHeight }) =>
          scrollTop > 0 && scrollHeight - clientHeight - scrollTop <= 1,
      ),
    )
    .toBe(true);

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});
