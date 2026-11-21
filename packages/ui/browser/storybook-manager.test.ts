import { expect, test } from '@playwright/test';

test('opens and navigates catalog stories in the desktop manager', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/?path=/story/components-button--workbench');

  const preview = page.frameLocator('#storybook-preview-iframe');
  await expect(preview.getByRole('heading', { name: '按钮', exact: true })).toBeVisible();
  await expect(page.getByTestId('sb-preview-toolbar')).toHaveCount(0);

  const conversation = preview.getByRole('link', { name: '智能体对话', exact: true });
  await conversation.click();
  await expect(page).toHaveURL(/path=\/story\/components-message-composer--workbench/);
  await expect(preview.getByRole('heading', { name: '智能体对话', exact: true })).toBeVisible();
  await expect(conversation).toHaveAttribute('aria-current', 'page');
});

test('remembers collapsed groups and marks the parent of a detail story', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/?path=/story/components-button--workbench');

  const preview = page.frameLocator('#storybook-preview-iframe');
  const theme = preview.getByRole('link', { name: '主题变量', exact: true });
  await expect(theme).toBeVisible();
  await preview.getByText('基础规范', { exact: true }).click();
  await expect(theme).toBeHidden();

  await page.goto('/?path=/story/components-kanban--task-detail');
  const kanban = preview.getByRole('link', { name: '任务看板', exact: true });
  await expect(kanban).toHaveAttribute('aria-current', 'page');
  await expect(theme).toBeHidden();
  await preview.getByText('基础规范', { exact: true }).click();
  await expect(theme).toBeVisible();
});
