import { expect, type Locator, test } from '@playwright/test';

const workbench = '/iframe.html?id=components-message-composer--workbench&viewMode=story';
const themes = ['light', 'dark'] as const;
const widths = [1440, 960, 390] as const;

for (const theme of themes) {
  for (const width of widths) {
    test(`keeps composer actions in bounds at ${width}px in ${theme} mode`, async ({ page }) => {
      await page.setViewportSize({ width, height: 700 });
      await page.goto(`${workbench}&globals=theme:${theme}`);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);

      await expect(page.locator('[data-slot="message-composer"]')).toHaveCount(1);
      const composer = page.getByRole('group', { name: '撰写消息' });
      const editor = composer.getByRole('textbox', { name: '消息' });
      await editor.fill('检查桌面端构建。');
      const send = composer.getByRole('button', { name: '发送', exact: true });
      await expect(send).toBeEnabled();
      expect(
        await send.evaluate((button) => {
          const group = button.closest('[data-slot="message-composer"]');
          return (
            group && button.getBoundingClientRect().right <= group.getBoundingClientRect().right
          );
        }),
      ).toBe(true);
      expect(await composer.evaluate((group) => group.scrollWidth <= group.clientWidth)).toBe(true);
    });
  }
}

test('grows the editor and then scrolls it without hiding the send action', async ({ page }) => {
  await page.goto(workbench);
  const composer = page.getByRole('group', { name: '撰写消息' });
  const editor = composer.getByRole('textbox', { name: '消息' });
  await expect(editor).toBeEditable();
  const initialHeight = await editor.evaluate((element) => element.clientHeight);

  const lines = Array.from({ length: 30 }, () => '检查桌面端构建。');
  await editor.fill(lines.join('\n'));
  await expect
    .poll(() => editor.evaluate((element) => element.clientHeight))
    .toBeGreaterThan(initialHeight);
  const { height, contentHeight, overflow } = await editor.evaluate((element) => ({
    height: element.clientHeight,
    contentHeight: element.scrollHeight,
    overflow: getComputedStyle(element).overflowY,
  }));
  expect(height).toBeGreaterThan(initialHeight);
  expect(contentHeight).toBeGreaterThan(height);
  expect(overflow).toBe('auto');
  await expect(composer.getByRole('button', { name: '发送', exact: true })).toBeInViewport();
});

test('renders a unified 1-layer card and shows subtle hairline focus plus keyboard focus on toolbar controls', async ({
  page,
}) => {
  await page.goto(`${workbench}&globals=theme:light`);
  const composer = page.getByRole('group', { name: '撰写消息' });
  const surface = composer.locator('[data-slot="message-composer-surface"]');
  const editor = composer.getByRole('textbox', { name: '消息' });
  const send = composer.getByRole('button', { name: '发送', exact: true });

  await expect(composer.locator('[data-slot="message-composer-tray"]')).toHaveCount(0);
  await expect(editor).toHaveCSS('min-height', '52px');
  await expect(editor).toHaveCSS('line-height', '22.5px');
  const placeholder = await editor.evaluate((element) => {
    const { fontSize, lineHeight } = getComputedStyle(element, '::placeholder');
    return { fontSize, lineHeight };
  });
  expect(placeholder).toEqual({ fontSize: '14px', lineHeight: '22.5px' });
  await expect(send).toHaveCSS('width', '30px');
  await expect(send).toHaveCSS('height', '30px');
  await expect(send.locator('svg[data-icon="arrow-up"]')).toHaveCSS('width', '16px');
  await expect(send).toHaveClass(/rounded-full/);
  const quota = composer.getByRole('button', { name: '用量与额度', exact: true });
  await expect(quota).toHaveCSS('width', '28px');
  await expect(quota).toHaveCSS('height', '28px');
  await expect(quota).toHaveClass(/rounded-full/);
  await expect(quota.locator('svg')).toHaveCSS('width', '18px');
  await expect(quota.locator('svg')).toHaveCSS('height', '18px');
  expect(
    await quota.evaluate((element) => getComputedStyle(element).backgroundColor.endsWith(', 0)')),
  ).toBe(true);

  await expect(surface).toHaveCSS('border-radius', '14px');
  const restingSurfaceShadow = await surface.evaluate(
    (element) => getComputedStyle(element).boxShadow,
  );
  expect(restingSurfaceShadow).toContain('0.25px inset');
  await editor.click();
  await expect(editor).toBeFocused();
  await expect(surface).not.toHaveCSS('box-shadow', restingSurfaceShadow);
  // Composer v6 uses a centered 0.75px active hairline: half inside, half outside.
  await expect(surface).toHaveCSS(
    'box-shadow',
    /0px 0px 0px 0\.375px inset, .*0px 0px 0px 0\.375px/,
  );
  await expect(editor).toHaveCSS('outline-style', 'none');

  await page.keyboard.press('Tab');
  const add = composer.getByRole('button', { name: '添加附件' });
  await expect(add).toBeFocused();
  await expect(add).toHaveCSS('outline-style', 'none');
  await expect(add).not.toHaveCSS('box-shadow', 'none');

  await page.keyboard.press('Shift+Tab');
  await expect(editor).toBeFocused();
  await expect(editor).toHaveCSS('outline-style', 'none');
});

