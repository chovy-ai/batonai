import { expect, test } from '@playwright/test';

const workbench = '/iframe.html?id=components-message-composer--workbench&viewMode=story';
const longWorkbench = `${workbench}&args=fixture:long-history`;

test('renders conversation history and expands tool output', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto(workbench);
  const conversation = page.locator('[data-slot="agent-conversation"]');
  await expect(conversation).toHaveCount(1);
  const timeline = conversation.getByRole('region', { name: 'Agent 对话流' });
  await expect(timeline.locator('[data-slot="conversation-viewport-list"]')).not.toHaveAttribute(
    'data-virtualized',
    'true',
  );
  const composer = conversation.getByRole('group', { name: '撰写消息' });
  const current = timeline.locator('[data-item-id="example-1"]');
  await expect(current.getByRole('article', { name: '用户消息' })).toContainText('回归测试');
  await expect(current.getByRole('article', { name: '智能体回复' })).toContainText('验证结果');
  await expect(composer.getByRole('textbox', { name: '消息' })).toHaveCount(1);

  const work = timeline.getByRole('button', { name: '总用时 10 分 13 秒' });
  const thinking = current.getByRole('button', { name: '思考', exact: true });
  const tool = current.getByRole('button', { name: /^pnpm test search-results/ });
  await expect(work).toHaveAttribute('aria-expanded', 'false');
  await expect(work).toHaveCSS('font-size', '12px');
  await expect(tool).toBeHidden();
  await work.click();
  await expect(thinking).toHaveCSS('font-size', '12px');
  await thinking.click();
  const thought = current.getByText('先检查搜索空状态，再验证清除筛选。');
  await expect(thought).toHaveCSS('font-size', '13px');
  await expect(thought).toHaveCSS('line-height', '21.125px');
  const calls = timeline.getByRole('button', { name: '2 次工具调用' });
  await expect(calls).toHaveAttribute('aria-expanded', 'false');
  await expect(calls).toHaveCSS('font-size', '13px');
  await calls.click();
  const log = current.getByRole('list', { name: '2 次工具调用' });
  await expect(log.getByRole('listitem')).toHaveCount(2);
  const read = log.getByRole('button', { name: '读取搜索结果组件' });
  await read.press('Enter');
  await expect(log.getByRole('region', { name: '结果' })).toContainText(
    'src/search/search-results.tsx',
  );
  await read.press('Enter');
  await expect(tool).toHaveAttribute('aria-expanded', 'false');
  await expect(tool).toHaveCSS('font-size', '13px');
  await expect(tool).toHaveAccessibleDescription('运行搜索结果测试');
  const commandPreview = tool.getByText(/^pnpm test search-results/);
  const text = await commandPreview.textContent();
  await expect(commandPreview).toHaveCSS('text-overflow', 'ellipsis');
  expect(await commandPreview.evaluate((node) => node.scrollWidth > node.clientWidth)).toBe(true);
  await tool.press('Enter');
  const output = log.getByRole('figure', { name: '输出' });
  await expect(output.locator('header')).toContainText(text ?? '');
  await expect(output.getByRole('button', { name: '复制命令' })).toBeVisible();
  await expect(output.getByRole('button', { name: '复制输出' })).toBeVisible();
  await expect(output.locator('pre')).toContainText('4 tests passed');
  await expect(output.locator('pre')).toHaveCSS('font-size', '13px');

  await expect(current.getByRole('region', { name: /已改动.*个文件/ })).toHaveCount(0);
});

