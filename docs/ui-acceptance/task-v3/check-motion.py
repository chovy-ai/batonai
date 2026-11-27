"""Measure native Chromium transitions and reduced motion through ego-browser."""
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
config = dict(vars(args), output=str(args.output.resolve()))
script = 'const config = ' + json.dumps(config) + ';\n' + r'''
const page = (await taskSpace(config.space)).page('p1');
const fs = await import('node:fs/promises');
const assert = (await import('node:assert/strict')).default;
const result = {round: config.round};
const media = async value => {
  await page.cdp('Emulation.setDeviceMetricsOverride', {
    width: 1440, height: 900, deviceScaleFactor: 1, mobile: false,
  });
  await page.cdp('Emulation.setEmulatedMedia', {
    features: [{name: 'prefers-reduced-motion', value}],
  });
  await page.evaluate(async () => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
};
const open = async (scene, selector) => {
  await page.goto(`http://127.0.0.1:${config.port}/docs/ui-acceptance/task-v3/preview.html?scene=${scene}&theme=light`);
  await page.waitForSelector(selector);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(document.getAnimations()
      .filter(a => a.effect.getTiming().iterations !== Infinity)
      .map(a => a.finished.catch(() => {})));
  });
};
await media('no-preference');
await open('create', '[data-slot="dialog"]');
result.before = await page.evaluate(() => {
  window.acceptanceDialog = document.querySelector('[data-slot="dialog"]');
  return window.acceptanceDialog.getBoundingClientRect().toJSON();
});
result.morph = await page.evaluate(async () => {
  [...document.querySelectorAll('button')].find(e => e.textContent === 'Switch to Agent').click();
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const dialog = document.querySelector('[data-slot="dialog"]');
  const transitions = dialog.getAnimations().map(a => ({
    property: a.transitionProperty, duration: a.effect.getTiming().duration,
  }));
  const sameNode = dialog === window.acceptanceDialog;
  await Promise.all(dialog.getAnimations().map(a => a.finished.catch(() => {})));
  return {sameNode, transitions, after: dialog.getBoundingClientRect().toJSON()};
});
assert.equal(result.before.width, 672);
assert.equal(result.morph.sameNode, true);
assert.equal(result.morph.after.width, 576);
assert.equal(result.morph.after.height, 316);
assert.deepEqual(result.morph.transitions.map(t => t.property).sort(), ['height', 'width']);
assert.ok(result.morph.transitions.every(t => t.duration === 220));
await media('reduce');
result.reduced = await page.evaluate(async () => {
  [...document.querySelectorAll('button')].find(e => e.textContent === 'Switch to Manual').click();
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const dialog = document.querySelector('[data-slot="dialog"]');
  return {sameNode: dialog === window.acceptanceDialog,
    animations: dialog.getAnimations({subtree: true}).length,
    width: dialog.getBoundingClientRect().width};
});
assert.deepEqual(result.reduced, {sameNode: true, animations: 0, width: 672});
await media('no-preference');
await open('peek', '[data-slot="kanban-preview-panel"]');
result.peekBefore = await page.evaluate(() => {
  const p = document.querySelector('[data-slot="kanban-preview-panel"]');
  return {label: p.getAttribute('aria-label'), rect: p.getBoundingClientRect().toJSON(),
    duration: getComputedStyle(p).animationDuration};
});
await page.keyboard.press('j');
await page.waitForSelector('[aria-label="Preview BAT-143"]');
result.peekAfter = await page.evaluate(() => {
  const p = document.querySelector('[data-slot="kanban-preview-panel"]');
  return {label: p.getAttribute('aria-label'), rect: p.getBoundingClientRect().toJSON()};
});
assert.equal(result.peekBefore.duration, '0.2s');
assert.equal(result.peekBefore.rect.width, 520);
assert.deepEqual(result.peekBefore.rect, result.peekAfter.rect);
await media('reduce');
result.reducedPeek = await page.evaluate(() => ({
  media: matchMedia('(prefers-reduced-motion: reduce)').matches,
  animations: document.querySelector('[data-slot="kanban-preview-panel"]').getAnimations({subtree: true}).length,
  details: document.querySelector('[data-slot="kanban-preview-panel"]').getAnimations({subtree: true})
    .map(a => ({name: a.animationName, property: a.transitionProperty, state: a.playState,
      duration: a.effect.getTiming().duration, target: a.effect.target.outerHTML.slice(0,500)})),
}));
console.log('Reduced Peek:', result.reducedPeek);
assert.equal(result.reducedPeek.media, true);
assert.equal(result.reducedPeek.animations, 0);
await media('no-preference');
await page.keyboard.press('Escape');
result.exitingBeforeReduce = await page.evaluate(() =>
  document.querySelector('[data-slot="motion-presence"][data-motion="peek"]')?.getAttribute('data-state'));
await media('reduce');
result.exitingAfterReduce = await page.evaluate(() => ({
  present: !!document.querySelector('[data-slot="kanban-preview-panel"]'),
}));
assert.equal(result.exitingBeforeReduce, 'closed');
assert.equal(result.exitingAfterReduce.present, false);
await media('no-preference');
await open('detail', '[data-slot="task-comment-card"]');
result.execution = await page.evaluate(() => ({
  ambient: document.getAnimations().filter(a => a.effect.getTiming().iterations === Infinity)
    .map(a => ({duration: a.effect.getTiming().duration, name: a.animationName})),
  turnLabels: [...document.querySelectorAll('[data-slot="thread-minimap"] button')]
    .map(e => e.getAttribute('aria-label')).filter(s => s?.startsWith('Turn #')),
}));
assert.ok(result.execution.ambient.some(a => a.name === 'baton-ambient' && a.duration === 1400));
assert.ok(result.execution.turnLabels.includes('Turn #3'));
await fs.writeFile(`${config.output}/motion-checks-${config.round}.json`, JSON.stringify(result, null, 2) + '\n');
console.log(result);
'''
subprocess.run(['ego-browser', 'nodejs'], input=script, text=True, check=True)
