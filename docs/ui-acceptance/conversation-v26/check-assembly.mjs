import fs from 'node:fs/promises';
import path from 'node:path';

/** Native desktop geometry checks use the production detail, transcript, queue and inspector. */
export async function checkAssembly({ page, baseUrl, output }) {
  await fs.mkdir(output, { recursive: true });
  const results = [];
  for (const [width, height] of [
    [1440, 900],
    [1728, 1117],
    [2560, 1440],
  ]) {
    await page.cdp('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
    });
    for (const theme of ['light', 'dark']) {
      for (const scene of [
        'welcome',
        'assembly-active',
        'assembly-three-pane',
        'assembly-queue-inspector',
        'assembly-delegated',
      ]) {
        await page.goto(
          `${baseUrl}/docs/ui-acceptance/conversation-v26/preview.html?frame=${scene}&theme=${theme}`,
        );
        await page.waitForSelector(
          '[data-slot=message-composer],[data-slot=conversation-subagent-bar]',
        );
        await page.evaluate(async () => {
          await document.fonts.ready;
          const style = document.createElement('style');
          style.textContent =
            '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}';
          document.head.append(style);
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        });
        const geometry = await page.evaluate(() => {
          const rect = (selector) => {
            const node = document.querySelector(selector);
            return node?.getBoundingClientRect().toJSON();
          };
          const visible = [
            ...document.querySelectorAll(
              '[data-slot=conversation-floating-panel],[data-slot=detail-inspector]',
            ),
          ]
            .filter((e) => e.getBoundingClientRect().width > 0)
            .map((e) => ({
              slot: e.getAttribute('data-slot'),
              rect: e.getBoundingClientRect().toJSON(),
            }));
          const main = rect('[data-slot=conversation-main-column]');
          const composer =
            rect('[data-slot=message-composer-input-group]') ??
            rect('[data-slot=conversation-subagent-bar]');
          const style = (selector, property) => {
            const element = document.querySelector(selector);
            return element ? getComputedStyle(element)[property] : undefined;
          };
          const centerError = (main, composer) => {
            if (!main || !composer) {
              return undefined;
            }
            return Math.abs((main.left + main.right - composer.left - composer.right) / 2);
          };
          return {
            viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio },
            main,
            composer,
            composerSurface: rect('[data-slot=message-composer-surface]'),
            composerToolbar: rect('[data-slot=message-composer-toolbar]'),
            modelControl: rect('[data-slot=composer-model-trigger]'),
            usageControl: rect('[data-slot=composer-usage-trigger]'),
            panels: visible,
            queue: rect('[data-item-id=queued-messages]'),
            bodyFont: style('[data-slot=conversation-markdown]', 'fontSize'),
            inputFont: style('[data-slot=composer-input]', 'fontSize'),
            inputOutline: style('[data-slot=composer-input]', 'outlineStyle'),
            pageOverflow: document.documentElement.scrollWidth > innerWidth,
            centerError: centerError(main, composer),
            overlap: main ? visible.some(({ rect: r }) => r.left < main.right - 0.5) : false,
          };
        });
        if (
          (scene === 'assembly-queue-inspector' || scene === 'assembly-delegated') &&
          (geometry.composerSurface?.height !== 112 ||
            geometry.composerToolbar?.height !== 46 ||
            !(geometry.modelControl?.width > 0) ||
            !(geometry.usageControl?.width > 0))
        ) {
          throw new Error(`Running empty composer lost its v6 toolbar: ${scene} ${theme} ${width}`);
        }
        const file = `${width}x${height}-${theme}-${scene}.png`;
        const screenshot = await page.cdp('Page.captureScreenshot', {
          format: 'png',
          captureBeyondViewport: false,
          clip: { x: 0, y: 0, width, height, scale: 1 },
        });
        await fs.writeFile(path.join(output, file), Buffer.from(screenshot.data, 'base64'));
        results.push({ scene, theme, file, ...geometry });
      }
    }
  }
  await fs.writeFile(path.join(output, 'geometry.json'), JSON.stringify(results, null, 2));
  return results;
}
