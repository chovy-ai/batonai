import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';

const goDirectory = 'daemon/internal/archprobe';
const tsFile = 'packages/core/src/archprobe.ts';
assert(!existsSync(goDirectory) && !existsSync(tsFile), 'Probe paths must be unused');
try {
  mkdirSync(goDirectory);
  writeFileSync(
    `${goDirectory}/probe.go`,
    'package archprobe\nimport "github.com/chovy-ai/batonai/daemon/internal/info/infoimpl"\nvar _ = infoimpl.New\n',
  );
  const go = spawnSync('make', ['lint'], { encoding: 'utf8' });
  assert.notEqual(go.status, 0, 'make lint must reject a forbidden implementation import');
  assert.match(go.stdout + go.stderr, /archprobe.*implementation import/);
  console.log('V2: make lint rejects a forbidden Go implementation import.');
  rmSync(goDirectory, { recursive: true });
  writeFileSync(
    tsFile,
    "import { DaemonClient } from './daemon-client/daemon-client';\nexport type Probe = DaemonClient;\n",
  );
  const ts = spawnSync('pnpm', ['lint'], { encoding: 'utf8' });
  assert.notEqual(ts.status, 0, 'pnpm lint must reject a forbidden implementation import');
  assert.match(ts.stdout + ts.stderr, /archprobe.*cross-module implementation import/);
  console.log('V3: pnpm lint rejects a forbidden TS implementation import.');
} finally {
  rmSync(goDirectory, { recursive: true, force: true });
  rmSync(tsFile, { force: true });
}
