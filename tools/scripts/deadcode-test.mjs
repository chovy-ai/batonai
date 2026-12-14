import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseConfig } from './deadcode/config.mjs';
import { fallowConfig, mergePasses } from './deadcode/fallow.mjs';
import { goFindings, parseDeadcode, parseTestImports } from './deadcode/go.mjs';

// Fixture tests for the dead-code checker's pure parts. The tool runs themselves are covered
// by `pnpm deadcode` against the repo.

const root = mkdtempSync(join(tmpdir(), 'batonai-deadcode-test-'));
const tests = [];
const test = (name, run) => tests.push({ name, run });

for (const dir of ['infra/a', 'gen', 'pkg/ui', 'stories', 'proto']) {
  mkdirSync(join(root, dir), { recursive: true });
}
writeFileSync(join(root, 'pkg/ui/package.json'), JSON.stringify({ name: '@x/ui' }));
writeFileSync(join(root, 'proto/buf.yaml'), 'plugins:\n  - local: protoc-gen-es\n');
writeFileSync(join(root, 'Makefile'), 'check:\n\tnode scripts/check.mjs\n');

const validYaml = `
mode: report
exempt:
  infra: [infra/a, pkg/ui]
  unreleased: []
  example: []
  generated: [gen]
devEntries:
  - path: stories
    reason: Storybook loads them.
dependencies:
  - name: "@bufbuild/protoc-gen-es"
    usedBy: proto/buf.yaml
    mentions: protoc-gen-es
`;

test('parses a valid config', () => {
  const config = parseConfig(validYaml, root);
  assert.equal(config.mode, 'report');
  assert.deepEqual(config.exempt, [
    { path: 'infra/a', category: 'infra' },
    { path: 'pkg/ui', category: 'infra' },
    { path: 'gen', category: 'generated' },
  ]);
  assert.deepEqual(config.devEntries, ['stories']);
  assert.deepEqual(config.dependencies, ['@bufbuild/protoc-gen-es']);
});

test('reports every config problem at once', () => {
  const yaml = `
mode: strict
extra: 1
exempt:
  infra: [missing, ./infra/a, infra/a/]
  unreleased: [{ path: gen }]
  vendor: []
dependencies:
  - name: x
    usedBy: proto/buf.yaml
`;
  assert.throws(
    () => parseConfig(yaml, root),
    (error) => {
      for (const expected of [
        'Unknown key "extra"',
        'mode must be',
        'unknown category "vendor"',
        'directory "missing" does not exist',
        '"./infra/a" must be a repo-relative directory',
        '"infra/a/" must be a repo-relative directory',
        'exempt.unreleased: "gen" needs a reason',
        'no longer mentions "x"',
      ]) {
        assert.ok(error.message.includes(expected), `missing "${expected}" in\n${error.message}`);
      }
      return true;
    },
  );
});

test('rejects overlapping exemptions', () => {
  const yaml = 'mode: report\nexempt:\n  infra: [infra]\n  example: [infra/a]\n';
  mkdirSync(join(root, 'infra'), { recursive: true });
  assert.throws(() => parseConfig(yaml, root), /"infra\/a" is already covered by "infra"/);
});

test('builds the fallow config from deadcode.yaml', () => {
  const generated = fallowConfig(parseConfig(validYaml, root), root);
  assert.deepEqual(generated.entry, ['scripts/check.mjs', 'infra/a/**', 'stories/**']);
  assert.deepEqual(generated.publicPackages, ['@x/ui']);
  assert.deepEqual(generated.ignoreFindings, ['gen/**']);
  assert.deepEqual(generated.ignoreDependencies, ['@bufbuild/protoc-gen-es']);
  assert.deepEqual(generated.production.ignore, ['**/test-support/**', 'stories/**']);
});

test('labels fallow findings by pass', () => {
  const finding = (file) => ({ kind: 'unused-file', file, line: 0, name: '' });
  const merged = mergePasses(
    [finding('a.ts'), finding('b.ts')],
    [finding('b.ts'), finding('c.ts')],
  );
  const messages = Object.fromEntries(merged.map((item) => [item.file, item.message]));
  assert.match(messages['a.ts'], /^Only tests use this/);
  assert.match(messages['b.ts'], /^Nothing uses this\. Remove it\.$/);
  assert.match(messages['c.ts'], /not even tests/);
});

test('parses deadcode JSON relative to the root', () => {
  const output = JSON.stringify([
    {
      Path: 'm/p',
      Funcs: [
        { Name: 'F', Position: { File: join(root, 'p/f.go'), Line: 3, Col: 6 }, Generated: false },
      ],
    },
  ]);
  const [func] = parseDeadcode(root, output).values();
  assert.deepEqual(
    { file: func.file, dir: func.dir, line: func.line, pkg: func.pkg },
    { file: 'p/f.go', dir: 'p', line: 3, pkg: 'm/p' },
  );
  assert.equal(parseDeadcode(root, '').size, 0);
});

