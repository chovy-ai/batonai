"""Compare real isolated modules at declared source coordinates, without registration.

The raw comment includes the reaction area removed at the user's request. The
separate common-content region is supplementary, never a replacement raw score.
"""
import argparse
import json
import subprocess
import sys
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument('--round', type=int, required=True)
parser.add_argument('--output', type=Path, default=Path('/tmp/baton-task-v3'))
args = parser.parse_args()
here = Path(__file__).resolve().parent
regions = [
    ('subissues', [340, 208, 720, 132]),
    ('comment', [340, 412, 720, 87]),
    ('comment-common', [340, 412, 720, 59]),
    ('reply', [340, 506, 720, 224]),
]
results = []
for name, rect in regions:
    for theme in ['light', 'dark']:
        output = args.output / f'isolated-diff-{args.round}-{name}-{theme}'
        subprocess.run([
            sys.executable, str(here / 'compare.py'),
            str(args.output / f'reference-detail-{theme}.png'),
            str(args.output / f'isolated-{name.split("-")[0]}-round-{args.round}-{theme}.png'),
            str(output), '--rect', *map(str, rect),
        ], check=True, stdout=subprocess.DEVNULL)
        metrics = json.loads((output / 'metrics.json').read_text())
        results.append(dict(name=name, theme=theme, **metrics))
        print(name, theme, f"{metrics['aa_changed_ratio'] * 100:.4f}%", flush=True)
(args.output / f'isolated-metrics-round-{args.round}.json').write_text(
    json.dumps(results, ensure_ascii=False, indent=2) + '\n')
