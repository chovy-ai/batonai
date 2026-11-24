import { expect, test } from '@playwright/test';

test('centers the new conversation welcome and keeps it reachable in a short pane', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.goto('/iframe.html?id=components-local-conversation--welcome&viewMode=story');
  const welcome = page.locator('[data-slot="conversation-welcome"]');
  const title = welcome.getByRole('heading', { name: /帮你做些什么/ });
  await expect(title).toBeVisible();
  await expect
    .poll(() =>
      welcome.evaluate(
        (pane) =>
          pane.querySelector<HTMLImageElement>('[data-slot="welcome-record-player"] > img')
            ?.naturalWidth ?? 0,
      ),
    )
    .toBeGreaterThan(0);
  const editor = welcome.getByRole('textbox', { name: '消息', exact: true });
  await editor.fill('保留草稿');
  const picker = title.getByRole('combobox', { name: '选择智能体' });
  await expect(picker).toHaveText('Codex');
  await picker.press('Enter');
  await page.getByRole('option', { name: 'Claude Code' }).click();
  await expect(picker).toHaveText('Claude Code');
  const carousel = welcome.getByRole('group', { name: '唱片轮播' });
  await carousel.getByRole('button', { name: '切换至 Claude Code' }).press('ArrowRight');
  await expect(picker).toHaveText('Codex');
  await expect(carousel.getByRole('button', { name: '切换至 Codex' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(editor).toHaveValue('保留草稿');
  await editor.clear();
  await editor.blur();

  const measure = () =>
    welcome.evaluate((pane) => {
      const header = pane.querySelector('[data-slot="conversation-welcome-title"]');
      const lastControl = header?.parentElement?.lastElementChild;
      if (!header || !lastControl) {
        throw new Error('Welcome content is missing');
      }
      const bounds = pane.getBoundingClientRect();
      return {
        top: header.getBoundingClientRect().top - bounds.top,
        bottom: bounds.bottom - lastControl.getBoundingClientRect().bottom,
        overflow: pane.scrollHeight - pane.clientHeight,
      };
    });

  await expect
    .poll(async () => {
      const { top, bottom } = await measure();
      return Math.abs(top - bottom);
    })
    .toBeLessThan(2);
  await page.setViewportSize({ width: 390, height: 220 });
  await expect.poll(async () => (await measure()).overflow).toBeGreaterThan(0);
  expect((await measure()).top).toBeGreaterThanOrEqual(0);
  await welcome.evaluate((pane) => {
    pane.scrollTop = pane.scrollHeight;
  });
  await expect.poll(async () => (await measure()).bottom).toBeGreaterThanOrEqual(0);
});

test('attaches the workspace tray and fills the draft from the welcome suggestions', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1460, height: 900 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/iframe.html?id=components-local-conversation--welcome&viewMode=story');
  const welcome = page.locator('[data-slot="conversation-welcome"]');
  const tray = welcome.locator('[data-slot="conversation-welcome-tray"]');
  const tips = tray.locator('[data-slot="conversation-welcome-tip"]');
  await expect(tips).toContainText('指定工作区');
  const directory = tray.getByRole('combobox', { name: '工作目录' });
  await expect(directory).toHaveText('new-multica');
  await directory.click();
  await page.getByRole('option', { name: 'project-two' }).click();
  await expect(directory).toHaveText('project-two');

  const surface = await welcome.locator('[data-slot="message-composer-surface"]').boundingBox();
  const trayBounds = await tray.boundingBox();
  const suggestions = welcome.locator('[data-slot="conversation-welcome-suggestions"]');
  const suggestionBounds = await suggestions.boundingBox();
  expect(trayBounds?.y).toBeCloseTo((surface?.y ?? 0) + (surface?.height ?? 0), 0);
  expect(trayBounds?.width).toBeCloseTo((surface?.width ?? 0) - 24, 0);
  expect(suggestionBounds?.y).toBeCloseTo((trayBounds?.y ?? 0) + (trayBounds?.height ?? 0) + 24, 0);
  await expect(suggestions.getByRole('button')).toHaveCount(4);

  const editor = welcome.getByRole('textbox', { name: '消息', exact: true });
  await suggestions.getByRole('button', { name: '克隆 GitHub 仓库' }).click();
  await expect(editor).toHaveValue('帮我克隆 GitHub 仓库 { 仓库地址 }');
  await suggestions.getByRole('button', { name: '质量审查' }).click();
  await expect(editor).toHaveValue('审查 { @agent 会话 } 的产物质量');
  await expect(tips).toContainText('善用任务', { timeout: 8000 });
});

test('switches conversations and keeps the composer and resource panel usable at narrow widths', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1000, height: 760 });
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
  await page.getByRole('button', { name: '返回会话列表' }).click();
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
    document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
  });
  const toolbar = page.getByRole('toolbar', { name: '选中文字操作' });
  await expect(toolbar).toBeVisible();
  await expect(toolbar.getByRole('button', { name: '复制选中文字' })).toBeVisible();
  await toolbar.getByRole('button', { name: '添加到输入框' }).click();
  await expect(toolbar).toBeHidden();
  await expect(editor).toBeFocused();
  await expect(editor).toHaveValue('解释这次修改');
  const quote = page.locator('blockquote');
  await expect(quote).toHaveText('共享分栏已更新。');
  await page.getByRole('button', { name: '展开引用' }).click();
  await expect(page.getByRole('button', { name: '收起引用' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  await editor.fill('');
  await expect(send).toBeDisabled();
  await page.getByRole('button', { name: '移除引用' }).click();
  await expect(quote).toBeHidden();
  await expect(editor).toBeFocused();
});
