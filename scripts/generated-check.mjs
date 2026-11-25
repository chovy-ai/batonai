import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';

const sqlc = process.argv[2] === 'sqlc';
const target = sqlc ? 'sqlc' : 'wire';

function sqlcRoots() {
  const config = readFileSync('daemon/sqlc.yaml', 'utf8');
  return [...config.matchAll(/^\s*out:\s*(\S+)\s*$/gm)].map((match) => `daemon/${match[1]}`);
}

const roots = sqlc ? sqlcRoots() : ['daemon', 'server'];

function snapshot(dir) {
  return readdirSync(dir, { recursive: true })
    .filter((name) => name.endsWith(sqlc ? '.go' : 'wire_gen.go'))
    .sort()
    .map((name) => [name, readFileSync(`${dir}/${name}`, 'utf8')]);
}
const before = JSON.stringify(roots.flatMap(snapshot));
execFileSync('make', [target], { stdio: 'inherit' });
if (before !== JSON.stringify(roots.flatMap(snapshot))) {
  throw new Error(`${target} output was stale; review and commit generated files.`);
}
