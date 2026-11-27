"""Verify both creation modes in native Chromium at every desktop viewport."""
import argparse
import json
import subprocess
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument('--space', type=int, required=True)
parser.add_argument('--round', type=int, required=True)
parser.add_argument('--port', type=int, default=6328)
parser.add_argument('--output', type=Path, default=Path('/tmp/baton-task-v3'))
args = parser.parse_args()
args.output.mkdir(parents=True, exist_ok=True)
config = dict(vars(args), output=str(args.output.resolve()))
script = 'const config = ' + json.dumps(config) + ';\n' + r'''
const page = (await taskSpace(config.space)).page('p1');
const fs = await import('node:fs/promises');
const rows = [];
for (const [width, height] of [[1440, 900], [1728, 1117], [2560, 1440]]) {
  for (const theme of ['light', 'dark']) {
    await page.goto(`http://127.0.0.1:${config.port}/docs/ui-acceptance/task-v3/preview.html?scene=create&theme=${theme}`);
    await page.waitForSelector('[data-slot="dialog"]');
    await page.cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await page.cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    for (const mode of ['manual', 'agent']) {
      if (mode === 'agent') await page.click('button:text-is("Switch to Agent")');
      await page.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        await Promise.all(document.getAnimations().filter(a => a.effect.getTiming().iterations !== Infinity)
          .map(a => a.finished.catch(() => {})));
      });
      const geometry = await page.evaluate(() => {
        const dialog = document.querySelector('[data-slot="dialog"]');
        const label = [...dialog.querySelectorAll('span')].find(e => e.textContent === 'Created by');
        const labelRange = label && document.createRange();
        labelRange?.selectNodeContents(label);
        return { dialog: dialog.getBoundingClientRect().toJSON(),
          actorLabel: label && { rect: label.getBoundingClientRect().toJSON(),
            lineRects: [...labelRange.getClientRects()].map(r => r.toJSON()),
            fontSize: getComputedStyle(label).fontSize },
          actorPicker: dialog.querySelector('[aria-label="Assignee"]')?.getBoundingClientRect().toJSON(),
          documentWidth: document.documentElement.scrollWidth };
      });
      rows.push({ viewport: [width, height], theme, mode, ...geometry });
      const suffix = width === 1440 ? '' : `-${width}x${height}`;
      const scene = mode === 'manual' ? 'create' : 'create-agent';
      await page.screenshot({ path: `${config.output}/${scene}-round-${config.round}-${theme}${suffix}.png` });
    }
  }
}
await fs.writeFile(`${config.output}/create-geometry-round-${config.round}.json`, JSON.stringify(rows, null, 2) + '\n');
console.log(rows.map(r => ({viewport:r.viewport, theme:r.theme, mode:r.mode,
  width:r.dialog.width, height:r.dialog.height, labelLines:r.actorLabel?.lineRects.length})));
'''
subprocess.run(['ego-browser', 'nodejs'], input=script, text=True, check=True)
