import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';

function snapshot(dir) {
  return readdirSync(dir, { recursive: true })
    .filter((name) => name.endsWith('wire_gen.go'))
    .map((name) => [name, readFileSync(`${dir}/${name}`, 'utf8')]);
}
const before = JSON.stringify(['daemon', 'server'].flatMap(snapshot));
execFileSync('make', ['wire'], { stdio: 'inherit' });
if (before !== JSON.stringify(['daemon', 'server'].flatMap(snapshot))) {
  throw new Error('Wire output was stale; review and commit generated files.');
}
