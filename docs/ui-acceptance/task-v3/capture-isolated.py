"""Capture standalone real modules at their declared native artboard origin."""
import argparse
import json
import subprocess
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument('--space', type=int, required=True)
parser.add_argument('--round', type=int, required=True)
parser.add_argument('--output', type=Path, default=Path('/tmp/baton-task-v3'))
args = parser.parse_args()
config = dict(vars(args), output=str(args.output.resolve()))
script = 'const config = ' + json.dumps(config) + ';\n' + r'''
const p = (await taskSpace(config.space)).page('p1');
for (const theme of ['light', 'dark']) {
  for (const name of ['subissues', 'comment', 'reply']) {
    await p.goto(`http://127.0.0.1:6328/docs/ui-acceptance/task-v3/module-preview.html?module=${name}&theme=${theme}`);
    await p.cdp('Emulation.setDeviceMetricsOverride', { width:1440, height:900, deviceScaleFactor:1, mobile:false });
    await p.cdp('Emulation.setEmulatedMedia', { features:[{name:'prefers-reduced-motion',value:'reduce'}] });
    await p.waitForSelector(`[data-module="${name}"]`);
    if (name === 'subissues') await p.hover('#subissues-142 li:nth-child(2)');
    if (name === 'comment') await p.hover('[data-slot="task-comment-card"]');
    if (name === 'reply') await p.waitForSelector('button:has-text("Checking SQLite migration")');
    await p.evaluate(async () => {
      await document.fonts.ready;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      await Promise.all(document.getAnimations().filter(a => a.effect.getTiming().iterations !== Infinity).map(a => a.finished.catch(() => {})));
    });
    await p.screenshot({path:`${config.output}/isolated-${name}-round-${config.round}-${theme}.png`});
    console.log(name, theme);
  }
}
'''
subprocess.run(['ego-browser', 'nodejs'], input=script, text=True, check=True)
