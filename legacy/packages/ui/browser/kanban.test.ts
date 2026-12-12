import { expect, type Page, test } from '@playwright/test';

async function showBoard(page: Page, story: string, theme = 'light') {
  await page.goto(`/iframe.html?id=browser-kanban--${story}&viewMode=story&globals=theme:${theme}`);
  const board = page.getByRole('region', { name: '任务看板' });
  await expect(board).toBeVisible();
  return board;
}

test('keeps card open, preview, and property actions independent', async ({ page }) => {
  const board = await showBoard(page, 'columns');
  const card = board.getByRole('article', { name: '整理本地服务重连方案' });
  const title = card.getByRole('button', { name: '整理本地服务重连方案' });

  await title.click({ modifiers: ['Shift'] });
  await expect(page.getByRole('complementary', { name: '预览 BTN-121' })).toBeVisible();
  await title.focus();
  await page.keyboard.press('Space');
  await expect(page.getByRole('complementary', { name: '预览 BTN-121' })).toHaveCount(0);

  await card.getByRole('button', { name: /更改优先级 BTN-121/ }).click();
  const priority = page.getByRole('dialog', { name: '优先级' });
  await expect(priority.getByRole('button', { name: '高', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(priority.getByRole('button')).toHaveCount(5);
  await priority.getByRole('button', { name: '中', exact: true }).click();
  await expect(card.getByRole('button', { name: /更改优先级 BTN-121/ })).toHaveAccessibleName(
    '中，更改优先级 BTN-121',
  );

  await card.click({ button: 'right', position: { x: 3, y: 3 } });
  await expect(page.getByRole('menuitem', { name: '预览任务' })).toBeVisible();
  await page.getByRole('menuitem', { name: '在新标签页打开' }).click();
  await expect(page.getByRole('region', { name: '任务详情 BTN-121' })).toBeVisible();

  await page.getByRole('tab', { name: '看板', exact: true }).click();
  await expect(board).toBeVisible();

  await card.getByRole('button', { name: /更改截止日期 BTN-121/ }).click();
  await page
    .getByRole('dialog', { name: '截止日期' })
    .getByRole('button', { name: '无截止日期' })
    .click();
  await expect(card.getByRole('button', { name: /更改截止日期 BTN-121/ })).toHaveCount(0);

  await card.getByRole('button', { name: /更改负责人 BTN-121/ }).click();
  await page.getByPlaceholder('搜索成员或智能体').fill('陈默');
  await page.getByRole('option', { name: '陈默' }).click();
  await expect(card.getByRole('button', { name: /更改负责人 BTN-121/ })).toHaveAccessibleName(
    /陈默，更改负责人 BTN-121/,
  );
});

test('keeps board search available on a narrow canvas', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 720 });
  const board = await showBoard(page, 'columns', 'dark');
  const searchTrigger = page.getByRole('button', { name: '搜索任务', exact: true });

  await searchTrigger.press('Enter');
  const search = page.getByRole('dialog', { name: '搜索任务' }).getByRole('searchbox');
  await expect(search).toBeFocused();
  await search.fill('无匹配任务');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: '搜索任务（已筛选）' })).toBeFocused();
  await expect(page.getByText('没有匹配的任务', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: '清除筛选' }).click();
  await expect(searchTrigger).toBeVisible();
  await expect(board.getByRole('article', { name: '整理本地服务重连方案' })).toBeVisible();
});

test('creates a task in its destination column and returns keyboard focus', async ({ page }) => {
  const board = await showBoard(page, 'columns');
  const column = board.getByRole('group', { name: '待办' });
  const create = column.getByRole('button', { name: '新建任务（待办）' });
  await create.click();
  const title = page.getByRole('dialog').getByRole('textbox', { name: '任务标题' });
  await expect(title).toBeFocused();
  await title.fill('检查看板拖放反馈');
  await title.press('Enter');
  await expect(column.getByRole('article', { name: '检查看板拖放反馈' })).toBeVisible();
  await expect(create).toBeFocused();
});