test('windows long transcripts, rail and previews and preserves expanded details', async ({
  page,
}) => {
  await page.setViewportSize({ width: 960, height: 720 });
  await page.goto(longWorkbench);
  const timeline = page.getByRole('region', { name: 'Agent 对话流' });
  const turns = timeline.locator('[data-slot="conversation-viewport-list"]');
  const rail = page.locator('[data-slot="conversation-turn-rail"]');
  const preview = page.locator('[data-slot="conversation-turn-preview"]');
  const middle = turns.locator('[data-item-id="history-111"]');
  const latestTurn = turns.locator('[data-item-id="example-1"]');
  await expect(turns).toHaveAttribute('data-virtualized', 'true');
  await expect(rail).toHaveAttribute('data-virtualized', 'true');
  await expect(latestTurn).toBeInViewport();
  await expect(middle).toHaveCount(0);
  expect(await turns.locator('[data-item-id]').count()).toBeLessThan(30);
  expect(await rail.getByRole('button').count()).toBeLessThan(40);
  await expect
    .poll(() =>
      timeline.evaluate(
        (element) => element.scrollHeight - element.scrollTop - element.clientHeight,
      ),
    )
    .toBeLessThanOrEqual(1);

  const middleSummary = preview.getByRole('button', { name: '第 111 个历史回合', exact: true });
  await rail.evaluate((element) => {
    const marker = element.querySelector('li');
    if (!marker) {
      throw new Error('Turn rail did not render a marker');
    }
    element.scrollTop = 110 * marker.getBoundingClientRect().height;
  });
  const middleMarker = rail.getByRole('button', { name: '第 111 个历史回合', exact: true });
  await middleMarker.hover();
  await expect(preview.getByRole('button')).toHaveCount(1);
  const before = await timeline.evaluate((element) => element.scrollTop);
  await expect(middleSummary).toBeInViewport();
  expect(await timeline.evaluate((element) => element.scrollTop)).toBe(before);
  await middleSummary.press('Enter');
  await expect(middle).toBeFocused();
  await expect(middle.getByRole('article', { name: '用户消息' })).toBeInViewport();

  await middle.getByRole('button', { name: '总用时 42 秒' }).click();
  await middle.getByRole('button', { name: '1 次工具调用' }).click();
  await middle.getByRole('button', { name: '检查历史输出' }).click();
  const output = middle.getByRole('region', { name: '结果' });
  await expect(output).toContainText('第 111 轮检查通过。');

  await page.getByRole('button', { name: '回到最新' }).click();
  await expect(latestTurn).toBeInViewport();
  await expect(middle).toHaveCount(0);
  await rail.evaluate((element) => {
    const marker = element.querySelector('li');
    if (!marker) {
      throw new Error('Turn rail did not render a marker');
    }
    element.scrollTop = 110 * marker.getBoundingClientRect().height;
  });
  await middleMarker.hover();
  await middleSummary.click();
  await expect(output).toBeVisible();

  const readingTop = await timeline.evaluate((element) => element.scrollTop);
  const composer = page.getByRole('group', { name: '撰写消息' });
  await composer.getByRole('textbox', { name: '消息' }).fill('验证长对话的滚动位置');
  await composer.getByRole('button', { name: '发送', exact: true }).click();
  await expect(composer.getByRole('button', { name: '停止', exact: true })).toBeVisible();
  await expect(output).toBeVisible();
  expect(await timeline.evaluate((element) => element.scrollTop)).toBe(readingTop);
  await page.getByRole('button', { name: '回到最新' }).click();
  const final = turns.locator('[data-item-id="preview-1"]');
  await expect(final.getByRole('article', { name: '智能体回复' })).toContainText(
    '可以用以下命令复查',
  );
  await expect
    .poll(() =>
      timeline.evaluate(
        (element) => element.scrollHeight - element.scrollTop - element.clientHeight,
      ),
    )
    .toBeLessThanOrEqual(1);
});

test('does not move the current turn when measuring expanded work at the bottom', async ({
  page,
}) => {
  await page.setViewportSize({ width: 960, height: 720 });
  await page.goto(longWorkbench);
  const timeline = page.getByRole('region', { name: 'Agent 对话流' });
  const work = timeline.getByRole('button', { name: '总用时 10 分 13 秒' });
  await expect(work).toBeInViewport();
  const original = await work.evaluate((button) => button.getBoundingClientRect().top);
  const height = await timeline.evaluate((element) => element.scrollHeight);
  await work.click();
  await expect(timeline.getByRole('button', { name: '2 次工具调用' })).toBeVisible();
  await expect
    .poll(() => timeline.evaluate((element) => element.scrollHeight))
    .toBeGreaterThan(height);
  expect(await work.evaluate((button) => button.getBoundingClientRect().top)).toBeCloseTo(
    original,
    0,
  );
});

