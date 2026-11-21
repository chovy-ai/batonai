import { expect, test } from '@playwright/test';

test('opens and navigates catalog stories in the desktop manager', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/?path=/story/components-button--workbench');

  const preview = page.frameLocator('#storybook-preview-iframe');
  await expect(preview.getByRole('heading', { name: '按钮', exact: true })).toBeVisible();
  await expect(page.getByTestId('sb-preview-toolbar')).toHaveCount(0);

  const conversation = preview.getByRole('link', { name: 'Agent 对话模块', exact: true });
  await conversation.click();
  await expect(page).toHaveURL(/path=\/story\/components-message-composer--workbench/);
  await expect(preview.getByRole('heading', { name: 'Agent 对话模块', exact: true })).toBeVisible();
  await expect(conversation).toHaveAttribute('aria-current', 'page');
});
