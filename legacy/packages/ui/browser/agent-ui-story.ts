import { expect, type Page } from '@playwright/test';

export async function openAgentUiStory(page: Page, group: string, story: string, theme = 'light') {
  await page.goto(
    `/iframe.html?id=components-agent-ui-${group}--${story}&viewMode=story&globals=theme:${theme}`,
  );
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
}
