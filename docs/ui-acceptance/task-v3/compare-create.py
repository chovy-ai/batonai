"""Supplementary creation-component crops, never a whole-scene registration.

The reference places both dialogs on one artboard. Product dialogs are centered
one at a time. These declared native bounds compare only each component; the raw
1440x900 scene comparison remains reported separately, without shifting pixels.
"""
import argparse
import json
import subprocess
import sys
from pathlib import Path
from PIL import Image

parser = argparse.ArgumentParser()
parser.add_argument('--round', type=int, required=True)
parser.add_argument('--output', type=Path, default=Path('/tmp/baton-task-v3'))
args = parser.parse_args()
here = Path(__file__).resolve().parent
results = []
for scene, expected, actual in [
    ('create', (405, 102, 672, 364), (405, 285, 672, 364)),
    ('create-agent', (453, 516, 576, 316), (453, 309, 576, 316)),
]:
    for theme in ['light', 'dark']:
        output = args.output / f'{scene}-local-round{args.round}-{theme}'
        output.mkdir(parents=True, exist_ok=True)
        for name, source, bounds in [
            ('reference', args.output / f'reference-create-{theme}.png', expected),
            ('actual', args.output / f'{scene}-round-{args.round}-{theme}.png', actual),
        ]:
            image = Image.open(source)
            if image.size != (1440, 900):
                raise ValueError(f'Unexpected native viewport {source}: {image.size}')
            x, y, w, h = bounds
            image.crop((x, y, x + w, y + h)).save(output / f'{name}.png')
        subprocess.run([sys.executable, str(here / 'compare.py'),
            str(output / 'reference.png'), str(output / 'actual.png'), str(output)],
            check=True, stdout=subprocess.DEVNULL)
        metrics = json.loads((output / 'metrics.json').read_text())
        results.append(dict(scene=scene, theme=theme, reference_bounds=expected,
            actual_bounds=actual, supplementary_component_comparison=True, **metrics))
        print(scene, theme, f"{metrics['aa_changed_ratio'] * 100:.4f}%", flush=True)
(args.output / f'create-local-metrics-round-{args.round}.json').write_text(
    json.dumps(results, ensure_ascii=False, indent=2) + '\n')
