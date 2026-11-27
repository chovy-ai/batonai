const task = await taskSpace(3);
const page = task.page('p1');
const fs = await import('node:fs/promises');
const root =
  '/Users/chovy/.codex/worktrees/batonai-main-20261127-fresh/batonai/docs/ui-acceptance/conversation-stream-v5/verification';
async function shot(name) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
  const r = await page.cdp('Page.captureScreenshot', { format: 'png' });
  await fs.writeFile(`${root}/pass-6-${name}.png`, Buffer.from(r.data, 'base64'));
}
await page.goto(
  'http://127.0.0.1:6018/docs/ui-acceptance/conversation-stream-v5/preview.html?frame=assembled&theme=light&application=1',
);
await page.cdp('Emulation.setDeviceMetricsOverride', {
  width: 1440,
  height: 900,
  deviceScaleFactor: 1,
  mobile: false,
});
await page.waitForSelector('textarea');
await page.click('button:has-text("Changes")');
await page.waitForSelector('[role="tabpanel"][data-state="active"]');
await page.click('[role="tab"] >> nth=0');
await page.waitForSelector('[role="tabpanel"][data-state="active"]');
await shot('changes-filled');
await page.click('[role="tab"] >> nth=1');
await page.waitForFunction(() =>
  document
    .querySelector('[role="tabpanel"][data-state="active"]')
    ?.textContent.includes('design.md'),
);
await shot('files-filled');
await page.click('[role="tab"] >> nth=2');
await page.waitForFunction(() =>
  document
    .querySelector('[role="tabpanel"][data-state="active"]')
    ?.textContent.includes('Use semantic tokens'),
);
await shot('preview-filled');
const results = [];
for (const theme of ['light', 'dark']) {
  for (const width of [1440, 960, 390]) {
    for (const target of ['storybook', 'application']) {
      const url =
        target === 'storybook'
          ? `http://127.0.0.1:6017/iframe.html?id=components-conversationstreamv5--panels&viewMode=story&globals=theme:${theme}`
          : `http://127.0.0.1:6018/docs/ui-acceptance/conversation-stream-v5/preview.html?frame=assembled&theme=${theme}&application=1`;
      await page.goto(url);
      await page.cdp('Emulation.setDeviceMetricsOverride', {
        width,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await page.waitForSelector(
        target === 'storybook' ? '[data-slot="conversation-tool-details"]' : 'textarea',
      );
      if (target === 'application') {
        await page.evaluate(() => {
          const vp = document.querySelector('[data-radix-scroll-area-viewport]');
          const turn = document.querySelector('[data-item-id="t1"]');
          vp.scrollTop = turn.offsetTop - 4;
        });
      }
      await shot(`${target}-${theme}-${width}`);
      results.push({
        target,
        theme,
        width,
        ...(await page.evaluate(() => ({
          viewport: innerWidth,
          scrollWidth: document.documentElement.scrollWidth,
          bodyWidth: document.body.scrollWidth,
          inputs: [...document.querySelectorAll('textarea')].map((el) => ({
            x: el.getBoundingClientRect().x,
            width: el.getBoundingClientRect().width,
            outline: getComputedStyle(el).outline,
          })),
        }))),
      });
    }
  }
}
await fs.writeFile(`${root}/pass-6-responsive.json`, JSON.stringify(results, null, 2));
process.stdout.write(`${JSON.stringify(results)}\n`);

if (results.some((r) => r.scrollWidth > r.width || r.bodyWidth > r.width)) {
  throw new Error('Responsive overflow detected');
}
