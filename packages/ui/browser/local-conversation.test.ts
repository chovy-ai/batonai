import { expect, test } from '@playwright/test';

test('centers the new conversation welcome and keeps it reachable in a short pane', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.goto('/iframe.html?id=components-local-conversation--welcome&viewMode=story');
  const welcome = page.locator('[data-slot="conversation-welcome"]');
  const title = welcome.getByRole('heading', { name: '今天想做点什么？' });
  await expect(title).toBeVisible();
  const editor = welcome.getByRole('textbox', { name: '消息', exact: true });
  await editor.fill('保留草稿');
  await expect(editor).toHaveText('保留草稿');
  await editor.clear();
  await editor.blur();

  const measure = () =>
    welcome.evaluate((pane) => {
      const content = pane.querySelector('[data-slot="conversation-welcome-content"]');
      const header = pane.querySelector('[data-slot="conversation-welcome-title"]');
      const composerSurface = pane.querySelector('[data-slot="message-composer-surface"]');
      if (!content || !header || !composerSurface) {
        throw new Error('Welcome content is missing');
      }
      const first = content.firstElementChild;
      const last = content.lastElementChild;
      if (!first || !last) {
        throw new Error('Welcome header or composer is missing');
      }
      const groupTop = first.getBoundingClientRect().top;
      const groupBottom = last.getBoundingClientRect().bottom;
      const titleBounds = header.getBoundingClientRect();
      const composerBounds = composerSurface.getBoundingClientRect();
      const paneBounds = pane.getBoundingClientRect();
      return {
        topSpace: groupTop - paneBounds.top,
        bottomSpace: paneBounds.bottom - groupBottom,
        gapBetweenTitleAndComposer: composerBounds.top - titleBounds.bottom,
        horizontalOffset:
          (composerBounds.left + composerBounds.right - paneBounds.left - paneBounds.right) / 2,
        overflow: pane.scrollHeight - pane.clientHeight,
      };
    });

  const centered = await measure();
  expect(centered.gapBetweenTitleAndComposer).toBeGreaterThanOrEqual(20);
  expect(centered.gapBetweenTitleAndComposer).toBeLessThanOrEqual(40);
  for (const width of [1200, 760, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await expect
      .poll(async () => {
        const { topSpace, bottomSpace, horizontalOffset } = await measure();
        return Math.max(Math.abs(topSpace - bottomSpace), Math.abs(horizontalOffset));
      })
      .toBeLessThan(2);
  }
  await page.setViewportSize({ width: 390, height: 220 });
  await expect.poll(async () => (await measure()).overflow).toBeGreaterThan(0);
  expect((await measure()).topSpace).toBeGreaterThanOrEqual(0);
  await welcome.evaluate((pane) => {
    pane.scrollTop = pane.scrollHeight;
  });
  await expect.poll(async () => (await measure()).bottomSpace).toBeGreaterThanOrEqual(0);
});

test('attaches the workspace tray and renders the clean welcome composer', async ({ page }) => {
  await page.setViewportSize({ width: 1460, height: 900 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/iframe.html?id=components-local-conversation--welcome&viewMode=story');
  const welcome = page.locator('[data-slot="conversation-welcome"]');
  const tray = welcome.locator('[data-slot="conversation-welcome-tray"]');
  const tips = tray.locator('[data-slot="conversation-welcome-tip"]');
  await expect(tips).toContainText('指定工作区');
  const directory = tray.getByRole('combobox', { name: '工作目录' });
  await expect(directory).toHaveText('batonai');
  await directory.click();
  await page.getByRole('option', { name: 'project-two' }).click();
  await expect(directory).toHaveText('project-two');

  const composerSurface = await welcome
    .locator('[data-slot="message-composer-surface"]')
    .boundingBox();
  const trayBounds = await tray.boundingBox();
  expect(trayBounds?.y).toBeCloseTo(
    (composerSurface?.y ?? 0) + (composerSurface?.height ?? 0) + 4,
    0,
  );
  expect(trayBounds?.width).toBeCloseTo(composerSurface?.width ?? 0, 0);
  await expect(welcome.locator('[data-slot="conversation-welcome-suggestions"]')).toHaveCount(0);
  await expect(tips).toContainText('善用任务', { timeout: 8000 });
});

test('switches conversations and keeps the composer and resource panel usable at narrow widths', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1120, height: 760 });
  await page.goto('/iframe.html?id=components-local-conversation--conversation&viewMode=story');
  const working = page.getByRole('button', { name: /^进行中\s+1$/ });
  const choose = page.getByRole('button', { name: /检查共享组件/ });
  await expect(working).toHaveAttribute('aria-expanded', 'false');
  await expect(choose).toBeHidden();
  await working.press('Enter');
  await choose.press('Enter');
  await expect(page.getByRole('heading', { name: '检查共享组件' })).toBeVisible();
  await expect(choose).toHaveAttribute('aria-current', 'page');
  await working.press('Enter');
  await expect(working).toHaveAttribute('aria-expanded', 'false');
  await expect(choose).toHaveAttribute('aria-current', 'page');
  await working.press('Enter');
  const composer = page.getByRole('textbox', { name: '消息' });
  const distanceFromBottom = () =>
    page.locator('[data-slot="conversation-split-detail"]').evaluate((pane) => {
      const dock = pane.querySelector('[data-slot="agent-conversation"] > :last-child');
      if (!dock) {
        return Number.POSITIVE_INFINITY;
      }
      return Math.abs(pane.getBoundingClientRect().bottom - dock.getBoundingClientRect().bottom);
    });
  await expect.poll(distanceFromBottom).toBeLessThan(24);
  const editor = await composer.elementHandle();
  await composer.fill('保留窄屏草稿');
  await page.setViewportSize({ width: 760, height: 800 });
  await expect(composer).toBeVisible();
  await expect(composer).toHaveText('保留窄屏草稿');
  expect(await composer.evaluate((node, initial) => node === initial, editor)).toBe(true);
  await page.setViewportSize({ width: 1120, height: 760 });
  await expect(choose).toBeVisible();
  await composer.fill('复查列表和详情');
  await page.getByRole('button', { name: '发送消息' }).click();
  await expect(page.getByText('复查列表和详情', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '切换资源' }).click();
  await expect(page.getByText('layout.tsx')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('layout.tsx')).toBeHidden();
  await page.setViewportSize({ width: 390, height: 720 });
  await expect(choose).toBeHidden();
  await expect(composer).toBeVisible();
  await expect.poll(distanceFromBottom).toBeLessThan(24);
  await page.getByRole('button', { name: '返回对话列表' }).click();
  await expect(choose).toBeVisible();
  await expect(composer).toBeHidden();
  await choose.click();
  await expect(page.getByText('复查列表和详情', { exact: true })).toBeVisible();
});