test('keeps both toolbar groups compact and anchors them to opposite sides', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(workbench);
  const composer = page.getByRole('group', { name: '撰写消息' });
  const toolbar = composer.locator('[data-slot="message-composer-toolbar"]');
  const bounds = (control: Locator) =>
    control.evaluate((element) => {
      const { top, height, left, right } = element.getBoundingClientRect();
      return { center: top + height / 2, left, right };
    });
  for (const width of [400, 576]) {
    await composer.evaluate((element, width) => {
      const preview = element.parentElement;
      if (!preview) {
        throw new Error('Expected a workbench preview container');
      }
      preview.style.maxWidth = 'none';
      preview.style.width = `${width}px`;
    }, width);
    const addButton = composer.getByRole('button', { name: '添加附件' });
    const [add, model, quota, send, bar] = await Promise.all([
      bounds(addButton),
      bounds(composer.getByRole('button', { name: /^模型与推理强度/ })),
      bounds(composer.getByRole('button', { name: '用量与额度', exact: true })),
      bounds(composer.getByRole('button', { name: '发送', exact: true })),
      bounds(toolbar),
    ]);
    expect(add.left).toBeCloseTo(bar.left, 0);
    expect(add.right - add.left).toBeCloseTo(28, 0);
    expect(model.center).toBeCloseTo(add.center, 0);
    const reference = await bounds(composer.getByRole('button', { name: '插入引用' }));
    expect(reference.left).toBeCloseTo(add.right - 2, 0);
    expect(model.left).toBeCloseTo(reference.right + 4, 0);
    expect(quota.center).toBeCloseTo(add.center, 0);
    expect(quota.left - model.right).toBeGreaterThanOrEqual(4);
    expect(send.center).toBeCloseTo(quota.center, 0);
    expect(send.left).toBeCloseTo(quota.right + 8, 0);
    expect(send.right).toBeCloseTo(bar.right, 0);
  }
});

test('submits by click or shortcut and keeps native editing behavior', async ({ page }) => {
  await page.goto(workbench);
  const composer = page.getByRole('group', { name: '撰写消息' });
  const editor = composer.getByRole('textbox', { name: '消息' });
  const send = composer.getByRole('button', { name: '发送', exact: true });
  const receipt = composer.getByRole('status');
  await expect(send).toBeDisabled();

  await editor.fill('第一行');
  await editor.press('Enter');
  await expect(editor).toHaveText('第一行\n');
  await editor.dispatchEvent('compositionstart', { data: '' });
  await editor.dispatchEvent('keydown', { key: 'Enter', metaKey: true });
  await editor.dispatchEvent('compositionend', { data: '' });
  await editor.dispatchEvent('keydown', { key: 'Enter', metaKey: true, isComposing: true });
  await editor.dispatchEvent('keydown', { key: 'Enter', metaKey: true, keyCode: 229 });
  await editor.dispatchEvent('keydown', { key: 'Enter', ctrlKey: true, repeat: true });
  await expect(editor).toHaveText('第一行\n');
  await expect(receipt).toBeEmpty();

  await editor.press('Control+Enter');
  await expect(receipt).toHaveText('已发送 1 条样例消息');
  await expect(editor).toHaveText('');
  await expect(editor).toBeFocused();
  await editor.fill('第二条消息');
  await send.click();
  await expect(receipt).toHaveText('已发送 2 条样例消息');
});

