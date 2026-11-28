import { expect, test } from '@playwright/test';

test('loads native video metadata without autoplay and displays malformed media errors', async ({
  page,
}) => {
  await page.goto('/iframe.html?id=conversation-video-preview--playable&viewMode=story');
  const video = page.locator('video');
  await expect
    .poll(() => video.evaluate((node: HTMLVideoElement) => node.readyState))
    .toBeGreaterThanOrEqual(1);
  const metadata = await video.evaluate((node: HTMLVideoElement) => ({
    duration: node.duration,
    paused: node.paused,
    controls: node.controls,
  }));
  expect(metadata.duration).toBeGreaterThan(1);
  expect(metadata.paused).toBe(true);
  expect(metadata.controls).toBe(true);
  await page.goto('/iframe.html?id=conversation-video-preview--unavailable&viewMode=story');
  await expect(page.getByRole('alert')).toBeVisible();
});
