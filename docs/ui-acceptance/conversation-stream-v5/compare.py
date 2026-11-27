"""Fixed native-resolution reference frames; strict skill report plus pixelmatch AA evidence."""
import concurrent.futures
import importlib.util
import json
import sys
from pathlib import Path
from PIL import Image
from pixelmatch.contrib.PIL import pixelmatch

ROOT = Path(__file__).resolve().parent
ROUND = sys.argv[1]
spec = importlib.util.spec_from_file_location('compare_ui', '/Users/chovy/.codex/skills/ui-screenshot-compare/scripts/compare_ui.py')
skill = importlib.util.module_from_spec(spec)
spec.loader.exec_module(skill)
frames = json.loads((ROOT / ROUND / 'frames.json').read_text())
reference = Image.open(ROOT / 'reference/design.png').convert('RGBA')

def compare(entry):
    theme, frame = entry
    folder = ROOT / ROUND / theme / frame['id']
    x = frame['x'] + (1344 if theme == 'dark' else 0)
    y = frame['y']
    expected = reference.crop((x, y, x + frame['width'], y + frame['height']))
    refpath = ROOT / 'reference' / f"{theme}-{frame['id']}.png"
    expected.save(refpath)
    actual = Image.open(folder / 'actual.png').convert('RGBA')
    if expected.size != actual.size:
        raise ValueError(f"Size mismatch: {theme}/{frame['id']}")
    args = skill.build_parser().parse_args([str(refpath), str(folder / 'actual.png'), '--output', str(folder / 'strict'), '--pixel-threshold', '0', '--max-regions', '5'])
    report = skill.analyze(args)
    diff = Image.new('RGBA', expected.size)
    count = pixelmatch(expected, actual, diff, threshold=0.1, includeAA=False)
    diff.save(folder / 'anti-alias-diff.png')
    result = {'module': frame['module'], 'frame': frame['id'], 'theme': theme, 'strict': report['metrics'], 'aa_changed_pixels': count, 'aa_changed_ratio': count / (frame['width'] * frame['height']), 'aa_threshold': 0.1, 'includeAA': False, 'suggested_verdict': report['suggested_verdict']}
    (folder / 'metrics.json').write_text(json.dumps(result, indent=2))
    return result

with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
    results = list(pool.map(compare, [(theme, frame) for theme in ['light', 'dark'] for frame in frames]))
(ROOT / ROUND / 'summary.json').write_text(json.dumps(results, indent=2))
for result in results:
    print(f"{result['theme']:5} {result['frame']:16} strict similarity={result['strict']['pixel_similarity']:.4f} SSIM={result['strict']['ssim']:.4f} AA diff={result['aa_changed_ratio']:.2%}")
