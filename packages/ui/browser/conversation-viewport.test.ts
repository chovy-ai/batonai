import { expect, type Locator, test } from '@playwright/test';

const story = '/iframe.html?id=components-conversation-viewport--dynamic-history&viewMode=story';
const marker = '[data-item-id="turn-24"] p';

function offset(viewport: Locator, selector = marker) {
  return viewport.evaluate((element, selector) => {
    const target = element.querySelector(selector);
    return target ? target.getBoundingClientRect().top - element.getBoundingClientRect().top : null;
  }, selector);
}

async function readFromMarker(viewport: Locator) {
  await viewport.evaluate((element, selector) => {
    const target = element.querySelector(selector);
    if (!target) {
      throw new Error('Reading marker was not rendered');
    }
    element.scrollTop +=
      target.getBoundingClientRect().top - element.getBoundingClientRect().top - 8;
  }, marker);
  await expect.poll(() => offset(viewport)).toBeCloseTo(8, 0);
}

test('keeps a reading row through prepend, virtualization and a session remount', async ({
  page,
}) => {
  await page.goto(story);
  const viewport = page.getByRole('region', { name: 'Conversation timeline' });
  await readFromMarker(viewport);
  await page.getByRole('button', { name: 'Load earlier turns' }).click();
  await expect(viewport.locator('[data-virtualized]')).toHaveAttribute('data-virtualized', 'true');
  await expect.poll(() => offset(viewport)).toBeCloseTo(8, 0);
  const switchConversation = page.getByRole('button', { name: 'Switch conversation' });
  await switchConversation.click();
  await expect(viewport).toContainText('other-turn');
  await switchConversation.click();
  await expect.poll(() => offset(viewport)).toBeCloseTo(8, 0);
});

test('stabilizes delayed media and the tool trigger without moving input focus', async ({
  page,
}) => {
  await page.goto(story);
  const viewport = page.getByRole('region', { name: 'Conversation timeline' });
  await readFromMarker(viewport);
  await page.getByRole('button', { name: 'Load earlier turns' }).click();
  await expect.poll(() => offset(viewport)).toBeCloseTo(8, 0);
  const draft = page.getByRole('textbox', { name: 'Draft' });
  await draft.focus();
  await page
    .getByRole('button', { name: 'Load image' })
    .evaluate((button: HTMLButtonElement) => button.click());
  const image = viewport.getByRole('img', { name: 'Timeline fixture' });
  await expect
    .poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth))
    .toBeGreaterThan(0);
  await expect
    .poll(async () => Math.abs(((await offset(viewport)) ?? Infinity) - 8))
    .toBeLessThanOrEqual(1);
  await expect(draft).toBeFocused();
  const tool = viewport.getByRole('button', { name: 'Fixture tool' });
  await tool.scrollIntoViewIfNeeded();
  const before = await tool.evaluate((element) => element.getBoundingClientRect().top);
  await tool.click();
  await expect(tool).toHaveAttribute('aria-expanded', 'true');
  await expect(viewport.getByText(/Tool output/)).toBeVisible();
  await expect
    .poll(async () =>
      Math.abs((await tool.evaluate((element) => element.getBoundingClientRect().top)) - before),
    )
    .toBeLessThanOrEqual(1);
});
