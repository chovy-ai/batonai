import { expect, test } from '@playwright/test';

for (const theme of ['light', 'dark']) {
  test(`keeps an approval without a tool item actionable after failure in ${theme}`, async ({
    page,
  }) => {
    await page.goto(
      `/iframe.html?id=agent-chat--standalone-approval&viewMode=story&globals=theme:${theme}`,
    );
    const approvals = page.getByRole('region', { name: '待确认的操作' });
    await expect(approvals).toHaveCount(1);
    await expect(approvals.getByText('echo ui-e2e')).toBeVisible();
    const approve = approvals.getByRole('button', { name: '允许一次', exact: true });
    await approve.click();
    await expect(approvals.getByText('操作失败', { exact: true })).toBeVisible();
    await expect(approve).toBeEnabled();
    await approve.click();
    await expect(approvals).toHaveCount(0);
  });
}

test('does not offer approval commands for an archived agent chat', async ({ page }) => {
  await page.goto('/iframe.html?id=agent-chat--archived-approval&viewMode=story');
  await expect(page.getByText('审查登录模块', { exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: '待确认的操作' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '允许一次', exact: true })).toHaveCount(0);
});