test('filters models and updates their supported reasoning levels in the composer', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto(workbench);
  const trigger = page.getByRole('button', { name: /^模型与推理强度/ });
  const picker = page.getByRole('dialog', { name: '模型与推理强度' });
  await expect(trigger).toHaveText('Fable 5.2 High');
  await expect(trigger.locator('img[alt="Claude"]')).toBeVisible();
  await expect(trigger).toHaveCSS('padding-left', '9px');
  await expect(trigger).toHaveCSS('padding-right', '9px');
  await trigger.press('Enter');
  const sources = picker.getByRole('group', { name: '模型来源' });
  const sourceButtons = sources.getByRole('button');
  await expect(sourceButtons).toHaveCount(2);
  await expect(sourceButtons.nth(0)).toHaveAccessibleName('Claude Code');
  await expect(sourceButtons.nth(1)).toHaveAccessibleName('Codex');
  await expect(sourceButtons.nth(0).locator('img')).toHaveCSS('width', '18px');
  const search = picker.getByRole('combobox', { name: '可用模型' });
  await expect(search).toBeFocused();
  const selectedModel = picker.getByRole('option', { name: /Claude Fable 5\.2/ });
  await expect(selectedModel.locator('svg[data-icon="check"]')).toBeVisible();
  await expect(selectedModel.locator('img')).toHaveCSS('width', '15px');
  await expect(picker.getByRole('option', { name: 'Claude Sonnet 5.5' })).toHaveCSS('opacity', '1');
  const efforts = picker.getByRole('radiogroup', { name: '推理强度' });
  const high = efforts.getByRole('radio', { name: 'High', exact: true });
  await expect(high).toBeChecked();
  await expect(high.locator('span:last-child > svg[data-icon="check"]')).toBeVisible();
  await expect(efforts.locator('svg[data-icon="check"]')).toHaveCount(1);
  await expect(picker.getByRole('option', { name: 'Claude Sonnet 4.6' })).toHaveCount(0);
  await picker.getByRole('button', { name: '显示更多模型' }).click();
  await expect(picker.getByRole('option', { name: 'Claude Sonnet 4.6' })).toBeVisible();
  await sources.getByRole('button', { name: 'Codex', exact: true }).click();
  await expect(picker.getByRole('option')).toHaveCount(2);
  await search.fill('Mini');
  await expect(picker.getByRole('option')).toHaveCount(1);
  await search.press('Enter');
  const low = efforts.getByRole('radio', { name: 'Low', exact: true });
  const medium = efforts.getByRole('radio', { name: 'Medium', exact: true });
  await expect(low).toBeChecked();
  await expect(low).toBeFocused();
  await expect(high).toHaveCount(0);
  // Radix selects on focus after scheduling the move from keydown.
  await page.keyboard.down('ArrowDown');
  try {
    await expect(medium).toBeFocused();
    await expect(medium).toBeChecked();
  } finally {
    await page.keyboard.up('ArrowDown');
  }
  await expect(medium.locator('span:last-child > svg[data-icon="check"]')).toBeVisible();
  await expect(low.locator('svg')).toHaveCount(0);
  await low.click();
  await expect(trigger).toHaveText('GPT-5.4 Mini Low');
  await medium.click();
  await expect(trigger).toHaveText('GPT-5.4 Mini Medium');
  await expect(trigger.locator('img[alt="OpenAI"]:visible')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(picker).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('uses files, references, settings and usage in a single composer', async ({ page }) => {
  await page.goto(workbench);
  const composer = page.getByRole('group', { name: '撰写消息' });
  const editor = composer.getByRole('textbox', { name: '消息' });
  const send = composer.getByRole('button', { name: '发送', exact: true });
  const chooser = page.waitForEvent('filechooser');
  await composer.getByRole('button', { name: '添加附件' }).click();
  await (await chooser).setFiles({
    name: 'build.log',
    mimeType: 'text/plain',
    buffer: Buffer.from('desktop build'),
  });
  const attachmentList = composer.getByRole('list', { name: '附件' });
  await expect(attachmentList).toContainText('build.log');
  await expect(attachmentList).toContainText('LOG');
  await expect(send).toBeEnabled();
  await composer.getByRole('button', { name: '移除附件 build.log' }).click();
  await expect(send).toBeDisabled();

  await editor.fill('查看 之后的步骤');
  await editor.press('ControlOrMeta+A');
  await editor.press('ArrowLeft');
  await editor.press('ArrowRight');
  await editor.press('ArrowRight');
  await editor.press('ArrowRight');
  await editor.press('@');
  const references = page.getByRole('dialog', { name: '插入引用' });
  await references.getByRole('option', { name: /构建日志/ }).click();
  await expect(editor).toHaveText('查看 @构建日志 之后的步骤');
  await expect(editor).toBeFocused();
  expect(
    await editor.evaluate((field) => {
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(field);
      if (selection?.anchorNode) {
        range.setEnd(selection.anchorNode, selection.anchorOffset);
      }
      return range.toString().length;
    }),
  ).toBe(9);

  const modelTrigger = composer.getByRole('button', { name: /^模型与推理强度/ });
  await modelTrigger.click();
  const modelDialog = page.getByRole('dialog', { name: '模型与推理强度' });
  const permission = modelDialog.getByRole('button', { name: /^访问权限/ });
  await expect(permission.locator('[data-icon="chevron-down"]')).toHaveCount(0);
  // v26 footer: shield at x + 466 and 13px chevron at x + 548 in a 576px panel.
  await expect(permission).toHaveCSS('padding-right', '5px');
  await expect(permission).toHaveCSS('padding-left', '10px');

  await permission.click();
  const permissionDialog = page.getByRole('dialog', { name: '权限模式' });
  await permissionDialog.getByRole('radio', { name: /自动编辑/ }).click();
  await expect(permission).toHaveText('自动编辑');
  await expect(permission.locator('svg[data-icon="shield-terminal"]')).toBeVisible();
  await permission.click();
  const permissionOptions = permissionDialog.getByRole('radio');
  await expect(permissionOptions).toHaveCount(3);
  await expect(permissionOptions.nth(0)).toContainText('默认权限');
  await expect(permissionOptions.nth(1)).toContainText('自动编辑');
  await expect(permissionOptions.nth(2)).toContainText('完全自动');
  const permissionIcons = ['hand', 'shield-terminal', 'shield-warning'] as const;
  for (const [index, icon] of permissionIcons.entries()) {
    await expect(
      permissionOptions.nth(index).locator(`[aria-hidden="true"] > svg[data-icon="${icon}"]`),
    ).toBeVisible();
  }
  await expect(
    permissionOptions.filter({ hasText: '自动编辑' }).locator('[data-icon="check"]'),
  ).toBeVisible();
  await permissionDialog.getByRole('radio', { name: /完全自动/ }).click();
  await expect(permission).toHaveText('完全自动');
  await expect(permission.locator('svg[data-icon="shield-warning"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(modelDialog).toBeHidden();

  const quota = composer.getByRole('button', { name: '用量与额度', exact: true });
  const details = page.getByRole('dialog', { name: '用量与额度' });
  await expect(quota.locator('svg')).toHaveCount(1);
  await expect(quota.locator('circle[pathLength]')).toHaveAttribute('stroke-dashoffset', '57.9');
  await expect(quota.locator('circle[pathLength]')).toHaveAttribute('data-tone', 'neutral');
  await expect(quota).toHaveText('');
  await expect(details).toBeHidden();
  await quota.hover();
  const tooltip = page.getByRole('tooltip');
  await expect(tooltip).toContainText('上下文 42.1%');
  await expect(tooltip).toContainText('200.1k / 475k');
  await quota.press('Enter');
  const compactButton = details.locator('header').getByRole('button', { name: '压缩上下文' });
  await expect(compactButton).toBeVisible();
  await expect(details.locator('header').getByRole('button', { name: '刷新用量' })).toBeVisible();
  await expect(details.getByRole('progressbar', { name: '当前对话上下文已用' })).toHaveAttribute(
    'aria-valuenow',
    '42.1',
  );
  await expect(details.getByText('已用 42.1%')).toBeVisible();
  await expect(details.getByText('200.1k / 475k tokens')).toBeVisible();
  await expect(details.getByText('剩余 274.9k')).toBeVisible();
  await expect(details.getByRole('progressbar', { name: '5 小时窗口 已用' })).toHaveAttribute(
    'aria-valuenow',
    '38',
  );
  await expect(details.getByText('已用 38%')).toBeVisible();
  await expect(details.getByText('剩余 62%')).toBeVisible();
  await expect(details.getByRole('progressbar', { name: '周额度 已用' })).toHaveAttribute(
    'aria-valuenow',
    '17',
  );
  await expect(details.getByText('已用 17%')).toBeVisible();
  await expect(details.getByText('剩余 83%')).toBeVisible();
  const resetTime = details.locator('time');
  await expect(resetTime).toHaveText('11月25日 11:35');
  await expect(resetTime).toHaveAttribute('datetime', '2026-11-25T03:35:00.000Z');
  await page.keyboard.press('Escape');
  await expect(details).toBeHidden();
  await expect(quota).toBeFocused();
});

test('opens one reference panel and navigates its four categories', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto(`${workbench}&globals=theme:dark`);
  const editor = page.getByRole('textbox', { name: '消息' });
  const panel = page.getByRole('dialog', { name: '插入引用' });
  const surface = page.locator('[data-slot="message-composer-surface"]');
  await editor.pressSequentially('@');

  await expect(panel).toHaveCount(1);
  await expect(panel.getByRole('tab')).toHaveText(['对话', '任务', '智能体', '成员']);
  await expect(panel.getByRole('tab', { name: '对话', selected: true })).toBeVisible();
  await expect(panel.getByText('我的对话')).toBeVisible();
  const bounds = await panel.boundingBox();
  const anchor = await surface.boundingBox();
  expect(bounds?.width).toBeCloseTo(374, 0);
  expect(bounds?.x).toBeCloseTo(8, 0);
  expect(
    bounds && anchor && bounds.x <= anchor.x && bounds.x + bounds.width >= anchor.x + anchor.width,
  ).toBe(true);

  const more = panel.getByRole('button', { name: '加载更多引用' });
  while (await more.isVisible()) {
    await more.click();
  }
  await editor.focus();
  await page.keyboard.press('ArrowUp');
  const lastConversation = panel.getByRole('option', { name: '主题样式检查', selected: true });
  await expect(lastConversation).toBeInViewport();
  expect(await panel.getByRole('listbox').evaluate((list) => list.scrollTop)).toBeGreaterThan(0);

  await page.keyboard.press('ArrowRight');
  await expect(panel.getByRole('option', { name: '修复启动提示', selected: true })).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(panel.getByRole('option', { name: '代码审查', selected: true })).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(panel.getByRole('tab', { name: '任务', selected: true })).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(panel.getByRole('tab', { name: '对话', selected: true })).toBeVisible();
  await panel.getByRole('tab', { name: '成员' }).click();
  await expect(editor).toBeFocused();
  await panel.getByRole('tab', { name: '成员' }).click();
  await expect(editor).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(panel.getByRole('option', { name: '周宇', selected: true })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(editor).toHaveText('@周宇 ');
  await expect(editor).toBeFocused();
  await expect(panel).toBeHidden();
  await expect(page.getByRole('group', { name: '撰写消息' }).getByRole('status')).toBeEmpty();
});

test('filters references from the draft and replaces only the active query', async ({ page }) => {
  await page.goto(workbench);
  const editor = page.getByRole('textbox', { name: '消息' });
  const panel = page.getByRole('dialog', { name: '插入引用' });
  await editor.fill('dev@example.com');
  await expect(panel).toBeHidden();

  await editor.fill('＠不存在');
  await expect(panel.getByText('没有匹配的引用')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(editor).toHaveText('＠不存在');
  await expect(editor).toBeFocused();

  await editor.fill('先看 之后再发');
  await editor.press('ControlOrMeta+A');
  await editor.press('ArrowLeft');
  await editor.press('ArrowRight');
  await editor.press('ArrowRight');
  await editor.press('ArrowRight');
  await page.keyboard.insertText('@构建');
  await expect(panel.getByRole('option')).toHaveText(['构建日志']);
  await page.keyboard.press('Control+Enter');
  await expect(panel).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(editor).toHaveText('先看 @构建日志 之后再发');
  expect(
    await editor.evaluate((field) => {
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(field);
      if (selection?.anchorNode) {
        range.setEnd(selection.anchorNode, selection.anchorOffset);
      }
      return range.toString().length;
    }),
  ).toBe(9);
  await expect(panel).toBeHidden();
});