test('composes inline task creation with a collapsible column', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/iframe.html?viewMode=story&id=components-kanban--workbench&globals=theme:dark');
  const board = page.getByRole('region', { name: '列尾快速新建' });
  const card = board.getByRole('article', { name: '审阅任务列表可用性' });
  await expect(card.getByText('BTN-131')).toBeVisible();
  await expect(card.getByText('用户体验')).toBeVisible();

  const create = board.getByRole('button', { name: '新建任务', exact: true });
  await create.click();
  const title = board.getByRole('textbox', { name: '任务标题' });
  await expect(title).toBeFocused();
  await title.press('Enter');
  await expect(board.getByRole('alert')).toHaveText('请输入标题后再创建。');
  await title.fill('审阅移动端快捷操作');
  await title.press('Enter');
  const created = board.getByRole('article', { name: '审阅移动端快捷操作' });
  await expect(created.getByText('BTN-132')).toBeVisible();
  await expect(create).toBeFocused();

  await create.press('Enter');
  await title.press('Escape');
  await expect(create).toBeFocused();
  await board.getByRole('button', { name: '折叠列：待办' }).click();
  await expect(create).toHaveCount(0);
  await board.getByRole('button', { name: '展开列：待办' }).click();
  await expect(created).toBeVisible();
  await expect(create).toBeVisible();
});

test('moves a card to another column and swimlane with native drag and drop', async ({ page }) => {
  await page.setViewportSize({ width: 1500, height: 840 });
  const board = await showBoard(page, 'swimlanes');
  const card = board.locator('[data-item-id="BTN-121"]');
  const target = board.locator(
    '[data-slot="kanban-swimlane-cell"][data-column-id="review"][data-swimlane-id="normal"]',
  );

  await card.dragTo(target, { sourcePosition: { x: 4, y: 4 }, targetPosition: { x: 12, y: 10 } });
  await expect(target.locator('[data-item-id="BTN-121"]')).toHaveCount(1);
  await expect(page.getByText('已移动 BTN-121')).toBeAttached();
});

test('reorders swimlanes without changing the cards in each lane', async ({ page }, info) => {
  await page.setViewportSize({ width: 1240, height: 760 });
  const board = await showBoard(page, 'swimlanes', 'dark');
  const first = board.locator('[data-slot="kanban-swimlane"][data-swimlane-id="high"]');
  const second = board.locator('[data-slot="kanban-swimlane"][data-swimlane-id="normal"]');

  await second.locator('[data-slot="kanban-swimlane-drag-handle"]').dragTo(first, {
    targetPosition: { x: 100, y: 12 },
  });
  await expect(board.locator('[data-slot="kanban-swimlane"]').first()).toHaveAttribute(
    'data-swimlane-id',
    'normal',
  );
  await expect(first.locator('[data-item-id="BTN-121"]')).toBeVisible();
  await page.screenshot({ path: info.outputPath('kanban-swimlanes-dark-1240.png') });
});

test('preserves column alignment and scroll access on a narrow dark canvas', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 720 });
  const board = await showBoard(page, 'swimlanes', 'dark');
  const header = board.locator('[data-slot="kanban-column"][data-column-id="doing"]');
  const cell = board.locator(
    '[data-slot="kanban-swimlane-cell"][data-column-id="doing"][data-swimlane-id="high"]',
  );
  expect(await board.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
  await board.evaluate((element) => {
    element.scrollLeft = 210;
  });
  expect((await header.boundingBox())?.x).toBe((await cell.boundingBox())?.x);
  await board.evaluate((element) => {
    element.scrollLeft = 0;
  });
  await page.screenshot({ path: info.outputPath('kanban-dark-390.png') });
});

