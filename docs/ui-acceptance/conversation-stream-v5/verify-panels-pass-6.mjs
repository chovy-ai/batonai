const task = await taskSpace(3);
const page = task.page('p1');
const fs = await import('node:fs/promises');
const root =
  '/Users/chovy/.codex/worktrees/batonai-main-20261127-fresh/batonai/docs/ui-acceptance/conversation-stream-v5/verification';
const results = [];
async function shot(name, clip) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  const r = await page.cdp('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: true,
    ...(clip ? { clip: { ...clip, scale: 1 } } : {}),
  });
  await fs.writeFile(`${root}/pass-6-${name}.png`, Buffer.from(r.data, 'base64'));
}
for (const theme of ['light', 'dark']) {
  await page.goto(
    `http://127.0.0.1:6018/docs/ui-acceptance/conversation-stream-v5/native-preview.html?kind=image&theme=${theme}`,
  );
  await page.cdp('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await page.waitForSelector('img');
  await page.waitForFunction(() =>
    [...document.images].every((i) => i.complete && i.naturalWidth > 0),
  );
  await shot(`image-panel-${theme}`);
  await page.click('button[aria-label="Zoom image chart.svg"]');
  await page.waitForSelector('[role="dialog"]');
  await shot(`image-zoom-${theme}`);
  results.push({
    theme,
    case: 'image-preview-and-zoom',
    dialog: await page.evaluate(() =>
      document.querySelector('[role="dialog"]').getAttribute('aria-labelledby'),
    ),
  });
  await page.keyboard.press('Escape');
  await page.waitForSelector('[role="dialog"]', { state: 'detached' });
  for (const frame of ['side', 'question']) {
    await page.goto(
      `http://127.0.0.1:6018/docs/ui-acceptance/conversation-stream-v5/preview.html?frame=${frame}&theme=${theme}`,
    );
    await page.cdp('Emulation.setDeviceMetricsOverride', {
      width: 800,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await page.waitForSelector('main');
    if (frame === 'question') {
      await page.click('[role="radio"] >> nth=0');
    }
    const rect = await page.evaluate(() => {
      const r = document.querySelector('main').getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    });
    await shot(`${frame}-full-${theme}`, rect);
    results.push({ theme, case: `${frame}-full`, rect });
  }
}
await fs.writeFile(`${root}/pass-6-extra-panels.json`, JSON.stringify(results, null, 2));
process.stdout.write(`${JSON.stringify(results)}\n`);
