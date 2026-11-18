import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { checkGoImport } from './arch/go-imports.mjs';
import { checkLintSuppressions } from './arch/lint-suppressions.mjs';
import { checkTypeScript } from './arch/ts-conventions.mjs';
import { domainFiles } from './arch/typescript-files.mjs';
import { checkUi } from './arch/ui-boundaries.mjs';

const cwd = process.cwd();
const fixtures = resolve('scripts/arch/fixtures');
const scratch = mkdtempSync(join(tmpdir(), 'batonai-boundaries-'));
const configPath = join(scratch, 'biome.json');
const config = JSON.parse(readFileSync('biome.json', 'utf8'));
for (const plugin of config.plugins) {
  plugin.path = resolve(plugin.path);
}
config.linter.rules = { preset: 'none' };
for (const override of config.overrides) {
  const { noRestrictedImports, noRestrictedGlobals, useFilenamingConvention } =
    override.linter.rules.style ?? {};
  override.linter.rules = {
    style: { noRestrictedImports, noRestrictedGlobals, useFilenamingConvention },
  };
}
writeFileSync(configPath, JSON.stringify(config));
const biome = resolve('node_modules/.bin/biome');
const badCaseCounts = {
  'LINT-01': 8,
  'TS-CMP-01': 2,
  'TS-CSS-01': 3,
  'TS-LAYER-02': 3,
  'TS-DI-01': 2,
  'TS-DIR-01': 3,
  'TS-MDL-01': 3,
  'TS-MDL-03': 2,
  'TS-MGR-01': 2,
  'TS-MOBX-01': 4,
  'TS-SVC-01': 3,
  'TS-SVC-03': 2,
  'UI-COLOR-01': 3,
  'UI-CTRL-01': 5,
  'UI-DEP-01': 2,
  'UI-IMPORT-01': 3,
  'UI-RADIUS-01': 5,
  'UI-TOKEN-01': 2,
};

function diagnostics(fixture, rule, side) {
  const root = join(scratch, rule, side);
  cpSync(fixture, root, { recursive: true });
  process.chdir(root);
  const messages = [];
  const record = (rule) => messages.push(rule);
  if (rule === 'LINT-01') {
    checkLintSuppressions(record);
    return messages;
  }
  checkTypeScript(domainFiles(), record);
  if (rule.startsWith('UI-')) {
    checkUi(record);
  }
  const run = spawnSync(
    biome,
    ['lint', '--colors=off', '--max-diagnostics=none', '--config-path', configPath, '.'],
    {
      cwd: root,
      encoding: 'utf8',
    },
  );
  assert.ifError(run.error);
  const output = run.stdout + run.stderr;
  const rules = [...output.matchAll(/\[((?:TS|UI)-[A-Z]+-\d+)\]/g)].map((match) => match[1]);
  assert.ok(run.status === 0 || rules.length > 0, output);
  return [...messages, ...rules];
}

try {
  for (const rule of readdirSync(fixtures)) {
    for (const side of ['good', 'bad']) {
      const directory = join(fixtures, rule, side);
      if (rule === 'GO-IMPORT') {
        const { owner, imported } = JSON.parse(
          readFileSync(join(directory, 'import.json'), 'utf8'),
        );
        assert.equal(checkGoImport(owner, imported), side === 'good', `${rule} ${side}`);
        continue;
      }
      const rules = diagnostics(directory, rule, side);
      if (side === 'good') {
        assert.deepEqual(rules, [], `${rule} good fixture`);
      } else {
        assert.equal(
          rules.filter((reported) => reported === rule).length,
          badCaseCounts[rule] ?? 1,
          `${rule} bad fixture: ${rules.join(', ')}`,
        );
      }
    }
  }
  console.log('Boundary rules accept good fixtures and report the expected rule on bad fixtures.');
} finally {
  process.chdir(cwd);
  rmSync(scratch, { recursive: true, force: true });
}
