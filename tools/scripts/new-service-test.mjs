import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const cwd = mkdtempSync(join(tmpdir(), 'batonai-scaffold-'));
const run = (command, args, options = {}) =>
  execFileSync(command, args, { cwd, encoding: 'utf8', stdio: 'pipe', ...options });

try {
  const files = execFileSync(
    'git',
    ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    {
      encoding: 'utf8',
    },
  );
  for (const file of new Set(files.split('\0').filter(Boolean))) {
    if (!existsSync(file)) {
      continue;
    }
    const target = join(cwd, file);
    mkdirSync(dirname(target), { recursive: true });
    if (lstatSync(file).isSymbolicLink()) {
      symlinkSync(readlinkSync(file), target);
    } else {
      copyFileSync(file, target);
    }
  }
  run('pnpm', ['install', '--offline', '--frozen-lockfile', '--ignore-scripts']);

  const flags = [
    'feature:sample-status',
    'sample-session',
    '--model',
    '--manager',
    'sample-connection,sample-subscription',
  ];
  const feature = 'frontend/packages/features/sample-status';
  const directory = `${feature}/src/sample-session`;
  const dryFeature = run('pnpm', ['new:feature', 'sample-status', '--dry-run']);
  assert.match(dryFeature, /sample-status-panel\.tsx/);
  assert.doesNotMatch(dryFeature, /\.css/);
  assert.ok(!existsSync(join(cwd, feature)));
  run('pnpm', ['new:feature', 'sample-status']);
  const registration = join(cwd, feature, 'src/register.ts');
  const before = readFileSync(registration, 'utf8');
  const dryRun = run('pnpm', ['new:service', ...flags, '--dry-run']);
  assert.match(dryRun, /sample-session-model\.ts/);
  assert.ok(!existsSync(join(cwd, directory)));
  assert.equal(readFileSync(registration, 'utf8'), before);
  run('pnpm', ['new:service', ...flags]);
  run('pnpm', ['new:service', 'main', 'sample-clock', '--manager', 'sample-tick']);
  run('pnpm', ['new:service', 'renderer', 'sample-view', '--model']);
  run('pnpm', ['new:service', 'infra', 'sample-transport']);
  run('pnpm', ['new:service', 'data-service', 'sample-report', '--manager', 'sample-source']);
  const duplicate = spawnSync('pnpm', ['new:service', ...flags], { cwd, encoding: 'utf8' });
  assert.notEqual(duplicate.status, 0);
  assert.match(duplicate.stderr, /Module already exists/);

  const contracts = [
    `${directory}/contract/sample-session.interface.ts`,
    `${feature}/src/sample-status/contract/sample-status.interface.ts`,
    'frontend/packages/infra/src/sample-transport/contract/sample-transport.interface.ts',
    'frontend/packages/data-service/src/sample-report-data/contract/sample-report-data.interface.ts',
    'frontend/apps/desktop/src/main/services/sample-clock/contract/sample-clock.interface.ts',
    'frontend/apps/desktop/src/renderer/sample-view/contract/sample-view.interface.ts',
  ];
  const unfinished = spawnSync('node', ['tools/scripts/arch-check.mjs'], {
    cwd,
    encoding: 'utf8',
  });
  assert.notEqual(unfinished.status, 0);
  assert.match(unfinished.stderr, /TS-DOC-01/);
  for (const file of contracts) {
    const contract = join(cwd, file);
    writeFileSync(
      contract,
      readFileSync(contract, 'utf8').replace(
        'TODO(new:service) Describe inputs, outputs, errors, concurrency and side effects.',
        'Provides the scaffold test fixture for the composition root.',
      ),
    );
  }
  run('make', ['gen-index']);
  run('pnpm', ['lint']);
  run('pnpm', ['typecheck']);
  run('pnpm', [
    'test',
    '--filter=@batonai/feature-sample-status',
    '--filter=@batonai/infra',
    '--filter=@batonai/data-service',
    '--filter=@batonai/desktop',
  ]);
  const violation = `${feature}/src/sample-status/internal/strict-mode.test.ts`;
  writeFileSync(
    join(cwd, violation),
    `import { it } from 'vitest';
import { SampleStatusModel } from './sample-status-model';

it('reports actions outside the owner', () => {
  const model = new SampleStatusModel();
  model.ready = true;
});
`,
  );
  const strict = spawnSync(
    'pnpm',
    ['--filter=@batonai/feature-sample-status', 'exec', 'vitest', 'run', 'strict-mode.test.ts'],
    {
      cwd,
      encoding: 'utf8',
    },
  );
  assert.notEqual(strict.status, 0);
  assert.match(strict.stdout + strict.stderr, /MobX strict-mode warnings/);
  console.log(
    'Scaffold output passes lint, typecheck and tests across frontend layers, main and renderer.',
  );
} catch (error) {
  if (error.stdout) {
    console.error(error.stdout);
  }
  if (error.stderr) {
    console.error(error.stderr);
  }
  throw error;
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
