// Run with: ego-browser nodejs < docs/ui-acceptance/conversation-stream-v5/capture.mjs
// Update round only at a completed implementation boundary; never overwrite an earlier round.
const round = 'pass-6-round-3';
const root = '/Users/chovy/.codex/worktrees/batonai-main-20261127-fresh/batonai';
const fs = await import('node:fs/promises');
const directory = `${root}/docs/ui-acceptance/conversation-stream-v5`;
const frames = JSON.parse(await fs.readFile(`${directory}/frames.json`, 'utf8'));
await fs.mkdir(`${directory}/${round}`, { recursive: true });
await fs.writeFile(`${directory}/${round}/frames.json`, `${JSON.stringify(frames, null, 2)}\n`);
const task = await taskSpace(3);
const page = task.page('p1');
for (const theme of ['light', 'dark']) {
  for (const frame of [
    ...frames.filter((frame) => frame.id !== 'assembled'),
    ...frames.filter((frame) => frame.id === 'assembled'),
  ]) {
    const output = `${directory}/${round}/${theme}/${frame.id}`;
    await fs.mkdir(output, { recursive: true });
    await page.goto(
      `http://127.0.0.1:6018/docs/ui-acceptance/conversation-stream-v5/preview.html?frame=${frame.id}&theme=${theme}`,
    );
    await page.cdp('Emulation.setDeviceMetricsOverride', {
      width: Math.max(800, frame.width),
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await page.waitForSelector(`[data-frame="${frame.id}"]`);
    if (frame.id === 'menu') {
      await page.click('button');
      await page.hover('[role="menuitem"] >> nth=0');
    }
    if (frame.id === 'directory') {
      await page.waitForSelector('[cmdk-item]');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowDown');
    }
    if (frame.id === 'delegation') {
      await page.hover('[data-slot="conversation-delegation-card"] >> nth=0');
    } else {
      await page.mouse.move(790, 890);
    }
    if (['thinking-expanded', 'command-expanded', 'mcp'].includes(frame.id)) {
      await page.click('[data-appearance="log-entry"]');
    }
    if (['file-expanded', 'changes'].includes(frame.id)) {
      await page.click('button[aria-expanded]');
    }
    if (frame.id === 'queue') {
      await page.hover('li >> nth=0');
    }
    if (frame.id === 'header') {
      await page.hover('button[aria-label="Main conversation GUI alignment"]');
    }
    if (frame.id === 'question') {
      await page.click('[role="radio"] >> nth=0');
    }
    if (frame.id === 'multi-question') {
      await page.click('[data-option="pnpm lint & typecheck"]');
      await page.waitForSelector('[data-option="pnpm lint & typecheck"][aria-checked="true"]');
      await page.click('[data-option="pnpm test:boundaries"]');
      await page.waitForSelector('[data-option="pnpm test:boundaries"][aria-checked="true"]');
    }
    if (frame.id === 'secret-question') {
      await page.fill('input[type="password"]', 'abcdefghijklmnopqrstuvwx');
    }
    if (!['delegation', 'queue', 'header', 'menu'].includes(frame.id)) {
      await page.mouse.move(790, 890);
    }
    if (frame.id === 'menu') {
      await page.hover('[role="menuitem"] >> nth=0');
    }
    if (frame.id === 'assembled') {
      await page.evaluate(() => {
        const viewport = document.querySelector('[data-radix-scroll-area-viewport]');
        const turn = document.querySelector('[data-item-id="t1"]');
        viewport.scrollTop = turn.offsetTop - 4;
      });
      await page.hover('[data-slot="conversation-turn-rail"] [data-locate-turn="t1"]');
    }
    if (frame.id === 'reply') {
      await page.evaluate(() => {
        const walker = document.createTreeWalker(
          document.querySelector('main'),
          NodeFilter.SHOW_TEXT,
        );
        let node = walker.nextNode();
        while (node) {
          const offset = node.textContent.indexOf('subtle surface contrast');
          if (offset >= 0) {
            const range = document.createRange();
            range.setStart(node, offset);
            range.setEnd(node, offset + 23);
            window.getSelection().removeAllRanges();
            window.getSelection().addRange(range);
            document.dispatchEvent(new Event('selectionchange'));
            break;
          }
          node = walker.nextNode();
        }
      });
    }
    if (frame.id === 'image-ready') {
      await page.waitForFunction(() =>
        [...document.querySelectorAll('img')].every(
          (image) => image.complete && image.naturalWidth > 0,
        ),
      );
    }
    const dom = await page.evaluate(async () => {
      await document.fonts.ready;
      const style = document.createElement('style');
      style.textContent =
        '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}';
      document.head.append(style);
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return [
        ...document.querySelectorAll(
          'main,main *,[role=menu],[role=menu] *,[data-slot=command-dialog],[data-slot=command-dialog] *',
        ),
      ].map((element) => {
        const r = element.getBoundingClientRect();
        const s = getComputedStyle(element);
        return {
          tag: element.tagName,
          slot: element.getAttribute('data-slot'),
          text: element.textContent?.slice(0, 180),
          checked: element.getAttribute('aria-checked'),
          active: element.getAttribute('data-active'),
          class: element.className,
          rect: { x: r.x, y: r.y, width: r.width, height: r.height },
          font: s.font,
          color: s.color,
          background: s.backgroundColor,
          shadow: s.boxShadow,
          overflow: s.overflow,
        };
      });
    });
    await fs.writeFile(`${output}/dom.json`, `${JSON.stringify(dom, null, 2)}\n`);
    const origin = frame.selector
      ? await page.evaluate((selector) => {
          const rect = document.querySelector(selector).getBoundingClientRect();
          return { x: rect.x, y: rect.y };
        }, frame.selector)
      : { x: 0, y: 0 };
    const capture = await page.cdp('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: true,
      clip: { ...origin, width: frame.width, height: frame.height, scale: 1 },
    });
    await fs.writeFile(`${output}/actual.png`, Buffer.from(capture.data, 'base64'));
    process.stdout.write(`${round} ${theme} ${frame.id}: ${dom.length} DOM nodes\n`);
  }
}
