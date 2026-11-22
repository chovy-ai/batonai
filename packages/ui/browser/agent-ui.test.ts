import { expect, test } from '@playwright/test';
import { openAgentUiStory } from './agent-ui-story';

const controls = [
  { group: 'layout', name: 'collection-list', slot: 'collection-list' },
  { group: 'layout', name: 'guide-empty-state-story', slot: 'guide-empty-state' },
  { group: 'layout', name: 'carousel-story', slot: 'carousel' },
  { group: 'layout', name: 'flow-shell', slot: 'flow-shell' },
  { group: 'layout', name: 'stepper-story', slot: 'stepper' },
  { group: 'layout', name: 'clamped-content-story', slot: 'clamped-content' },
  { group: 'settings', name: 'settings-dialog', slot: 'dialog' },
  { group: 'settings', name: 'avatar-picker', slot: 'avatar-picker' },
  { group: 'settings', name: 'key-value-editor', slot: 'key-value-editor' },
  { group: 'settings', name: 'list-editor', slot: 'list-editor' },
  { group: 'documents', name: 'markdown-editor', slot: 'markdown-editor' },
  { group: 'documents', name: 'code-editor', slot: 'code-editor' },
  { group: 'documents', name: 'file-tree', slot: 'file-tree' },
  { group: 'documents', name: 'unsaved-bar', slot: 'unsaved-bar' },
] as const;

test.describe('agent controls visual baselines', () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  for (const theme of ['light', 'dark']) {
    for (const { group, name, slot } of controls) {
      test(`${name} in ${theme}`, async ({ page }) => {
        await openAgentUiStory(page, group, name, theme);
        const component = page.locator(`[data-slot="${slot}"]`);
        await expect(component).toBeVisible();
        if (slot === 'code-editor') {
          await expect(component).toHaveAttribute('data-state', 'ready');
          await expect(
            component.getByText('使用测试校验改动', { exact: false }).first(),
          ).toBeVisible();
        }
        await expect(component).toHaveScreenshot(`agent-${name}-${theme}.png`, {
          caret: 'hide',
        });
      });
    }
  }
});

test('sorts and selects rows, shares menu actions and keeps the header sticky', async ({
  page,
}) => {
  await openAgentUiStory(page, 'layout', 'collection-list');
  const table = page.getByRole('table', { name: '智能体' });
  const heading = table.getByRole('columnheader', { name: '智能体' });
  const first = table.getByRole('row').nth(1);
  const rowHeights = await table
    .locator('tbody tr')
    .evaluateAll((rows) => rows.map((row) => row.getBoundingClientRect().height));
  expect([...new Set(rowHeights)]).toEqual([36]);
  const top = (await heading.boundingBox())?.y;
  await table.locator('tbody tr').last().scrollIntoViewIfNeeded();
  await expect.poll(async () => (await heading.boundingBox())?.y).toBe(top);
  await heading.getByRole('button').click();
  await expect(heading).toHaveAttribute('aria-sort', 'ascending');
  await page.getByRole('button', { name: '显示 Provider' }).click();
  await expect(table.getByRole('columnheader', { name: 'Provider' })).toHaveCount(0);
  await first.hover();
  await first.getByRole('checkbox').click();
  await expect(page.getByRole('region', { name: '批量操作' })).toBeVisible();
  await first.getByRole('button', { name: /的操作/ }).click();
  await expect(page.getByRole('menuitem', { name: '打开' })).toBeVisible();
  await page.keyboard.press('Escape');
  await first.click({ button: 'right' });
  await expect(page.getByRole('menuitem', { name: '打开' })).toBeVisible();
});

test('keeps primary columns visible when the collection narrows', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 640 });
  await openAgentUiStory(page, 'layout', 'collection-list');
  const table = page.getByRole('table', { name: '智能体' });
  await expect(table.getByRole('columnheader', { name: 'Provider' })).toBeHidden();
  await expect(table.getByRole('columnheader', { name: '状态' })).toBeInViewport();
  const scrollport = page.getByRole('region', { name: '智能体', exact: true });
  await expect
    .poll(() => scrollport.evaluate((element) => element.scrollWidth <= element.clientWidth))
    .toBe(true);
});

test('shows table-shaped loading rows', async ({ page }) => {
  await openAgentUiStory(page, 'layout', 'collection-loading');
  const table = page.getByRole('table');
  await expect(table).toHaveAttribute('aria-busy', 'true');
  await expect(table.locator('tbody tr')).toHaveCount(6);
  expect((await table.locator('tbody tr').first().boundingBox())?.height).toBe(36);
});

test('operates the guide carousel with buttons and arrows', async ({ page }) => {
  await openAgentUiStory(page, 'layout', 'guide-empty-state-story');
  await expect(page.getByRole('button', { name: '创建智能体' })).toBeVisible();
  const carousel = page.getByRole('region', { name: '智能体示例' });
  await carousel.getByRole('button', { name: '下一张' }).click();
  await expect(carousel.getByText('分配给智能体', { exact: true })).toBeVisible();
  await carousel.focus();
  await page.keyboard.press('ArrowRight');
  await expect(carousel.getByText('审查代码', { exact: true })).toBeVisible();
});

