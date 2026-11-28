"""Compare declared native regions in the original, unmodified SVG coordinates.

User-requested reaction removal is intentionally visible in these diffs. No
region is shifted to compensate for changed content or missing backend data.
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
records = json.loads((here / 'regions.json').read_text())
results = []
for record in records:
    for theme in ['light', 'dark']:
        scene = record['scene']
        actual = record.get('actual', scene)
        output = args.output / f"diff-round-{args.round}-{record['name']}-{theme}"
        subprocess.run([
            sys.executable, str(here / 'compare.py'),
            str(args.output / f'reference-{scene}-{theme}.png'),
            str(args.output / f'{actual}-round-{args.round}-{theme}.png'),
            str(output), '--rect', *map(str, record['rect']),
        ], check=True, stdout=subprocess.DEVNULL)
        metrics = json.loads((output / 'metrics.json').read_text())
        results.append(dict(record, theme=theme, **metrics))
        print(record['module'], record['name'], theme,
              f"{metrics['aa_changed_ratio'] * 100:.4f}%", flush=True)
(args.output / f'module-metrics-round-{args.round}.json').write_text(
    json.dumps(results, ensure_ascii=False, indent=2) + '\n')
