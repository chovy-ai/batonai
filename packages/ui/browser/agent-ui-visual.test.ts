import { expect, type Locator, type Page, test } from '@playwright/test';
import { openAgentUiStory } from './agent-ui-story';

const controls = [
  { group: 'layout', name: 'agent-detail-header', slot: 'page-header' },
  { group: 'layout', name: 'collection-list', slot: 'collection-list' },
  { group: 'layout', name: 'guide-empty-state-story', slot: 'guide-empty-state' },
  { group: 'layout', name: 'carousel-story', slot: 'carousel' },
  { group: 'layout', name: 'skill-guide', slot: 'guide-empty-state' },
  { group: 'layout', name: 'flow-shell', slot: 'flow-shell' },
  { group: 'layout', name: 'flow-configuration', slot: 'flow-shell' },
  { group: 'layout', name: 'stepper-story', slot: 'stepper' },
  { group: 'layout', name: 'clamped-content-story', slot: 'clamped-content' },
  { group: 'settings', name: 'settings-dialog', slot: 'dialog' },
  { group: 'settings', name: 'avatar-picker', slot: 'dialog' },
  { group: 'settings', name: 'key-value-editor', slot: 'key-value-editor' },
  {
    group: 'settings',
    name: 'key-value-bulk',
    slot: 'key-value-editor',
    story: 'key-value-editor',
    action: '批量编辑',
  },
  { group: 'settings', name: 'environment-locked', slot: 'dialog' },
  { group: 'settings', name: 'arguments-empty', slot: 'dialog' },
  { group: 'settings', name: 'settings-memory', slot: 'dialog' },
  { group: 'settings', name: 'settings-mcp', slot: 'dialog' },
  { group: 'settings', name: 'settings-skills', slot: 'dialog' },
  { group: 'settings', name: 'list-editor', slot: 'list-editor' },
  { group: 'documents', name: 'markdown-editor', slot: 'markdown-editor' },
  { group: 'documents', name: 'skill-file-editor', slot: 'markdown-editor' },
  { group: 'documents', name: 'code-editor', slot: 'code-editor' },
  { group: 'documents', name: 'file-tree', slot: 'file-tree-panel' },
  { group: 'documents', name: 'unsaved-bar', slot: 'unsaved-bar' },
] as const;

async function prepareCodeEditorScreenshot(page: Page, editor: Locator, theme: 'light' | 'dark') {
  await expect(editor).toHaveAttribute('data-state', 'ready');
  const line = editor.locator('.view-line').filter({ hasText: '按严重程度排序问题' }).first();
  const scrollbar = editor.locator('.editor-scrollable > .scrollbar.horizontal');
  await line.hover();
  await expect(scrollbar).toHaveCSS('opacity', '1');
  // The light baseline shows the scrollbar, while the dark baseline shows the idle editor.
  if (theme === 'dark') {
    await page.mouse.move(0, 0);
    await expect(scrollbar).toHaveCSS('opacity', '0');
  }
}

test.describe('agent controls visual baselines', () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  for (const theme of ['light', 'dark'] as const) {
    for (const control of controls) {
      const { group, name, slot } = control;
      test(`${name} in ${theme}`, async ({ page }) => {
        await openAgentUiStory(page, group, 'story' in control ? control.story : name, theme);
        if ('action' in control) {
          await page.getByRole('button', { name: control.action }).click();
          await page.getByRole('textbox', { name: '环境变量（.env）' }).waitFor();
          await page.getByRole('heading', { name: '环境变量' }).click();
        }
        const component = page.locator(`[data-slot="${slot}"]`);
        await expect(component).toBeVisible();
        if (slot === 'code-editor') {
          await prepareCodeEditorScreenshot(page, component, theme);
        }
        await expect(
          slot === 'markdown-editor' || slot === 'page-header'
            ? component.locator('..')
            : component,
        ).toHaveScreenshot(`agent-${name}-${theme}.png`, {
          caret: 'hide',
        });
      });
    }
  }
});
