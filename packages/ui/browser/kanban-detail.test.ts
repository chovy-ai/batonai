import { expect, type Page, test } from '@playwright/test';

const canvas = '/iframe.html?viewMode=story&globals=theme:light&id=';

async function showDetail(page: Page, story = 'task-detail') {
  await page.goto(`${canvas}components-kanban--${story}`);
  return page.getByRole('region', { name: '任务详情 BTN-121' });
}

test('opens a distinct task tab, saves properties to the board and restores its filter', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${canvas}browser-kanban--columns`);
  const search = page.getByRole('searchbox', { name: '搜索任务' });
  await search.fill('重连');
  const board = page.getByRole('region', { name: '任务看板', exact: true });
  const task = board.locator('[data-item-id="BTN-121"]');
  await board.evaluate((element) => {
    element.scrollLeft = 96;
  });
  await task.getByRole('button', { name: '整理本地服务重连方案' }).click();
  const detail = page.getByRole('region', { name: '任务详情 BTN-121' });
  const inspector = detail.getByRole('complementary', { name: '任务属性' });
  await expect(detail.getByRole('heading', { name: /整理本地服务重连方案/ })).toBeVisible();
  await expect(inspector).toHaveCSS('width', '320px');
  await inspector.getByRole('button', { name: /状态.*待办/ }).click();
  await page
    .getByRole('dialog', { name: '编辑状态' })
    .getByRole('button', { name: '进行中' })
    .click();
  await expect(inspector.getByRole('button', { name: /状态.*进行中/ })).toBeVisible();
  await inspector.getByRole('button', { name: /优先级.*高/ }).click();
  await page
    .getByRole('dialog', { name: '编辑优先级' })
    .getByRole('button', { name: '紧急', exact: true })
    .click();

  await detail.getByRole('button', { name: '返回看板' }).click();
  await expect(search).toHaveValue('重连');
  await expect.poll(() => board.evaluate((element) => element.scrollLeft)).toBe(96);
  await expect(
    board.getByRole('group', { name: '进行中', exact: true }).locator('[data-item-id="BTN-121"]'),
  ).toBeVisible();
  await expect(task.getByRole('button', { name: /紧急.*更改优先级/ })).toBeVisible();
  await task.getByRole('button', { name: '整理本地服务重连方案' }).click();
  await expect(page.getByRole('tab', { name: '整理本地服务重连方案' })).toHaveCount(1);
});

test('edits title and description, posts a comment and creates a linked subtask', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const detail = await showDetail(page);
  await detail.getByRole('button', { name: /编辑标题/ }).click();
  const title = detail.getByRole('textbox', { name: '任务标题', exact: true });
  await expect(title).toBeFocused();
  await title.fill('重连任务详情回归');
  await title.press('Enter');
  await expect(detail.getByRole('heading', { name: /重连任务详情回归/ })).toBeVisible();
  await expect(page.getByRole('tab', { name: '重连任务详情回归' })).toBeVisible();

  await detail.getByRole('button', { name: /编辑描述/ }).click();
  await detail.getByRole('textbox', { name: '任务描述' }).fill('详情与看板共用任务状态。');
  await detail.getByRole('button', { name: '保存描述' }).click();
  await expect(detail.getByRole('button', { name: /详情与看板共用任务状态/ })).toBeVisible();

  await expect(detail.getByRole('button', { name: '发送评论' })).toBeDisabled();
  const comment = detail.getByRole('textbox', { name: '留下评论' });
  await comment.fill('已核对任务属性侧栏');
  await comment.press('Control+Enter');
  await expect(detail.getByText('已核对任务属性侧栏', { exact: true })).toBeVisible();
  await expect(comment).toHaveValue('');

  await detail.getByRole('button', { name: '添加子任务' }).click();
  const create = page.getByRole('dialog', { name: '新建子任务' });
  await expect(create.getByRole('button', { name: /父任务.*BTN-121/ })).toBeVisible();
  await create.getByRole('textbox', { name: '任务标题' }).fill('核对边界场景');
  await create.getByRole('button', { name: '创建任务' }).click();
  await detail.getByRole('button', { name: /BTN-127 核对边界场景/ }).click();
  const child = page.getByRole('region', { name: '任务详情 BTN-127' });
  await expect(
    child.getByRole('button', { name: /父任务 BTN-121 重连任务详情回归/ }),
  ).toBeVisible();
});

test('uses an overlay and then a sheet for the inspector as the canvas narrows', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1040, height: 820 });
  const detail = await showDetail(page);
  const toggle = detail.getByRole('button', { name: '切换属性面板' });
  await expect(detail.locator('[data-slot="detail-layout"]')).toHaveAttribute(
    'data-mode',
    'medium',
  );
  await toggle.click();
  await expect(detail.locator('[data-slot="detail-inspector-overlay"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(toggle).toBeFocused();

  await page.setViewportSize({ width: 620, height: 820 });
  await expect(detail.locator('[data-slot="detail-layout"]')).toHaveAttribute(
    'data-mode',
    'compact',
  );
  await toggle.click();
  const sheet = page.getByRole('dialog', { name: '任务属性' });
  await expect(sheet).toBeVisible();
  await sheet.getByRole('button', { name: /优先级/ }).click();
  const picker = page.getByRole('dialog', { name: '编辑优先级' });
  await picker.getByRole('button', { name: '中', exact: true }).click();
  await expect(sheet.getByRole('button', { name: /优先级.*中/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
});

test('keeps loading, retry and missing distinct and navigable', async ({ page }) => {
  const loading = await showDetail(page, 'task-detail-loading');
  await expect(loading.getByRole('status', { name: '正在加载任务详情' })).toBeVisible();
  const error = await showDetail(page, 'task-detail-error');
  await expect(error.getByRole('alert')).toContainText('任务详情加载失败');
  await error.getByRole('button', { name: '重试' }).click();
  await expect(error.getByRole('status', { name: '正在加载任务详情' })).toBeVisible();
  await expect(error.getByRole('heading', { name: /整理本地服务重连方案/ })).toBeVisible();
  await page.goto(`${canvas}components-kanban--task-detail-missing`);
  await expect(page.getByText('未找到该任务')).toBeVisible();
  await page.getByRole('button', { name: '返回看板' }).last().click();
  await expect(page.getByRole('region', { name: '任务看板', exact: true })).toBeVisible();
});

test('renders read-only values without editor triggers', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const detail = await showDetail(page, 'task-detail-read-only');
  await expect(detail.getByRole('heading', { name: '整理本地服务重连方案' })).toBeVisible();
  await expect(
    detail.getByRole('complementary', { name: '任务属性' }).getByText('高', { exact: true }),
  ).toBeVisible();
  await expect(
    detail.getByRole('button', { name: /编辑标题|编辑描述|添加子任务|发送评论/ }),
  ).toHaveCount(0);
});

test('clears an assignee and keeps attachment and reaction feedback local to the task', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const detail = await showDetail(page);
  const panel = detail.getByRole('complementary', { name: '任务属性' });
  await panel.getByRole('button', { name: /负责人.*林晓/ }).click();
  await page.getByRole('option', { name: /未分配/ }).click();
  await expect(panel.getByRole('button', { name: /负责人.*未分配/ })).toBeVisible();

  await detail.locator('input[type=file]').setInputFiles({
    name: '回归记录.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('sample'),
  });
  await expect(detail.getByText('回归记录.txt', { exact: true })).toBeVisible();
  await detail.getByRole('button', { name: '移除附件 回归记录.txt' }).click();
  await expect(detail.getByText('回归记录.txt', { exact: true })).toHaveCount(0);
  await detail.getByRole('button', { name: '表态', exact: true }).click();
  await expect(detail.getByRole('button', { name: '表态', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('keeps the source-sized inspector within the BatonAI reading column', async ({ page }) => {
  await page.setViewportSize({ width: 1376, height: 920 });
  await page.goto(`${canvas}browser-kanban-detail-reference--detail`);
  const detail = page.getByRole('region', { name: '任务详情 DEV-3' });
  const body = detail.locator('[data-slot="detail-body"]');
  const title = detail.getByRole('heading', { name: /整理本地服务重连方案/ });
  const panel = detail.getByRole('complementary', { name: '任务属性' });

  await expect(body).toHaveCSS('width', '1055px');
  await expect(title).toHaveCSS('width', '760px');
  expect((await title.boundingBox())?.y).toBe(76);
  await expect(panel).toHaveCSS('width', '320px');
  await expect(panel).toHaveCSS('height', '920px');
  await detail.getByRole('button', { name: '切换属性面板' }).click();
  await expect(panel).toHaveCount(0);
  await expect(body).toHaveCSS('width', '1376px');
});