test('renders the local conversation layout and locates a turn by keyboard', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-21T06:22:13+08:00'));
  await page.setViewportSize({ width: 960, height: 700 });
  await page.goto(workbench);
  const timeline = page.getByRole('region', { name: 'Agent 对话流' });
  const previous = timeline.locator('[data-item-id="example-context"]');
  const current = timeline.locator('[data-item-id="example-1"]');
  const reply = current.getByRole('article', { name: '智能体回复' });
  const prose = reply.locator('[data-slot="conversation-markdown"]');
  const composer = page.getByRole('group', { name: '撰写消息' });
  await expect(prose).toHaveCSS('font-size', '14.5px');
  await expect(prose).toHaveCSS('line-height', '23.5px');
  const column = await prose.boundingBox();
  const input = await composer.boundingBox();
  expect(column?.x).toBe(input?.x);
  expect(column?.width).toBe(input?.width);
  await expect(reply.locator('[data-slot="conversation-list"]')).toContainText('清除筛选');
  await expect(reply.locator('code')).toHaveText('search-results.tsx');
  await expect(reply.locator('code')).toHaveCSS('font-size', '12px');
  await expect(reply.getByRole('link', { name: 'Storybook' })).toBeVisible();
  await expect(reply.locator('time')).toHaveText('2 分钟前');
  await expect(reply.locator('time')).toHaveCSS('font-size', '12px');
  // Conversation v5 separates turns with whitespace, without a decorative rule.
  await expect(previous).toHaveCSS('border-block-end-width', '0px');
  expect(await previous.evaluate((element) => getComputedStyle(element, '::after').boxShadow)).toBe(
    'none',
  );

  const rail = page.getByRole('list', { name: '回合标记' });
  const first = rail.getByRole('button', { name: '搜索功能的验证情况怎么样？' });
  await first.focus();
  const preview = page.getByRole('list', { name: '回合预览' });
  await expect(preview).toBeVisible();
  await first.press('Escape');
  await expect(preview).toBeHidden();
  await expect(first).toBeFocused();
  await first.press('Enter');
  await expect(previous).toBeFocused();

  const previousReply = previous.getByRole('article', { name: '智能体回复' });
  await previousReply.hover();
  await expect(previousReply.getByRole('button', { name: '复制回复' })).toBeVisible();
  await previousReply.getByRole('button', { name: '从此处创建分支' }).click();
  await expect(current).toHaveCount(0);
  await page.getByRole('button', { name: '返回原对话' }).click();
  await expect(current).toHaveCount(1);
});

