"""No resizing, registration, or tolerant masking. Strict + pixelmatch evidence."""
import importlib.util
import json
import sys
from pathlib import Path
from PIL import Image
from pixelmatch.contrib.PIL import pixelmatch

root = Path(sys.argv[1])
skill_path = Path.home() / '.codex/skills/ui-screenshot-compare/scripts/compare_ui.py'
spec = importlib.util.spec_from_file_location('compare_ui', skill_path)
skill = importlib.util.module_from_spec(spec)
spec.loader.exec_module(skill)
results = []
for case in json.loads((root / 'captures.json').read_text()):
    if case['status'] != 'captured':
        results.append(case)
        continue
    folder = Path(case['directory'])
    expected = Image.open(folder / 'reference.png').convert('RGBA')
    actual = Image.open(folder / 'actual.png').convert('RGBA')
    if actual.size != expected.size:
        raise ValueError(f'Size mismatch: {folder}')
    args = skill.build_parser().parse_args([
        str(folder / 'reference.png'), str(folder / 'actual.png'),
        '--output', str(folder / 'strict'), '--pixel-threshold', '0', '--max-regions', '8',
    ])
    report = skill.analyze(args)
    diff = Image.new('RGBA', expected.size)
    changed = pixelmatch(expected, actual, diff, threshold=0.1, includeAA=False)
    diff.save(folder / 'pixelmatch.png')
    result = {**case, 'strict': report['metrics'], 'pixelmatch_changed': changed,
              'pixelmatch_ratio': changed / (actual.width * actual.height),
              'threshold': 0.1, 'includeAA': False}
    results.append(result)
    print(f"{case['theme']} {case['id']}: strict={report['metrics']['changed_pixel_ratio']:.4%}, pixelmatch={result['pixelmatch_ratio']:.4%}")
(root / 'metrics.json').write_text(json.dumps(results, indent=2))
