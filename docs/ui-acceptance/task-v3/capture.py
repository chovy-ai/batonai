"""Capture real Chromium through ego-browser, without launching another browser.

Use an agent-owned task space for this ongoing acceptance task. Screenshots keep
native viewport pixels and DPR 1; this script never scales or aligns an image.
"""
import argparse
import json
import subprocess
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument('--space', type=int, required=True)
parser.add_argument('--round', type=int, required=True)
parser.add_argument('--port', type=int, default=6328)
parser.add_argument('--width', type=int, default=1440)
parser.add_argument('--height', type=int, default=900)
parser.add_argument('--output', type=Path, default=Path('/tmp/baton-task-v3'))
parser.add_argument('--reference', action='store_true')
args = parser.parse_args()
args.output.mkdir(parents=True, exist_ok=True)
config = dict(vars(args), output=str(args.output.resolve()))
script = 'const config = ' + json.dumps(config) + ';\n' + r'''
const task = await taskSpace(config.space);
const page = task.page('p1');
const fs = await import('node:fs/promises');
const base = `http://127.0.0.1:${config.port}/docs/ui-acceptance/task-v3/`;
const geometry = [];
const ready = async (width, height) => {
  await page.cdp('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor: 1, mobile: false,
  });
  await page.cdp('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });
  await page.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    await Promise.all(document.getAnimations()
      .filter(a => a.effect.getTiming().iterations !== Infinity)
      .map(a => a.finished.catch(() => {})));
  });
};
if (config.reference) {
  await page.goto(`${base}reference.html`);
  await page.waitForSelector('body[data-ready="true"]');
  await ready(2944, 5320);
  await page.screenshot({ path: `${config.output}/reference-native.png` });
}
for (const theme of ['light', 'dark']) {
  for (const scene of ['board', 'peek', 'detail', 'project', 'create', 'component']) {
    const file = scene === 'component' ? 'component-preview.html' : 'preview.html';
    await page.goto(`${base}${file}?scene=${scene}&theme=${theme}`);
    await page.waitForSelector({
      board: '[data-slot="kanban-column"]',
      peek: '[data-slot="task-comment-card"]',
      detail: '[data-slot="task-comment-card"]',
      project: 'button[aria-label="Remove directory"]',
      create: '[data-slot="dialog"]',
      component: '[data-slot="pull-request-panel"]',
    }[scene]);
    await ready(config.width, config.height);
    const suffix = config.width === 1440 && config.height === 900
      ? '' : `-${config.width}x${config.height}`;
    const path = name => `${config.output}/${name}-round-${config.round}-${theme}${suffix}.png`;
    await page.screenshot({ path: path(scene) });
    geometry.push({ scene, theme, viewport: [config.width, config.height],
      elements: await page.evaluate(() => [...document.querySelectorAll(
        '[data-slot="page-header"],[data-slot="kanban-preview-panel"],'
        + '[data-slot="dialog"],[data-slot="selection-bar"] section,'
        + '[data-slot="task-comment-card"],[data-slot="pull-request-panel"],'
        + '[data-slot="detail-inspector"],[data-slot="detail-body"],'
        + '[data-slot="kanban-column"],[data-slot="message-composer"],'
        + '[data-slot="thread-minimap"],[data-slot="kanban-card"] h3'
      )].map(element => ({ slot: element.getAttribute('data-slot'),
        rect: element.getBoundingClientRect().toJSON(),
        font: getComputedStyle(element).fontSize }))),
      typography: await page.evaluate(() => [...document.querySelectorAll('body *')]
        .filter(e => e.children.length === 0 && e.textContent.trim() && e.getBoundingClientRect().width > 0)
        .map(e => ({text: e.textContent.slice(0, 80), font: getComputedStyle(e).fontSize}))
        .filter(e => parseFloat(e.font) < 11)),
      documentWidth: await page.evaluate(() => document.documentElement.scrollWidth),
    });
    if (scene === 'detail') {
      await page.hover('#subissues-142 li:nth-child(2)');
      await page.screenshot({ path: path('subissue') });
      await page.hover('[data-slot="task-comment-card"]');
      await page.screenshot({ path: path('comment') });
    }
    if (scene === 'create') {
      await page.click('button:text-is("Switch to Agent")');
      await ready(config.width, config.height);
      await page.screenshot({ path: path('create-agent') });
    }
    console.log(`Captured ${scene} ${theme} ${config.width}×${config.height}`);
  }
}
await fs.writeFile(`${config.output}/geometry-round-${config.round}-${config.width}x${config.height}.json`,
  JSON.stringify(geometry, null, 2) + '\n');
'''
subprocess.run(['ego-browser', 'nodejs'], input=script, text=True, check=True)
if args.reference:
    from PIL import Image
    source = Image.open(args.output / 'reference-native.png')
    if source.size != (2944, 5320):
        raise ValueError(f'Unexpected reference dimensions: {source.size}')
    for index, scene in enumerate(['board', 'peek', 'detail', 'project', 'create']):
        for theme, x in [('light', 24), ('dark', 1480)]:
            y = 164 + 964 * index
            source.crop((x, y, x + 1440, y + 900)).save(
                args.output / f'reference-{scene}-{theme}.png')
