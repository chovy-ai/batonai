import fs from 'node:fs/promises';
import path from 'node:path';
import { performActions } from './capture.mjs';

// Picker v2 specifies the empty behavior in a preview, not a complete native dialog crop.
// Verify the real dialog in every desktop viewport without inventing an SVG reference.
export const additionalPanelCases = [
  {
    id: 'picker-empty',
    ready: '[data-slot=command-dialog]',
    selector: '[data-slot=command-dialog]',
  },
];

/** Checks native viewport bounds and typography; no SVG is invented for unspecified content states. */
export async function checkPanels({ page, baseUrl, output, cases, viewports }) {
  const results = [];
  await fs.mkdir(output, { recursive: true });
  for (const viewport of viewports) {
    for (const theme of ['light', 'dark']) {
      for (const frame of cases) {
        const result = await checkPanel({ page, baseUrl, output, viewport, theme, frame });
        results.push(result);
        await fs.writeFile(path.join(output, 'geometry.json'), JSON.stringify(results, null, 2));
      }
    }
  }
  return results;
}

async function checkPanel({ page, baseUrl, output, viewport, theme, frame }) {
  const [width, height] = viewport;
  await page.cdp('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await page.goto(
    `${baseUrl}/docs/ui-acceptance/conversation-v26/preview.html?frame=${frame.scene ?? frame.id}&theme=${theme}`,
  );
  await page.waitForSelector(frame.ready);
  await page.evaluate(async () => {
    await document.fonts.ready;
    const style = document.createElement('style');
    style.textContent =
      '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}';
    document.head.append(style);
  });
  await performActions(page, frame.actions ?? []);
  const geometry = await page.evaluate((selector) => {
    const node = document.querySelector(selector);
    if (!node) {
      throw new Error(`Missing panel ${selector}`);
    }
    const rect = node.getBoundingClientRect().toJSON();
    return {
      viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio },
      rect,
      overflow: rect.x < 0 || rect.y < 0 || rect.right > innerWidth || rect.bottom > innerHeight,
      inputs: [...node.querySelectorAll('input,textarea,[contenteditable]')].map((input) => ({
        outline: getComputedStyle(input).outlineStyle,
        fontSize: getComputedStyle(input).fontSize,
      })),
      text: node.textContent,
    };
  }, frame.selector);
  if (
    geometry.viewport.width !== width ||
    geometry.viewport.height !== height ||
    geometry.viewport.dpr !== 1
  ) {
    throw new Error(`Viewport changed during ${frame.id}`);
  }
  const file = `${frame.id}-${theme}-${width}x${height}.png`;
  await page.screenshot({ path: path.join(output, file) });
  return { id: frame.id, theme, ...geometry, file };
}
