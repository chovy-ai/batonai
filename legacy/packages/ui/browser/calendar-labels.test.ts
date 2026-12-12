import { expect, test } from '@playwright/test';

test('uses visible day numbers in English calendar accessible names', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('batonai.ui.locale.v1', 'en-US'));
  await page.goto('/iframe.html?id=components-date-and-time--workbench&viewMode=story');
  const calendar = page.getByRole('region', { name: '仅浏览', exact: true });
  await expect(calendar.getByRole('gridcell', { name: 'Sunday, November 1, 2026' })).toHaveText(
    '1',
  );
  await expect(calendar.getByRole('gridcell', { name: 'Monday, November 2, 2026' })).toHaveText(
    '2',
  );
  await expect(calendar.getByRole('gridcell', { name: 'Tuesday, November 3, 2026' })).toHaveText(
    '3',
  );
});
