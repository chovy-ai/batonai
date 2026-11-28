import fs from 'node:fs/promises';
import path from 'node:path';
import { readTypography } from './read-typography.mjs';
import { selectText } from './selection-capture.mjs';

/** Capture native CSS pixels. Crops are fixed source coordinates, never image registration. */
export async function capture({
  page,
  referencePage,
  baseUrl,
  output,
  frames,
  themes = ['light', 'dark'],
}) {
  for (const target of [page, referencePage]) {
    await target.cdp('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Singapore' });
    await target.cdp('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }],
    });
  }
  await page.cdp('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await referencePage.cdp('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  const results = [];
  for (const theme of themes) {
    for (const frame of frames) {
      results.push(await captureFrame({ page, referencePage, baseUrl, output, theme, frame }));
      await fs.writeFile(path.join(output, 'captures.json'), JSON.stringify(results, null, 2));
    }
  }
  return results;
}

async function captureFrame({ page, referencePage, baseUrl, output, theme, frame }) {
  const directory = path.join(output, theme, frame.id);
  await fs.mkdir(directory, { recursive: true });
  await page.goto(
    `${baseUrl}/docs/ui-acceptance/conversation-v26/preview.html?frame=${frame.scene ?? frame.id}&theme=${theme}`,
  );
  await page.waitForSelector(frame.ready ?? '[data-slot="app-shell"]');
  await page.evaluate(async () => {
    await document.fonts.ready;
    const style = document.createElement('style');
    style.textContent =
      '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}';
    document.head.append(style);
  });
  await performActions(page, frame.actions ?? []);
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  if (!frame.actions?.some((a) => a.kind === 'hover')) {
    await page.mouse.move(1439, 899);
  }
  const actual = frame.selector
    ? await page.evaluate((selector) => {
        const e = document.querySelector(selector);
        if (!e) {
          throw new Error(`Missing capture target: ${selector}`);
        }
        return e.getBoundingClientRect().toJSON();
      }, frame.selector)
    : frame.actual;
  const viewport = await page.evaluate(() => ({
    width: innerWidth,
    height: innerHeight,
    dpr: devicePixelRatio,
  }));
  if (viewport.width !== 1440 || viewport.height !== 900 || viewport.dpr !== 1) {
    throw new Error(`Unexpected native viewport: ${JSON.stringify(viewport)}`);
  }
  if (
    Math.abs(actual.width - frame.width) > 0.01 ||
    Math.abs(actual.height - frame.height) > 0.01
  ) {
    return {
      id: frame.id,
      theme,
      expected: [frame.width, frame.height],
      actual,
      status: 'size-mismatch',
    };
  }
  const image = await page.cdp('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: true,
    clip: { x: actual.x, y: actual.y, width: frame.width, height: frame.height, scale: 1 },
  });
  await fs.writeFile(path.join(directory, 'actual.png'), Buffer.from(image.data, 'base64'));
  const referenceUrl = new URL(`/docs/布局/${frame.source}`, baseUrl).href;
  if ((await referencePage.url()) !== referenceUrl) {
    await referencePage.goto(referenceUrl);
    await referencePage.evaluate(async () => {
      await document.fonts.ready;
    });
  }
  const reference = await referencePage.cdp('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: true,
    clip: {
      x: frame.x + (theme === 'dark' ? (frame.themeOffset ?? 1504) : 0),
      y: frame.y,
      width: frame.width,
      height: frame.height,
      scale: 1,
    },
  });
  await fs.writeFile(path.join(directory, 'reference.png'), Buffer.from(reference.data, 'base64'));
  const actualText = await textBounds(page, actual);
  const referenceText = await textBounds(
    referencePage,
    {
      x: frame.x + (theme === 'dark' ? (frame.themeOffset ?? 1504) : 0),
      y: frame.y,
      width: frame.width,
      height: frame.height,
    },
    true,
  );
  await fs.writeFile(
    path.join(directory, 'texts.json'),
    JSON.stringify({ actual: actualText, reference: referenceText }, null, 2),
  );
  const geometry = await page.evaluate(() =>
    [...document.querySelectorAll('[data-slot],input,textarea,[contenteditable]')].map((e) => {
      const style = getComputedStyle(e);
      return {
        slot: e.getAttribute('data-slot'),
        rect: e.getBoundingClientRect().toJSON(),
        font: style.font,
        color: style.color,
        background: style.backgroundColor,
        outline: style.outlineStyle,
      };
    }),
  );
  await fs.writeFile(path.join(directory, 'geometry.json'), JSON.stringify(geometry, null, 2));
  await fs.writeFile(
    path.join(directory, 'typography.json'),
    JSON.stringify(await page.evaluate(readTypography), null, 2),
  );
  return { id: frame.id, theme, directory, viewport, status: 'captured' };
}

async function textBounds(page, clip, svg = false) {
  return page.evaluate(
    ({ clip, svg }) => {
      const nodes = [];
      if (svg) {
        nodes.push(...document.querySelectorAll('text'));
      } else {
        const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        while (walk.nextNode()) {
          if (walk.currentNode.textContent.trim()) {
            nodes.push(walk.currentNode);
          }
        }
      }
      return nodes.flatMap((node) => {
        const range = document.createRange();
        range.selectNodeContents(node);
        const b = svg ? node.getBoundingClientRect() : range.getBoundingClientRect();
        if (
          !b.width ||
          !b.height ||
          b.x < clip.x ||
          b.y < clip.y ||
          b.right > clip.x + clip.width ||
          b.bottom > clip.y + clip.height
        ) {
          return [];
        }
        const style = getComputedStyle(svg ? node : node.parentElement);
        return [
          {
            text: node.textContent,
            x: b.x - clip.x,
            y: b.y - clip.y,
            width: b.width,
            height: b.height,
            font: style.font,
            color: style.color,
          },
        ];
      });
    },
    { clip, svg },
  );
}

export async function performActions(page, actions) {
  for (const action of actions) {
    if (action.kind === 'select-text') {
      await selectText(page, action.selector, action.value);
    }
    if (action.kind === 'click') {
      await page.click(action.selector);
    }
    if (action.kind === 'focus') {
      await page.focus(action.selector);
    }
    if (action.kind === 'dblclick') {
      await page.dblclick(action.selector);
    }
    if (action.kind === 'hover') {
      await page.hover(action.selector);
    }
    if (action.kind === 'key') {
      await page.keyboard.press(action.key);
    }
    if (action.kind === 'wheel') {
      const bounds = await page.evaluate(
        (selector) => document.querySelector(selector).getBoundingClientRect().toJSON(),
        action.selector,
      );
      await page.cdp('Input.dispatchMouseEvent', {
        type: 'mouseWheel',
        x: bounds.x + bounds.width / 2,
        y: bounds.y + bounds.height / 2,
        deltaX: 0,
        deltaY: action.deltaY,
      });
      await page.waitForFunction(
        (selector) => document.querySelector(selector).scrollTop > 0,
        action.selector,
      );
    }
    if (action.kind === 'fill') {
      await page.fill(action.selector, action.value);
    }
  }
}
