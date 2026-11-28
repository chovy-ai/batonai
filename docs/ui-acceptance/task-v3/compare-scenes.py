"""Second-pass scene comparison at identical native viewport coordinates."""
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
results = []
for scene in ['board', 'peek', 'detail', 'project', 'create']:
    for theme in ['light', 'dark']:
        output = args.output / f'diff-scene-{args.round}-{scene}-{theme}'
        subprocess.run([
            sys.executable, str(here / 'compare.py'),
            str(args.output / f'reference-{scene}-{theme}.png'),
            str(args.output / f'{scene}-round-{args.round}-{theme}.png'),
            str(output),
        ], check=True, stdout=subprocess.DEVNULL)
        metrics = json.loads((output / 'metrics.json').read_text())
        results.append(dict(scene=scene, theme=theme, **metrics))
        print(scene, theme, f"{metrics['aa_changed_ratio'] * 100:.4f}%", flush=True)
(args.output / f'scene-metrics-round-{args.round}.json').write_text(
    json.dumps(results, ensure_ascii=False, indent=2) + '\n')