test('counts only test variants as test-support importers', () => {
  const output = [
    'm/a\tm/storetest', // production build of a: not a test import
    'm/b [m/b.test]\tfmt,m/tickettest [m/b.test]',
    'm/storetest [m/storetest.test]\tm/storetest', // its own test
    'm/c.test\tm/infotest',
  ].join('\n');
  assert.deepEqual([...parseTestImports(output)].sort(), ['m/infotest', 'm/tickettest']);
});

// One build that compiles a.go and test-support helpers, used by the goFindings cases.
function build({ name = 'default', dead = [], deadInTests = [], linked = [], testImports = [] }) {
  const func = (spec) => {
    const [pkg, file, fn, generated = false] = spec;
    const key = `${file}:1:1:${fn}`;
    return [
      key,
      { key, pkg, name: fn, file, dir: file.slice(0, file.lastIndexOf('/')), line: 1, generated },
    ];
  };
  return {
    name,
    packages: [
      { importPath: 'm/cmd', name: 'main', dir: 'cmd', files: new Set(['cmd/main.go']) },
      { importPath: 'm/a', name: 'a', dir: 'a', files: new Set(['a/a.go']) },
      {
        importPath: 'm/dev',
        name: 'dev',
        dir: 'dev',
        files: new Set(name === 'dev' ? ['dev/d.go'] : []),
      },
      { importPath: 'm/astest', name: 'astest', dir: 'astest', files: new Set(['astest/h.go']) },
      { importPath: 'm/gen', name: 'gen', dir: 'gen', files: new Set(['gen/g.go']) },
    ],
    linked: new Set(['m/cmd', ...linked]),
    dead: new Map(dead.map(func)),
    deadInTests: new Map(deadInTests.map(func)),
    testImports: new Set(testImports),
  };
}
const goConfig = { exempt: [{ path: 'gen', category: 'generated' }] };
const kinds = (findings) => findings.map((item) => `${item.kind} ${item.name}`).sort();

test('reports a Go function only when every build that compiles it finds it dead', () => {
  const findings = goFindings(goConfig, [
    build({
      dead: [
        ['m/a', 'a/a.go', 'Both'],
        ['m/a', 'a/a.go', 'DefaultOnly'],
      ],
      linked: ['m/a', 'm/gen'],
      testImports: ['m/astest'],
    }),
    build({
      name: 'dev',
      dead: [
        ['m/a', 'a/a.go', 'Both'],
        ['m/dev', 'dev/d.go', 'DevFile'],
      ],
      linked: ['m/a', 'm/dev', 'm/gen'],
    }),
  ]);
  assert.deepEqual(kinds(findings), ['unreachable-func Both', 'unreachable-func DevFile']);
});

test('judges Go test support by tests and skips generated helpers', () => {
  const findings = goFindings(goConfig, [
    build({
      dead: [['m/astest', 'astest/h.go', 'Helper']],
      deadInTests: [
        ['m/astest', 'astest/h.go', 'Unused'],
        ['m/astest', 'astest/h.go', 'Recorder', true],
      ],
      linked: ['m/a', 'm/gen'],
      testImports: ['m/astest'],
    }),
  ]);
  assert.deepEqual(kinds(findings), ['unused-test-helper Unused']);
});

test('reports Go package linkage problems', () => {
  const findings = goFindings(goConfig, [build({ linked: ['m/astest'] })]);
  assert.deepEqual(kinds(findings), ['test-support-linked m/astest', 'unlinked-package m/a']);
  const unused = goFindings(goConfig, [build({ linked: ['m/a'] })]);
  assert.deepEqual(kinds(unused), ['unused-test-support m/astest']);
});

test('reports linked test support even when it is exempt', () => {
  const config = { exempt: [{ path: 'astest', category: 'generated' }] };
  const findings = goFindings(config, [build({ linked: ['m/a', 'm/gen', 'm/astest'] })]);
  assert.deepEqual(kinds(findings), ['test-support-linked m/astest']);
});

let failed = 0;
try {
  for (const { name, run } of tests) {
    try {
      run();
      console.log(`ok   ${name}`);
    } catch (error) {
      failed++;
      console.error(`FAIL ${name}\n${error.stack}`);
    }
  }
} finally {
  rmSync(root, { recursive: true, force: true });
}
if (failed) {
  process.exitCode = 1;
} else {
  console.log(`Dead-code checker tests passed (${tests.length}).`);
}