test('quotes selected transcript text without replacing the current prompt', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 720 });
  await page.goto('/iframe.html?id=components-local-conversation--conversation&viewMode=story');
  const editor = page.getByRole('textbox', { name: '消息' });
  const send = page.getByRole('button', { name: '发送消息' });
  await editor.fill('解释这次修改');
  const reply = page.getByText('共享分栏已更新。', { exact: true });
  await reply.evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    element.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
  });
  const toolbar = page.getByRole('toolbar', { name: '选中文字操作' });
  await expect(toolbar).toBeVisible();
  await expect(toolbar.getByRole('button', { name: '复制选中文字' })).toBeVisible();
  await toolbar.getByRole('button', { name: '引用' }).click();
  await expect(toolbar).toBeHidden();
  await expect(editor).toBeFocused();
  await expect(editor).toHaveText('解释这次修改');
  const quoteToggle = page.getByRole('button', { name: '查看 1 条引用' });
  await expect(quoteToggle).toBeVisible();
  await quoteToggle.click();
  await expect(quoteToggle).toHaveAttribute('aria-expanded', 'true');
  const quote = page.locator('blockquote');
  await expect(quote).toHaveText('共享分栏已更新。');
  await page.keyboard.press('Escape');
  await expect(quoteToggle).toHaveAttribute('aria-expanded', 'false');
  await editor.fill('');
  await expect(send).toBeDisabled();
  await quoteToggle.click();
  await page.getByRole('button', { name: '清空全部' }).click();
  await expect(quoteToggle).toBeHidden();
  await expect(editor).toBeFocused();
});

test('drags the conversation sidebar handle to resize and preserves width across collapse', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 820 });
  await page.goto('/iframe.html?id=components-local-conversation--workspace&viewMode=story');
  const list = page.locator('[data-slot="conversation-split-list"]');
  const handle = page.getByRole('separator', { name: '调整对话列表宽度' });
  await expect(list).toBeVisible();
  await expect(handle).toBeVisible();

  const initialBox = await list.boundingBox();
  const handleBox = await handle.boundingBox();
  if (!initialBox || !handleBox) {
    throw new Error('Expected list pane and resize handle bounding boxes');
  }
  const startX = handleBox.x + handleBox.width / 2;
  const startY = handleBox.y + handleBox.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + 40, startY, { steps: 5 });
  await page.mouse.move(startX + 80, startY, { steps: 5 });
  await page.mouse.up();

  await expect
    .poll(async () => (await list.boundingBox())?.width ?? 0)
    .toBeGreaterThan(initialBox.width + 60);
  const resizedWidth = (await list.boundingBox())?.width ?? 0;

  await page.getByRole('button', { name: '收起对话栏' }).click();
  await expect(list).toBeHidden();
  await page.getByRole('button', { name: '展开对话栏' }).click();
  await expect(list).toBeVisible();
  await expect
    .poll(async () => Math.abs(((await list.boundingBox())?.width ?? 0) - resizedWidth))
    .toBeLessThan(4);
});