test('keeps tasks readable in read-only mode', async ({ page }, info) => {
  await page.setViewportSize({ width: 1240, height: 760 });
  const board = await showBoard(page, 'read-only');
  const card = board.locator('[data-item-id="BTN-121"]');
  await expect(card).toBeVisible();
  await expect(card).not.toHaveAttribute('draggable', 'true');
  await expect(card.getByRole('button', { name: /更改优先级 BTN-121/ })).toHaveCount(0);
  await expect(board.getByRole('button', { name: '新建任务（待办）' })).toHaveCount(0);
  await card.getByRole('button', { name: '整理本地服务重连方案' }).click();
  await expect(page.getByRole('region', { name: '任务详情 BTN-121' })).toBeVisible();
  await page.screenshot({ path: info.outputPath('kanban-light-1240.png') });
});

test('navigates the peek without moving cards and restores focus', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const board = await showBoard(page, 'columns');
  const title = board.getByRole('button', { name: '整理本地服务重连方案' });
  const original = await title.boundingBox();
  await title.focus();
  await title.press('Space');
  const panel = page.getByRole('complementary', { name: '预览 BTN-121' });
  await expect(panel).toBeVisible();
  await expect(panel).toHaveCSS('width', '520px');
  expect(await title.boundingBox()).toEqual(original);
  await page.keyboard.press('j');
  await expect(page.getByRole('complementary', { name: '预览 BTN-126' })).toBeVisible();
  await page.keyboard.press('k');
  await expect(panel).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('complementary', { name: '预览 BTN-122' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(title).toBeFocused();
});

test('keeps display settings independent and restores hidden columns', async ({ page }) => {
  const board = await showBoard(page, 'columns');
  const column = board.getByRole('group', { name: '待办', exact: true });
  const card = board.getByRole('article', { name: '整理本地服务重连方案' });
  await column.getByRole('button', { name: '列操作（待办）' }).click();
  await page.getByRole('menuitem', { name: '隐藏列' }).click();
  await expect(column).toHaveCount(0);

  const display = page.getByRole('dialog', { name: '显示设置' });
  await page.getByRole('button', { name: '显示设置' }).click();
  await display.getByRole('button', { name: '显示列：待办' }).click();
  await expect(column).toBeVisible();
  await display.getByRole('button', { name: '描述', exact: true }).click();
  await expect(card.getByText('补充断线后的重试提示和恢复流程。')).toBeVisible();
  await expect(card.getByText('本地服务', { exact: true })).toHaveCount(0);
  await display.getByRole('button', { name: '标签' }).click();
  await expect(card.getByText('本地服务', { exact: true })).toBeVisible();

  await display.getByRole('button', { name: '泳道', exact: true }).click();
  await display.getByRole('button', { name: '泳道分组' }).click();
  await page.getByRole('menuitemcheckbox', { name: '负责人' }).click();
  await expect(board.locator('[data-swimlane-id="林晓"]').first()).toBeVisible();
  await expect(card.getByRole('button', { name: /更改负责人/ })).toHaveCount(0);
});

test('edits a task through nested context actions', async ({ page }) => {
  const board = await showBoard(page, 'columns');
  const card = board.getByRole('article', { name: '整理本地服务重连方案' });
  await card.click({ button: 'right' });
  await page.getByRole('menuitem', { name: /^状态/ }).press('ArrowRight');
  await page.getByRole('menuitem', { name: '进行中', exact: true }).click();
  await expect(
    board.getByRole('group', { name: '进行中', exact: true }).locator('[data-item-id="BTN-121"]'),
  ).toBeVisible();
  await card.click({ button: 'right' });
  await page.getByRole('menuitem', { name: '重命名任务' }).click();
  const modal = page.getByRole('dialog', { name: '重命名任务' });
  await modal.getByRole('textbox', { name: '任务标题' }).fill('核对卡片标题');
  await modal.getByRole('button', { name: '保存' }).click();
  await expect(board.getByRole('article', { name: '核对卡片标题' })).toBeVisible();
});

test('continues creating with the current draft settings and records a preview comment', async ({
  page,
}) => {
  const board = await showBoard(page, 'columns');
  await board.getByRole('button', { name: '新建任务（待办）' }).click();
  const modal = page.getByRole('dialog', { name: '新建任务' });
  const input = modal.getByRole('textbox', { name: '任务标题' });
  await expect(modal.getByRole('button', { name: '创建任务' })).toBeDisabled();
  await modal.getByRole('switch', { name: '继续创建' }).click();
  await modal.getByRole('button', { name: '设置优先级' }).click();
  await page
    .getByRole('dialog', { name: '优先级' })
    .getByRole('button', { name: '紧急', exact: true })
    .click();
  await input.fill('回归验证任务一');
  await modal.getByRole('textbox', { name: '任务描述' }).fill('补齐异常状态');
  await modal.getByRole('button', { name: '创建任务' }).click();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('');
  await expect(modal.getByRole('button', { name: '设置优先级' })).toHaveText('紧急');
  await input.press('Escape');

  await board.getByRole('button', { name: '回归验证任务一' }).click({ modifiers: ['Shift'] });
  const panel = page.getByRole('complementary', { name: '预览 BTN-127' });
  await expect(panel.getByText('补齐异常状态')).toBeVisible();
  await panel.getByRole('textbox', { name: '留下评论' }).fill('评论已写入当前预览');
  await panel.getByRole('button', { name: '发送评论' }).click();
  await expect(panel.getByText('评论已写入当前预览')).toBeVisible();
});

test('shows a blocked drop, then permits movement to an available lane', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 860 });
  await page.goto(
    '/iframe.html?id=components-kanban--workbench&viewMode=story&globals=theme:light',
  );
  const matrix = page.getByRole('region', { name: '状态对照' });
  await expect(matrix.getByText('任务加载失败')).toBeVisible();
  await matrix.getByRole('button', { name: '重试' }).click();
  await expect(matrix.getByRole('status', { name: '正在加载任务' })).toHaveCount(2);

  const board = matrix.getByRole('region', { name: '拖放反馈状态' });
  await board.scrollIntoViewIfNeeded();
  const card = board.getByRole('article', { name: '拖动这张卡片' });
  const blocked = board.locator('[data-column-id="blocked"] [data-slot="kanban-column-content"]');
  const from = await card.boundingBox();
  const target = await blocked.boundingBox();
  expect(from).not.toBeNull();
  expect(target).not.toBeNull();
  if (!from || !target) {
    throw new Error('Expected drag source and destination geometry');
  }
  await page.mouse.move(from.x + 8, from.y + 8);
  await page.mouse.down();
  await page.mouse.move(target.x + 20, target.y + 20, { steps: 6 });
  await page.mouse.move(target.x + 22, target.y + 22);
  await expect(blocked.getByText('此列不接受任务')).toBeVisible();
  await page.mouse.up();
  await expect(board.locator('[data-column-id="editable"]').getByRole('article')).toHaveCount(1);
  await card.dragTo(board.locator('[data-column-id="empty"] [data-slot="kanban-column-content"]'));
  await expect(board.locator('[data-column-id="empty"]').getByRole('article')).toHaveCount(1);
});

for (const [layout, x, y] of [
  ['board', 316, 135],
  ['swimlanes', 324, 203],
] as const) {
  test(`keeps the reference card geometry in the ${layout} layout`, async ({ page }) => {
    await page.setViewportSize({ width: 1136, height: 732 });
    await page.goto(
      `/iframe.html?id=browser-kanban-reference--${layout}&viewMode=story&globals=theme:light`,
    );
    const board = page.getByRole('region', { name: '任务看板对照' });
    const card = board.getByRole('article', { name: '整理本地服务重连方案' });
    await expect(card).toHaveCSS('border-radius', '8px');
    // Ring shadows do not consume layout space; padding preserves the former border box.
    await expect(card).toHaveCSS('padding', '13px 11px');
    const boardBox = await board.boundingBox();
    const cardBox = await card.boundingBox();
    expect(boardBox).not.toBeNull();
    expect(cardBox).not.toBeNull();
    expect(cardBox).toEqual({
      x: (boardBox?.x ?? 0) + x,
      y: (boardBox?.y ?? 0) + y,
      width: 256,
      height: 95,
    });
  });
}