test('previews each turn on the rail and jumps only on selection', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 700 });
  await page.goto(workbench);
  const timeline = page.getByRole('region', { name: 'Agent 对话流' });
  const rail = page.getByRole('list', { name: '回合标记' });
  const first = rail.getByRole('button', { name: '搜索功能的验证情况怎么样？' });
  const delegatedPrompt = '把排序改好，测试让 Codex 去补。';
  const delegated = rail.getByRole('button', { name: delegatedPrompt });
  const latest = rail.getByRole('button', {
    name: '帮我检查搜索结果为空时的提示，并补一条回归测试。',
  });
  const preview = page.getByRole('list', { name: '回合预览' });
  const scrollTop = () => timeline.evaluate((element) => element.scrollTop);
  await expect(rail.getByRole('button')).toHaveCount(3);
  await expect(delegated).toBeVisible();
  await expect(latest).toHaveAttribute('aria-current', 'true');
  await expect(preview).toBeHidden();
  const initial = await scrollTop();

  await first.hover();
  const firstSummary = preview.getByRole('button', { name: '搜索功能的验证情况怎么样？' });
  await expect(firstSummary).toHaveAttribute('data-previewed', 'true');
  expect(await scrollTop()).toBe(initial);
  await preview.hover();
  await expect(preview).toBeVisible();
  await firstSummary.click();
  await expect(first).toHaveAttribute('aria-current', 'true');
  await expect.poll(scrollTop).toBeLessThan(initial);
  await expect(preview).toBeVisible();

  const beforeDelegation = await scrollTop();
  await delegated.hover();
  const delegatedSummary = preview.getByRole('button', { name: delegatedPrompt });
  await expect(delegatedSummary).toHaveAttribute('data-previewed', 'true');
  expect(await scrollTop()).toBe(beforeDelegation);
  await delegatedSummary.click();
  await expect(delegated).toHaveAttribute('aria-current', 'true');

  await latest.click();
  await expect(latest).toHaveAttribute('aria-current', 'true');
  await expect(
    timeline.locator(
      '[data-item-id="example-1"] [data-slot="conversation-message"][data-variant="bubble"]',
    ),
  ).toBeInViewport();
  await page.getByRole('textbox', { name: '消息' }).hover();
  await expect(preview).toBeHidden();
});

test('keeps streamed output on stop and follows new output only at the bottom', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto(workbench);
  const timeline = page.getByRole('region', { name: 'Agent 对话流' });
  const composer = page.getByRole('group', { name: '撰写消息' });
  const editor = composer.getByRole('textbox', { name: '消息' });
  const send = composer.getByRole('button', { name: '发送', exact: true });
  const stop = composer.getByRole('button', { name: '停止', exact: true });
  const latest = page.getByRole('button', { name: '回到最新' });

  await editor.fill('测试停止');
  await editor.press('Control+Enter');
  await expect(stop).toBeVisible();
  const firstReply = timeline.getByRole('article', { name: '智能体回复' }).last();
  await expect(firstReply).toContainText('我检查了搜索结果的空状态');
  await stop.click();
  await expect(timeline.getByText('已停止', { exact: true })).toBeVisible();
  await expect(firstReply).toContainText('我检查了搜索结果的空状态');

  await editor.fill('测试滚动跟随');
  await send.click();
  await expect
    .poll(() =>
      timeline.evaluate(({ scrollHeight, scrollTop, clientHeight }) =>
        Math.abs(scrollHeight - scrollTop - clientHeight),
      ),
    )
    .toBeLessThan(2);
  await timeline.evaluate((viewport) => {
    viewport.scrollTop = 0;
  });
  await expect(latest).toBeVisible();
  const streamedCode = timeline.getByRole('region', { name: 'bash' });
  await expect(streamedCode).toContainText('pnpm test search-results');
  expect(await timeline.evaluate((viewport) => viewport.scrollTop)).toBe(0);
  await latest.click();
  await expect(latest).toBeHidden();
  await expect(timeline).toBeFocused();
  await expect(streamedCode.getByRole('button', { name: '复制代码' })).toBeInViewport();
  await expect(send).toBeDisabled();

  const completedTurn = timeline.getByRole('listitem').last();
  const work = completedTurn.getByRole('button', { name: /总用时/ });
  const calls = completedTurn.getByRole('button', { name: '运行了命令' });
  await expect(work).toBeVisible();
  await expect(calls).toBeHidden();
  await work.click();
  await expect(calls).toHaveAttribute('aria-expanded', 'false');
  await calls.click();
  await completedTurn.getByRole('button', { name: 'pnpm test search-results' }).click();
  await expect(completedTurn.getByRole('figure', { name: '输出' })).toContainText('4 tests passed');
});

test('keeps initial loading and conversation panels inside a narrow catalog', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('/iframe.html?id=components-conversationstreamv5--panels&viewMode=story');
  await expect(
    page.locator('[data-slot="conversation-stream-state"][data-state="loading"]'),
  ).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(390);
});
