import { expect, test } from '@playwright/test';

test('keeps a focused virtual list row mounted while the viewport scrolls away', async ({
  page,
}) => {
  await page.goto('/iframe.html?id=components-lists-and-search--workbench&viewMode=story');
  const list = page.getByRole('list', { name: '长任务列表' });
  const first = list.getByRole('checkbox', { name: '选择任务 1', exact: true });
  await first.focus();
  const scrollport = page.locator('[data-slot="virtual-list"]').filter({ has: list });
  await scrollport.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await expect(list.getByRole('checkbox', { name: '选择任务 5000', exact: true })).toBeInViewport();
  await expect(first).toBeFocused();
  expect(await list.getByRole('listitem').count()).toBeLessThan(25);
});

const story = (id: string, theme = 'light') =>
  `/iframe.html?id=browser-virtualized-data--${id}&viewMode=story&globals=theme:${theme}`;

test('virtualizes 1000 table rows while keeping the header and focused row available', async ({
  page,
}) => {
  await page.goto(story('collection'));
  const table = page.getByRole('table', { name: '任务清单' });
  const viewport = table.locator('..');
  const first = table.getByRole('checkbox', { name: '选择 任务 1', exact: true });
  await first.focus();
  await expect(table).toHaveAttribute('aria-rowcount', '1001');
  expect(await table.locator('tbody tr[data-index]').count()).toBeLessThan(40);
  await viewport.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await expect(table.getByRole('row', { name: '选择 任务 1000 任务 1000' })).toBeInViewport();
  await expect(table.getByRole('columnheader', { name: '任务名称' })).toBeInViewport();
  await expect(first).toBeFocused();
  expect(await table.locator('tbody tr[data-index]').count()).toBeLessThan(40);
});

test('keeps the active tree item mounted during keyboard navigation and scrolling', async ({
  page,
}) => {
  await page.goto(story('tree', 'dark'));
  const tree = page.getByRole('tree', { name: '文件树' });
  const lastFile = tree.getByRole('treeitem', { name: 'file-1000.ts' });
  await tree.press('End');
  await expect(lastFile).toBeInViewport();
  await expect(tree).toHaveAttribute(
    'aria-activedescendant',
    (await lastFile.getAttribute('id')) ?? '',
  );
  expect(await tree.getByRole('treeitem').count()).toBeLessThan(40);
  await tree.press('Home');
  await expect(tree.getByRole('treeitem', { name: 'file-1.ts' })).toBeInViewport();
  await expect(tree).toBeFocused();
});

test('windows large logs, source with a deep highlight and diffs', async ({ page }) => {
  await page.goto(story('text'));
  const log = page.getByRole('region', { name: '构建输出内容' });
  await expect(log.getByText('output 1', { exact: true })).toBeVisible();
  expect(await log.locator('code > span').count()).toBeLessThan(60);
  await log.press('End');
  await expect(
    log.getByText('output 1000', { exact: true }).filter({ visible: true }),
  ).toBeInViewport();
  const highlighted = page
    .getByRole('region', { name: '源代码内容' })
    .locator('[aria-current=location]');
  await expect(highlighted).toHaveText('900output 900');
  const diff = page.getByRole('region', { name: '差异内容' });
  expect(await diff.locator('code').count()).toBeLessThan(60);
  await diff.press('End');
  await expect(diff.getByText('line 1000', { exact: true })).toBeInViewport();
});
