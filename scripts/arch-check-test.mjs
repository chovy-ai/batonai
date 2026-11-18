import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';

const goDirectory = 'daemon/internal/archprobe';
const tsFile = 'packages/core/src/archprobe.ts';
const uiDirectory = 'packages/arch-ui-probe';
const uiInternalProbe = 'packages/ui/src/archprobe.ts';
const uiStyleProbe = 'packages/ui/src/archprobe.css';
const rendererProbe = 'apps/desktop/src/renderer/archprobe.tsx';
const rendererStyleProbe = 'apps/desktop/src/renderer/archprobe.css';
assert(
  [
    goDirectory,
    tsFile,
    uiDirectory,
    uiInternalProbe,
    uiStyleProbe,
    rendererProbe,
    rendererStyleProbe,
  ].every((path) => !existsSync(path)),
  'Probe paths must be unused',
);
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
  mkdirSync(uiDirectory);
  writeFileSync(
    `${uiDirectory}/package.json`,
    `${JSON.stringify(
      {
        name: '@batonai/arch-ui-probe',
        dependencies: {
          '@nextop-os/ui-system': '0.0.32',
          'aliased-icons': 'npm:lucide-react@1.75.0',
        },
      },
      null,
      2,
    )}\n`,
  );
  writeFileSync(
    `${uiDirectory}/probe.ts`,
    [
      "export { Search } from 'lucide-react';",
      "export { Button } from '../ui/src/components';",
      "export const upstream = () => import('shadcn');",
      "export const description = 'lucide-react';",
      '',
    ].join('\n'),
  );
  writeFileSync(`${uiDirectory}/probe.css`, '@import "shadcn/tailwind.css";\n');
  writeFileSync(
    uiInternalProbe,
    [
      "export { Button } from '@nextop-os/ui-system/components';",
      "export const invalidClasses = 'hover:bg-blue-500';",
      "export const invalidStyle = { color: 'rebeccapurple' };",
      "export const validStyle = { color: 'var(--baton-text-default)' };",
      "export const invalidRadius = 'rounded rounded-[6px] hover:rounded-2xl';",
      "export const invalidRadiusStyle = { borderRadius: '4px' };",
      "export const validRadius = 'rounded-lg md:rounded-xl rounded-t-md rounded-full';",
      '',
    ].join('\n'),
  );
  writeFileSync(
    uiStyleProbe,
    [
      '.custom {',
      '  background: #123456;',
      '  color: color-mix(in srgb, var(--baton-accent), transparent);',
      '}',
      '.shared {',
      '  background: var(--baton-surface-panel);',
      '  color: currentColor;',
      '}',
      '.radius {',
      '  border-radius: calc(var(--baton-radius-base) * 1.4);',
      '}',
      '.tier {',
      '  border-radius: var(--baton-radius-lg) var(--baton-radius-lg) 0 0;',
      '}',
      '',
    ].join('\n'),
  );
  writeFileSync(
    rendererProbe,
    "export const invalidOverride = { '--baton-control-height-md': '40px' };\n",
  );
  writeFileSync(
    rendererStyleProbe,
    '.custom {\n  --baton-control-height-md: 40px;\n  height: var(--baton-control-height-md);\n}\n',
  );
  const ts = spawnSync('pnpm', ['lint'], { encoding: 'utf8' });
  const lint = (ts.stdout + ts.stderr)
    .split('\n')
    .filter((line) => /arch.?ui.?probe|archprobe/.test(line))
    .join('\n');
  assert.notEqual(ts.status, 0, 'pnpm lint must reject a forbidden implementation import');
  assert.match(lint, /archprobe.*cross-module implementation import/);
  console.log('V3: pnpm lint rejects a forbidden TS implementation import.');
  assert.match(lint, /probe\.ts: use a public @batonai\/ui import/);
  assert.match(lint, /probe\.ts: UI library import belongs in packages\/ui: lucide-react/);
  assert.match(lint, /probe\.ts: UI library import belongs in packages\/ui: shadcn/);
  assert.match(
    lint,
    /probe\.css: UI library import belongs in packages\/ui: shadcn\/tailwind\.css/,
  );
  assert.match(
    lint,
    /probe\/package\.json: UI library dependency belongs in packages\/ui: lucide-react/,
  );
  assert.match(lint, /probe\/package\.json: excluded UI library dependency: @nextop-os\/ui-system/);
  assert.match(lint, /packages\/ui\/src\/archprobe\.ts: excluded UI library import:/);
  assert.match(lint, /archprobe\.ts: use a semantic UI color token: hover:bg-blue-500/);
  assert.match(lint, /archprobe\.ts: use a semantic UI color token: rebeccapurple/);
  assert.match(lint, /archprobe\.css: use a semantic UI color token: #123456/);
  assert.match(lint, /archprobe\.css: use a semantic UI color token: color-mix\(/);
  assert.doesNotMatch(lint, /use a semantic UI color token: (var\(|currentColor)/);
  assert.match(lint, /archprobe\.ts: use a shared radius tier: rounded$/m);
  assert.match(lint, /archprobe\.ts: use a shared radius tier: rounded-\[6px\]/);
  assert.match(lint, /archprobe\.ts: use a shared radius tier: hover:rounded-2xl/);
  assert.match(lint, /archprobe\.ts: use a shared radius tier: 4px/);
  assert.match(lint, /archprobe\.css: use a shared radius tier: calc\(/);
  assert.doesNotMatch(
    lint,
    /use a shared radius tier: (rounded-lg|md:rounded-xl|rounded-t-md|rounded-full|var\()/,
  );
  assert.match(
    lint,
    /renderer\/archprobe\.tsx: define shared tokens in packages\/ui\/src\/tokens\.css: --baton-control-height-md/,
  );
  assert.equal(
    (
      lint.match(
        /renderer\/archprobe\.css: define shared tokens in packages\/ui\/src\/tokens\.css: --baton-control-height-md/g,
      ) ?? []
    ).length,
    1,
    'Reading a shared token must remain valid',
  );
  assert.equal(
    (lint.match(/probe\.ts: UI library import belongs in packages\/ui: lucide-react/g) ?? [])
      .length,
    1,
  );
  console.log('pnpm lint enforces shared UI imports and rejects local token definitions.');

  writeFileSync(
    rendererProbe,
    [
      "import { Button } from '@batonai/ui/components';",
      'export const screen = <main><form><Button type="submit">Save</Button></form></main>;',
      '',
    ].join('\n'),
  );
  const lintRenderer = () =>
    spawnSync('pnpm', ['exec', 'biome', 'lint', rendererProbe], { encoding: 'utf8' });
  const sharedControl = lintRenderer();
  assert.equal(sharedControl.status, 0, sharedControl.stdout + sharedControl.stderr);
  writeFileSync(
    rendererProbe,
    'export const screen = <main><button type="button">Save</button><input /><textarea /><select /><dialog /></main>;\n',
  );
  const rawControls = lintRenderer();
  assert.notEqual(rawControls.status, 0, 'Biome must reject native controls in app JSX');
  assert.equal(
    (rawControls.stdout + rawControls.stderr).match(/Use a shared control from/g)?.length,
    5,
  );
  console.log('Biome accepts semantic layout with shared controls and rejects raw JSX controls.');
} finally {
  rmSync(goDirectory, { recursive: true, force: true });
  rmSync(tsFile, { force: true });
  rmSync(uiDirectory, { recursive: true, force: true });
  rmSync(uiInternalProbe, { force: true });
  rmSync(uiStyleProbe, { force: true });
  rmSync(rendererProbe, { force: true });
  rmSync(rendererStyleProbe, { force: true });
}