test('updates the current step and preserves the footer position', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 640 });
  await openAgentUiStory(page, 'layout', 'flow-shell');
  const footer = page.locator('[data-slot="flow-shell"] > footer');
  const y = (await footer.boundingBox())?.y;
  await footer.getByRole('button', { name: '下一步' }).click();
  await expect(page.locator('[aria-current=step]')).toHaveText('2配置');
  await expect(footer).toContainText('第 2 步，共 3 步');
  expect((await footer.boundingBox())?.y).toBe(y);
});

test('clamps instructions until the expansion action is used', async ({ page }) => {
  await openAgentUiStory(page, 'layout', 'clamped-content-story');
  const more = page.getByRole('button', { name: '查看详情' });
  await expect(more).toBeVisible();
  expect(
    (await page.locator('[data-slot="clamped-content"] > div').first().boundingBox())?.height,
  ).toBe(96);
  await more.click();
  await expect(page.getByRole('button', { name: '收起' })).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText('把结果交给需要继续处理的人。')).toBeInViewport();
});

test('preserves dirty settings on cancellation and locates the confirmed section', async ({
  page,
}) => {
  await openAgentUiStory(page, 'settings', 'settings-dialog');
  const outer = page.getByRole('dialog', { name: '设置' });
  await expect(outer).toBeVisible();
  expect((await outer.boundingBox())?.width).toBe(1024);
  expect((await outer.boundingBox())?.height).toBe(612);
  const nav = outer.getByRole('navigation', { name: '设置' });
  expect((await nav.boundingBox())?.width).toBe(192);
  const memory = nav.getByRole('button', { name: '记忆' });
  await memory.click();
  const prompt = page.getByRole('alertdialog');
  await expect(prompt).toBeVisible();
  await prompt.getByRole('button', { name: '取消' }).click();
  await expect(outer.getByRole('heading', { name: '通用' })).toBeVisible();
  await memory.click();
  await prompt.getByRole('button', { name: '丢弃' }).click();
  await expect(memory).toHaveAttribute('aria-current', 'true');
  await expect(outer.getByRole('heading', { name: '记忆' })).toBeVisible();
});

test('uploads a raster image and crops it before returning the file', async ({ page }) => {
  await openAgentUiStory(page, 'settings', 'avatar-picker');
  const picture = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 48;
    canvas.getContext('2d')?.fillRect(0, 0, 32, 48);
    return canvas.toDataURL('image/png').split(',')[1] ?? '';
  });
  await page.locator('input[type=file]').setInputFiles({
    name: 'avatar.png',
    mimeType: 'image/png',
    buffer: Buffer.from(picture, 'base64'),
  });
  await expect(page.getByRole('img', { name: '裁剪预览' })).toBeVisible();
  const zoom = page.getByRole('slider', { name: '缩放' });
  await zoom.focus();
  await page.keyboard.press('ArrowRight');
  await expect(zoom).toHaveValue('1.05');
  await page.getByRole('button', { name: '应用裁剪' }).click();
  await expect(page.getByRole('status')).toContainText(/已裁剪图片，\d+ B/);
});

test('hides environment values and keeps invalid bulk text for correction', async ({ page }) => {
  await openAgentUiStory(page, 'settings', 'key-value-editor');
  await expect(page.getByLabel('值 1')).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: '显示值' }).click();
  await expect(page.getByLabel('值 1')).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: '批量编辑' }).click();
  const draft = page.getByRole('textbox', { name: '环境变量（.env）' });
  await draft.fill('EDITOR=baton\nEDITOR=other');
  await page.getByRole('button', { name: '完成' }).click();
  await expect(draft).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByRole('alert')).toContainText('第 2 行');
  await draft.fill('EDITOR="baton # text"');
  await page.getByRole('button', { name: '完成' }).click();
  await expect(page.getByLabel('值 1')).toHaveValue('baton # text');
});

test('adds an argument inline with the keyboard and removes another', async ({ page }) => {
  await openAgentUiStory(page, 'settings', 'list-editor');
  await page.getByRole('button', { name: '添加参数' }).click();
  const item = page.getByRole('textbox', { name: '自定义参数' });
  await item.fill('--quiet');
  await item.press('Enter');
  await expect(page.getByRole('listitem')).toHaveCount(3);
  await page.getByRole('button', { name: '删除第 2 项' }).click();
  await expect(page.getByRole('listitem').last()).toContainText('--quiet');
});

test('previews controlled Markdown edits while preserving the character count', async ({
  page,
}) => {
  await openAgentUiStory(page, 'documents', 'markdown-editor');
  await page.getByRole('textbox', { name: '指令' }).fill('# 检查测试');
  await page.getByRole('tab', { name: '预览' }).click();
  await expect(page.getByRole('heading', { name: '检查测试' })).toBeVisible();
  await expect(page.getByText('6 / 4000')).toBeVisible();
  await page.getByRole('tab', { name: '编辑' }).click();
  await expect(page.getByRole('textbox', { name: '指令' })).toHaveValue('# 检查测试');
});
