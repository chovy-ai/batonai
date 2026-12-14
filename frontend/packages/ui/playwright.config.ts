import { defineConfig } from '@playwright/test';

const origin = 'http://127.0.0.1:6016';

export default defineConfig({
  testDir: './browser',
  outputDir: './out/visual-test-results',
  snapshotPathTemplate: '{testDir}/baselines/{projectName}/{platform}/{arg}{ext}',
  updateSnapshots: 'none',
  expect: {
    toHaveScreenshot: { animations: 'disabled', threshold: 0, maxDiffPixels: 0 },
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  use: {
    baseURL: origin,
    deviceScaleFactor: 1,
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
    reducedMotion: 'reduce',
  },
  webServer: {
    command: 'pnpm storybook --exact-port --port 6016',
    url: `${origin}/index.json`,
    timeout: 120_000,
  },
});
