"""Compare native Chromium frames; never resize, align, or mask candidates."""
import argparse
import importlib.util
import json
from pathlib import Path
from PIL import Image
from pixelmatch.contrib.PIL import pixelmatch

parser = argparse.ArgumentParser()
parser.add_argument('reference', type=Path)
parser.add_argument('actual', type=Path)
parser.add_argument('output', type=Path)
parser.add_argument('--rect', type=int, nargs=4)
args = parser.parse_args()
expected = Image.open(args.reference).convert('RGBA')
actual = Image.open(args.actual).convert('RGBA')
if expected.size != actual.size:
    raise ValueError(f'Size mismatch: {expected.size} != {actual.size}')
if args.rect:
    x,y,w,h=args.rect
    box=(x,y,x+w,y+h)
    expected=expected.crop(box)
    actual=actual.crop(box)
args.output.mkdir(parents=True,exist_ok=True)
expected.save(args.output/'reference.png')
actual.save(args.output/'actual.png')
spec=importlib.util.spec_from_file_location('compare_ui',Path.home()/'.codex/skills/ui-screenshot-compare/scripts/compare_ui.py')
skill=importlib.util.module_from_spec(spec)
spec.loader.exec_module(skill)
report=skill.analyze(skill.build_parser().parse_args([str(args.output/'reference.png'),str(args.output/'actual.png'),'--output',str(args.output/'strict'),'--pixel-threshold','0','--max-regions','10']))
diff=Image.new('RGBA',expected.size)
count=pixelmatch(expected,actual,diff,threshold=0.1,includeAA=False)
diff.save(args.output/'pixelmatch.png')
result={'strict':report['metrics'],'aa_changed_pixels':count,'aa_changed_ratio':count/(expected.width*expected.height),'verdict':report['suggested_verdict'],'rect':args.rect,'no_resize_or_registration':True}
(args.output/'metrics.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps(result))
