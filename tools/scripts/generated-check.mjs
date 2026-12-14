// Re-runs a generator and fails when its committed output changes: `node tools/scripts/generated-check.mjs <wire|sqlc|proto>`.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const target = process.argv[2];
if (!['wire', 'sqlc', 'proto'].includes(target)) {
  throw new Error('Use node tools/scripts/generated-check.mjs <wire|sqlc|proto>');
}

function sqlcRoots() {
  return ['daemon', 'server']
    .filter((mod) => existsSync(`${mod}/sqlc.yaml`))
    .flatMap((mod) => {
      const config = readFileSync(`${mod}/sqlc.yaml`, 'utf8');
      return [...config.matchAll(/^\s*out:\s*(\S+)\s*$/gm)].map((match) => `${mod}/${match[1]}`);
    });
}

const outputs = {
  wire: { roots: ['daemon', 'server'], keep: (name) => name.endsWith('wire_gen.go'), make: 'wire' },
  sqlc: { roots: sqlcRoots(), keep: (name) => name.endsWith('.go'), make: 'sqlc' },
  proto: {
    roots: ['shared/gen', 'server/gen', 'frontend/packages/proto/src'],
    keep: (name) => /\.(go|ts)$/.test(name),
    make: 'gen',
  },
}[target];

function snapshot(dir) {
  if (!existsSync(dir)) {
    return [];
  }
  return readdirSync(dir, { recursive: true })
    .filter((name) => outputs.keep(name))
    .sort()
    .map((name) => [`${dir}/${name}`, readFileSync(`${dir}/${name}`, 'utf8')]);
}
const before = JSON.stringify(outputs.roots.flatMap(snapshot));
execFileSync('make', [outputs.make], { stdio: 'inherit' });
if (before !== JSON.stringify(outputs.roots.flatMap(snapshot))) {
  throw new Error(`make ${outputs.make} output was stale; review and commit generated files.`);
}
