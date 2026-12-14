import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { checkDependencyPatches } from './arch/dependency-patches.mjs';
import { checkLintSuppressions } from './arch/lint-suppressions.mjs';
import { checkTypeScript } from './arch/ts-conventions.mjs';
import { domainFiles } from './arch/typescript-files.mjs';
import { checkUi } from './arch/ui-boundaries.mjs';

const cwd = process.cwd();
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

// Writes one fixture side into a scratch directory. A value that starts with a newline is a
// multi-line file written without that newline; any other value is a single line.
function materialize(root, files) {
  for (const [path, content] of Object.entries(files)) {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content.startsWith('\n') ? content.slice(1) : `${content}\n`);
  }
}

function diagnostics(files, rule, side) {
  const root = join(scratch, rule, side);
  materialize(root, files);
  process.chdir(root);
  const messages = [];
  const record = (rule) => messages.push(rule);
  if (rule === 'DEP-PATCH-01') {
    checkDependencyPatches(record);
    return messages;
  }
  if (rule === 'LINT-01') {
    checkLintSuppressions(record);
    checkUi(record);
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

function run() {
  try {
    for (const [rule, { badCount = 1, ...sides }] of Object.entries(fixtures)) {
      for (const side of ['good', 'bad']) {
        assert.ok(sides[side], `${rule} has no ${side} fixture`);
        const rules = diagnostics(sides[side], rule, side);
        if (side === 'good') {
          assert.deepEqual(rules, [], `${rule} good fixture`);
        } else {
          assert.equal(
            rules.filter((reported) => reported === rule).length,
            badCount,
            `${rule} bad fixture: ${rules.join(', ')}`,
          );
        }
      }
    }
    checkGoLint();
    console.log(
      'Boundary rules accept good fixtures and report the expected rule on bad fixtures.',
    );
  } finally {
    process.chdir(cwd);
    rmSync(scratch, { recursive: true, force: true });
  }
}

// GO-ERR's errcheck settings, GO-GLOBAL and the daemon's os/exec restriction (12.9) are enforced by
// golangci-lint. Both sides copy the repository's .golangci.yml to the scratch root and lint each
// module the way `make lint` does. The good side must pass; on the bad side these linters must
// report exactly the listed source lines.
function checkGoLint() {
  const setup = spawnSync('make', ['lint-tool'], { cwd, encoding: 'utf8' });
  assert.equal(setup.status, 0, setup.stderr);
  for (const [side, { files, expected = [] }] of Object.entries(goLintFixtures)) {
    const root = join(scratch, 'go-lint', side);
    materialize(root, files);
    copyFileSync(join(cwd, '.golangci.yml'), join(root, '.golangci.yml'));
    const reported = [];
    for (const module of ['daemon', 'tools/devtools']) {
      if (!Object.keys(files).some((file) => file.startsWith(`${module}/`))) {
        continue;
      }
      const run = spawnSync(
        join(cwd, '.tools/bin/golangci-lint'),
        // Several linters may flag one line (errcheck and forcetypeassert); report them all.
        ['run', '--enable', 'gochecknoglobals', '--uniq-by-line=false'],
        { cwd: join(root, module), encoding: 'utf8' },
      );
      assert.ifError(run.error);
      const output = run.stdout + run.stderr;
      assert.equal(run.status, side === 'good' ? 0 : 1, output);
      for (const [, file, line, linter] of output.matchAll(
        /^(\S+\.go):(\d+):\d+: .* \((\w+)\)$/gm,
      )) {
        if (['errcheck', 'forbidigo', 'gochecknoglobals'].includes(linter)) {
          reported.push(`${file}:${line} ${linter}`);
        }
      }
    }
    const want = expected.map(({ file, source, linter }) => {
      const line = files[file]
        .slice(1)
        .split('\n')
        .findIndex((text) => text.includes(source));
      assert.notEqual(line, -1, `${file} has no line containing ${source}`);
      return `${file}:${line + 1} ${linter}`;
    });
    assert.deepEqual(reported.sort(), want.sort(), `go-lint ${side} fixture`);
  }
}

// Every rule has a good and a bad side, each mapping a path relative to a scratch repository root
// to the file's content. The good side must produce no diagnostic at all; the bad side must report
// the rule exactly `badCount` times (1 when omitted). New or changed rules need both sides.
const fixtures = {
  'LINT-01': {
    badCount: 9,
    good: {
      'probe.go': `
// Package probe exercises lint suppressions.
package probe

//nolint:forbidigo // Exercises a single violation.
func probe() { println("probe") }
`,
      'probe.ts': `
// biome-ignore lint/suspicious/noConsole: This fixture demonstrates one local exception.
console.warn('probe');
// @ts-expect-error The fixture deliberately passes an invalid type.
const probe: number = 'invalid';
const literal = \`text \${probe}
  // biome-ignore-all lint: This is template text.
\`;
export { literal };
const hexColor = /#(?:[\\da-f]{3}){1,2}/i;
const trailingHash = /issue#/;
const ratio = probe / 2 / 1;
export { hexColor, ratio, trailingHash };
`,
    },
    bad: {
      'probe.go': `
//nolint:forbidigo // This would suppress the rule across the file.
package probe

func probe() { println("probe") }
`,
      'probe.ts': `
// biome-ignore-all lint: Too broad.
// biome-ignore-start lint/suspicious/noConsole: A region.
// biome-ignore-end lint/suspicious/noConsole: End of a region.
// biome-ignore lint/suspicious: Missing the rule.
// biome-ignore lint/suspicious/noConsole:
// @ts-nocheck
// @ts-expect-error:
export const probe = 1;
`,
      'frontend/packages/ui/stories/probe.tsx': `
// ui-ignore UI-COPY-01:
export const sample = <p>保存成功！</p>;
`,
    },
  },
  'TS-CMP-01': {
    badCount: 2,
    good: {
      'frontend/apps/desktop/src/renderer/probe.tsx': `export const Probe = observer(function Probe() { return <div>{service.model.value}</div>; });`,
    },
    bad: {
      'frontend/apps/desktop/src/renderer/probe.tsx': `export function Probe() { const service = useService(IDemoService); return <div>{service.model.value}</div>; }`,
      'frontend/packages/features/probe/src/views/probe.tsx': `
import { useService } from '@batonai/bedrock/di/react';
export const Probe = () => <div>{useService(Id).model.label}</div>;
`,
    },
  },
  'TS-CMP-02': {
    badCount: 7,
    good: {
      'frontend/apps/desktop/src/renderer/probe.tsx': `export function Probe() { return <><div onClick={() => {}} /><Widget value={props} /></>; }`,
      'frontend/packages/ui/src/probe.tsx': `
import { memo, useMemo } from 'react';
const defaults = [];
export const Probe = memo(function Probe({ options, onOpen }) {
  const select = usePersistCallback(() => onOpen());
  const visible = useMemo(() => options.filter(Boolean), [options]);
  return <><Widget options={visible} onSelect={select} renderItem={renderItem} data={defaults} /><div style={{ width: 10 }} /></>;
});
function renderItem() { return <span />; }
`,
    },
    bad: {
      'frontend/apps/desktop/src/renderer/probe.tsx': `export function Probe() { return <Widget onClick={() => {}} />; }`,
      'frontend/packages/ui/src/probe.tsx': `
import { memo } from 'react';
export const Probe = memo(function Probe({ options }) {
  const prepared = options.filter(Boolean);
  const alias = prepared;
  const spread = { items: [...options] };
  function reset() {}
  return <Ui.Widget options={alias} onReset={reset} config={true && { size: 24 }} hidden={[] as const} onOpen={reset.bind(null)} {...spread} />;
});
`,
    },
  },
  'TS-CMP-03': {
    good: {
      'frontend/apps/desktop/src/renderer/probe.tsx': `export function Probe() { return <div />; }`,
    },
    bad: {
      'frontend/apps/desktop/src/renderer/probe.tsx': `export const Context = createContext(null);`,
    },
  },
  'TS-CMP-04': {
    good: {
      'frontend/packages/ui/src/probe.tsx': `import { memo } from 'react';`,
    },
    bad: {
      'frontend/packages/ui/src/probe.tsx': `import { useService } from '@batonai/bedrock/di/react';`,
    },
  },
  'TS-CMP-05': {
    badCount: 4,
    good: {
      'frontend/packages/ui/src/probe-context.tsx': `export function ProbeProvider({ children }: Props) { return children; }`,
      'frontend/packages/ui/src/probe-sizes.tsx': `
import { memo } from 'react';
export const PROBE_SIZES = { sm: 12 } as const;
export const Probe = memo(function Probe() {
  const Element = 'div';
  return <Element />;
});
`,
      'frontend/packages/ui/src/probe-alias.tsx': `
import { memo as wrap } from 'react';
const Base = wrap(function Base() { return <div />; }) as typeof View;
export { Base as Probe };
`,
      'frontend/packages/ui/src/probe-qualified.tsx': `import * as React from 'react'; export const Probe = React.memo(() => <div />);`,
    },
    bad: {
      'frontend/packages/ui/src/probe.tsx': `export function Probe() { return <div />; }`,
      'frontend/packages/ui/src/probe-alias.tsx': `const Base = () => <div />; export { Base as Probe };`,
      'frontend/packages/ui/src/probe-fake.tsx': `const memo = (fn) => fn; export const Probe = memo(() => <div />);`,
      'frontend/packages/ui/src/probe-local.tsx': `import { memo } from 'react'; function LocalChild() { return <div />; } export const Probe = memo(() => <LocalChild />);`,
    },
  },
  'TS-CMP-06': {
    good: {
      'frontend/apps/desktop/src/renderer/probe.tsx': `export function Probe() { return <div />; }`,
    },
    bad: {
      'frontend/apps/desktop/src/renderer/probe.tsx': `
export function Probe() { return <div />; }
export const Second = () => <div />;
`,
    },
  },
  'TS-CMP-07': {
    badCount: 2,
    good: {
      'frontend/apps/desktop/src/renderer/probe.tsx': `import { useMemo } from 'react';`,
    },
    bad: {
      'frontend/apps/desktop/src/renderer/probe.tsx': `import { useCallback } from 'react';`,
      'frontend/packages/ui/src/probe.tsx': `import * as React from 'react'; const fn = React.useCallback(() => {}, []);`,
    },
  },
  'TS-CMP-08': {
    badCount: 3,
    good: {
      'frontend/packages/ui/src/probe.tsx': `
import { memo } from 'react';
export const Probe = memo(function Probe({ rows }) {
  const virtualizer = useVirtualizer({ count: rows.length });
  const visible = virtualizer.getVirtualItems();
  return <div className="overflow-y-auto">{visible.map(({ index }) => <span key={index}>{rows[index]}</span>)}</div>;
});
`,
      'frontend/packages/ui/src/probe-bounded.tsx': `
import { memo } from 'react';
const tabs = ['DOM', 'CSS'];
export const Probe = memo(function Probe({ values }) {
  return <><ul className="overflow-y-auto">{tabs.map((value) => <li key={value}>{value}</li>)}</ul><div className="overflow-x-auto">{values.map((value) => <span key={value}>{value}</span>)}</div></>;
});
`,
    },
    bad: {
      'frontend/packages/ui/src/probe.tsx': `
import { memo } from 'react';
export const Probe = memo(function Probe({ rows }) {
  return <div className="overflow-y-auto">{rows.map((row) => <span key={row.id}>{row.label}</span>)}</div>;
});
`,
      'frontend/packages/ui/src/probe-table.tsx': `
import { memo } from 'react';
export const Probe = memo(function Probe({ rows }) {
  return <Table scroll="contained"><tbody>{rows.map((row) => <tr key={row.id}><td>{row.label}</td></tr>)}</tbody></Table>;
});
`,
      'frontend/packages/ui/src/probe-conditional.tsx': `
import { memo } from 'react';
export const Probe = memo(function Probe({ expanded, rows }) {
  const visible = expanded ? rows : [];
  return <ScrollArea><ul>{visible.map(renderRow)}</ul></ScrollArea>;
});
`,
    },
  },
  'TS-CSS-01': {
    badCount: 3,
    good: {
      'frontend/apps/desktop/src/renderer/src.tsx': `import '@batonai/ui/styles.css';`,
      'frontend/packages/features/probe/src/views/probe-panel.tsx': `export function ProbePanel() { return <div className="min-w-0" />; }`,
      'frontend/packages/ui/src/styles.css': `@import "./tokens.css";`,
      'frontend/packages/ui/src/tokens.css': `:root { --baton-space-unit: 4px; }`,
    },
    bad: {
      'frontend/apps/desktop/src/renderer/screen.module.css': `.screen { min-width: 0; }`,
      'frontend/apps/desktop/src/renderer/screen.tsx': `
import '@batonai/ui/styles.css';
export function Screen() { return <div className="min-w-0" />; }
`,
      'frontend/packages/features/probe/src/views/probe-panel.css': `.panel { min-width: 0; }`,
    },
  },
  'TS-DI-01': {
    badCount: 2,
    good: {
      'frontend/apps/desktop/src/main/services.test.ts': `
import { mainServiceIds } from './services';
for (const id of mainServiceIds) assert(instantiate(id));
`,
      'frontend/apps/desktop/src/main/services.ts': `
export const mainServiceIds = [IProbeService];
export const container = registry.register(IProbeService, ProbeService);
`,
      'frontend/apps/desktop/src/renderer/services.test.ts': `
for (const id of rendererServiceIds) assert(instantiate(id));
for (const [, Job] of rendererJobs) container.createInstance(Job);
`,
      'frontend/apps/desktop/src/renderer/services.ts': `
export const rendererServiceIds = [];
export const rendererJobs = [];
`,
    },
    bad: {
      'frontend/apps/desktop/src/main/services.test.ts': `
import { mainServiceIds } from './services';
for (const id of mainServiceIds) assert(instantiate(id));
`,
      'frontend/apps/desktop/src/main/services.ts': `
export const mainServiceIds = [];
export const container = registry.register(IProbeService, ProbeService);
`,
      'frontend/apps/desktop/src/renderer/services.test.ts': `for (const id of rendererServiceIds) assert(instantiate(id));`,
      'frontend/apps/desktop/src/renderer/services.ts': `
export const rendererServiceIds = [];
export const rendererJobs = [];
`,
    },
  },
  'TS-DIR-01': {
    badCount: 3,
    good: {
      'frontend/packages/features/probe/src/consumer.ts': `
import { probe } from './probe/contract/probe.interface';
export { probe };
`,
      'frontend/packages/features/probe/src/probe/internal/sibling.ts': `export { probe } from './probe';`,
      'frontend/packages/features/probe/src/probe/index.ts': `export * from './contract/probe.interface';`,
    },
    bad: {
      'frontend/packages/features/probe/src/consumer.ts': `
import { probe } from './probe/internal/probe';
export { probe };
`,
      'frontend/packages/features/probe/src/private.ts': `export type { Probe } from '@batonai/core/src/probe';`,
      'frontend/packages/features/probe/src/probe/index.ts': `export * from './internal/probe';`,
    },
  },
  'TS-DIR-02': {
    badCount: 3,
    good: {
      'frontend/packages/features/probe/src/probe/internal/helpers.ts': `export const example = true;`,
      'frontend/packages/features/probe/src/probe/internal/probe-service.ts': `
export class ProbeService extends Disposable implements IProbeService {
  static readonly deps = [] as const;
}
`,
      'frontend/packages/features/probe/src/probe/contract/probe.interface.ts': `
/** Provides a flag read by the probe. */
export interface IProbeService extends BrandedService {}
export const IProbeService = createServiceId<IProbeService>()('probeService');
`,
    },
    bad: {
      'frontend/packages/features/probe/src/probe/helpers.ts': `export const example = true;`,
      'frontend/packages/features/probe/src/probe/impl/legacy.ts': `export const legacy = true;`,
      'frontend/packages/features/probe/src/probe/internal/probe-service.ts': `
export class ProbeService extends Disposable implements IProbeService {
  static readonly deps = [] as const;
}
`,
      'frontend/packages/features/probe/src/probe/probe.interface.ts': `
/** Provides a flag read by the probe. */
export interface IProbeService extends BrandedService {}
export const IProbeService = createServiceId<IProbeService>()('probeService');
`,
    },
  },
  'TS-DIR-03': {
    good: {
      'frontend/packages/features/probe/src/probe/internal/probe-service.ts': `
export class ProbeService extends Disposable implements IProbeService {
  static readonly deps = [] as const;
}
`,
      'frontend/packages/features/probe/src/probe/contract/probe.interface.ts': `
/** Provides a flag read by the probe. */
export interface IProbeService extends BrandedService {}
export const IProbeService = createServiceId<IProbeService>()('probeService');
`,
    },
    bad: {
      'frontend/packages/features/probe/src/probe/contract/probe.interface.ts': `
/** Provides a flag read by the probe. */
export interface IProbeService extends BrandedService {}
export const IProbeService = createServiceId<IProbeService>()('probeService');
`,
    },
  },
  'TS-DOC-01': {
    good: {
      'frontend/packages/features/probe/src/probe/internal/probe-service.ts': `
export class ProbeService extends Disposable implements IProbeService {
  static readonly deps = [] as const;
}
`,
      'frontend/packages/features/probe/src/probe/contract/probe.interface.ts': `
/** Provides a flag read by the probe. */
export interface IProbeService extends BrandedService {}
export const IProbeService = createServiceId<IProbeService>()('probeService');
`,
    },
    bad: {
      'frontend/packages/features/probe/src/probe/internal/probe-service.ts': `
export class ProbeService extends Disposable implements IProbeService {
  static readonly deps = [] as const;
}
`,
      'frontend/packages/features/probe/src/probe/contract/probe.interface.ts': `
/** TODO(new:service) Describe the contract. */
export interface IProbeService extends BrandedService {}
export const IProbeService = createServiceId<IProbeService>()('probeService');
`,
    },
  },
  'TS-DS-01': {
    good: {
      'frontend/packages/data-service/src/probe-data/internal/probe-data-service.ts': `
export class ProbeDataService extends Disposable implements IProbeDataService {
  static readonly deps = [] as const;
  declare readonly _serviceBrand: undefined;
  constructor(private readonly source: Source) {
    super();
  }
}
`,
      'frontend/packages/data-service/src/probe-data/contract/probe-data.interface.ts': `
/** Serves probe data. */
export interface IProbeDataService extends BrandedService {}
export const IProbeDataService = createServiceId<IProbeDataService>()('probeDataService');
`,
    },
    bad: {
      'frontend/packages/data-service/src/probe-data/internal/probe-data-service.ts': `
export class ProbeDataService extends Disposable implements IProbeDataService {
  static readonly deps = [] as const;
  cache = new Map();
}
`,
      'frontend/packages/data-service/src/probe-data/contract/probe-data.interface.ts': `
/** Serves probe data. */
export interface IProbeDataService extends BrandedService {}
export const IProbeDataService = createServiceId<IProbeDataService>()('probeDataService');
`,
    },
  },
  'TS-SESSION-01': {
    good: {
      'frontend/packages/session-base/src/session-base/internal/probe.ts': `
import { type Turn, IFileDataService as FileService } from '@batonai/data-service';
import { IResourceDataService } from '@batonai/data-service';
import type * as Data from '@batonai/data-service';
export type { Turn } from '@batonai/data-service';
export { type Turn, IFileDataService as FileService } from '@batonai/data-service';
export type * from '@batonai/data-service';
type DataModule = typeof import('@batonai/data-service');
`,
    },
    badCount: 10,
    bad: {
      'frontend/packages/session-base/src/session-base/internal/probe.ts': `
import { IAgentConversationDataService } from '@batonai/data-service';
export { IAgentDataService } from '@batonai/data-service';
export * from '@batonai/data-service';
export * as Data from '@batonai/data-service';
import '@batonai/data-service';
import * as Data from '@batonai/data-service';
import Data from '@batonai/data-service';
async function load() { return import('@batonai/data-service'); }
const data = require('@batonai/data-service');
import Services = require('@batonai/data-service');
`,
    },
  },
  'TS-DELEGATION-01': {
    badCount: 2,
    good: {
      'frontend/packages/delegation-base/src/delegation-base/internal/probe.test.ts': `import { IFileDataService } from '@batonai/data-service';`,
      'frontend/packages/delegation-base/src/delegation-base/internal/probe.ts': `import { type DelegationTask, IDelegationDataService } from '@batonai/data-service';`,
    },
    bad: {
      'frontend/packages/delegation-base/src/delegation-base/internal/probe.ts': `import { IAgentSessionDataService } from '@batonai/data-service';`,
      'frontend/packages/delegation-base/src/delegation-base/internal/file-reader.ts': `import { IFileDataService } from '@batonai/data-service';`,
    },
  },
  'TS-FEAT-01': {
    good: {
      'frontend/packages/features/agent/stories/agent-config-fixture.ts': `import { configureSessionBase } from '@batonai/session-base/register'; import { configureDelegationBase } from '@batonai/delegation-base/register';`,
      'frontend/packages/features/example/src/test-support/assembly.test.ts': `import { configureSessionBase } from '@batonai/session-base/register';`,
      'frontend/packages/features/probe/src/probe.ts': `import { foo } from '@batonai/feature-other';`,
    },
    badCount: 3,
    bad: {
      'frontend/packages/features/probe/src/probe.ts': `import { Panel } from '@batonai/feature-other/views';`,
      'frontend/packages/features/agent/stories/unrelated.ts': `import { configureSessionBase } from '@batonai/session-base/register';`,
      'frontend/packages/features/agent/stories/agent-config-view.ts': `import { configureDelegationBase } from '@batonai/delegation-base/register';`,
    },
  },
  'TS-FEAT-02': {
    good: {
      'frontend/packages/features/probe/package.json': `{"name": "@batonai/feature-probe", "exports": {".": "./src/index.ts", "./views": "./src/views/index.ts", "./register": "./src/register.ts"}}`,
      'frontend/packages/features/probe/src/index.ts': `export * from './probe/contract/probe.interface';`,
      'frontend/packages/session-base/package.json': `{"name": "@batonai/session-base", "exports": {".": "./src/index.ts", "./views": "./src/views/index.ts", "./register": "./src/register.ts"}}`,
      'frontend/packages/session-base/src/index.ts': `export * from './session-base/contract/session-base.interface';
export * from './session-composer/contract/session-composer.interface';`,
    },
    badCount: 2,
    bad: {
      'frontend/packages/features/probe/package.json': `{"name": "@batonai/feature-probe", "exports": {".": "./src/index.ts", "./views": "./src/views/index.ts", "./register": "./src/register.ts"}}`,
      'frontend/packages/features/probe/src/index.ts': `export * from './helper/contract/helper.interface';`,
      'frontend/packages/session-base/package.json': `{"name": "@batonai/session-base", "exports": {".": "./src/index.ts", "./views": "./src/views/index.ts", "./register": "./src/register.ts"}}`,
      'frontend/packages/session-base/src/index.ts': `export * from './session-base/contract/session-base.interface';
export * from './session-other/contract/session-other.interface';`,
    },
  },
  'TS-FEAT-03': {
    good: {
      'frontend/packages/features/probe/src/views/probe-panel.tsx': `export { Panel } from './panel-body';`,
      'frontend/packages/session-base/src/views/probe-composer.tsx': `import { ISessionComposerService } from '../session-composer/contract/session-composer.interface';`,
    },
    badCount: 2,
    bad: {
      'frontend/packages/features/probe/src/views/probe-panel.tsx': `import { Info } from '@batonai/data-service';`,
      'frontend/packages/features/probe/src/views/probe-composer.tsx': `import { ISessionComposerService } from '../session-composer/contract/session-composer.interface';`,
    },
  },
  'TS-FEAT-04': {
    good: {
      'frontend/packages/features/other/package.json': `{"name": "@batonai/feature-other", "exports": {".": "./src/index.ts", "./views": "./src/views/index.ts", "./register": "./src/register.ts"}, "dependencies": {}}`,
      'frontend/packages/features/other/src/index.ts': `export * from './other/contract/other.interface';`,
      'frontend/packages/features/probe/package.json': `{"name": "@batonai/feature-probe", "exports": {".": "./src/index.ts", "./views": "./src/views/index.ts", "./register": "./src/register.ts"}, "dependencies": {"@batonai/feature-other": "workspace:*"}}`,
      'frontend/packages/features/probe/src/index.ts': `export * from './probe/contract/probe.interface';`,
    },
    bad: {
      'frontend/packages/features/other/package.json': `{"name": "@batonai/feature-other", "exports": {".": "./src/index.ts", "./views": "./src/views/index.ts", "./register": "./src/register.ts"}, "dependencies": {"@batonai/feature-probe": "workspace:*"}}`,
      'frontend/packages/features/other/src/index.ts': `export * from './other/contract/other.interface';`,
      'frontend/packages/features/probe/package.json': `{"name": "@batonai/feature-probe", "exports": {".": "./src/index.ts", "./views": "./src/views/index.ts", "./register": "./src/register.ts"}, "dependencies": {"@batonai/feature-other": "workspace:*"}}`,
      'frontend/packages/features/probe/src/index.ts': `export * from './probe/contract/probe.interface';`,
    },
  },
  'TS-JOB-01': {
    good: {
      'frontend/packages/infra/src/probe/internal/probe-job.ts': `export class ProbeJob extends LifecycleJob { static readonly deps = [] as const; }`,
    },
    bad: {
      'frontend/packages/infra/src/probe/internal/probe-job.ts': `export class ProbeJob extends Disposable { static readonly deps = [] as const; }`,
    },
  },
  'TS-LAYER-01': {
    good: {
      'frontend/packages/infra/package.json': `{"dependencies":{"@batonai/bedrock":"workspace:*"}}`,
    },
    bad: {
      'frontend/packages/infra/package.json': `{"dependencies":{"@batonai/data-service":"workspace:*"}}`,
    },
  },
  'TS-LAYER-02': {
    badCount: 3,
    good: {
      'frontend/packages/features/probe/src/probe.ts': `import { foo } from '@batonai/data-service';`,
      'frontend/packages/infra/src/connect.ts': `import { createClient } from '@connectrpc/connect';`,
    },
    bad: {
      'frontend/packages/data-service/src/connect.ts': `import { createClient } from '@connectrpc/connect';`,
      'frontend/packages/features/probe/src/probe.ts': `import { foo } from '@batonai/proto/daemon/v1';`,
      'frontend/packages/ui/src/proto.ts': `export { Probe } from '@batonai/proto/daemon/v1';`,
    },
  },
  'TS-LAYER-03': {
    good: {
      'frontend/packages/features/probe/src/probe.ts': `export const probe = service.load();`,
    },
    bad: {
      'frontend/packages/features/probe/src/probe.ts': `export const probe = fetch('/info');`,
    },
  },
  'TS-LAYER-04': {
    good: {
      'frontend/packages/infra/src/probe.ts': `import { Emitter } from '@batonai/bedrock/event';`,
    },
    bad: {
      'frontend/packages/infra/src/probe.ts': `import { observable } from 'mobx';`,
    },
  },
  'TS-MDL-01': {
    badCount: 3,
    good: {
      'frontend/packages/features/probe/src/probe/internal/probe-model.ts': `
export class ProbeModel implements IProbeModel {
  value = 1;
  constructor() { makeAutoObservable(this); }
  get updated() { return this.value + 1; }
}
`,
      'frontend/packages/features/probe/src/probe/internal/readonly-probe-model.ts': `
export class ReadonlyProbeModel implements IReadonlyProbeModel {
  value = 1;
  constructor() { makeAutoObservable(this, { value: observable.ref }); }
}
`,
    },
    bad: {
      'frontend/packages/features/probe/src/probe/internal/probe-model.ts': `
export class ProbeModel implements IProbeModel {
  value = 1;
  constructor() {}
  clear() {}
  set updated(value: number) { this.value = value; }
}
`,
    },
  },
  'TS-MDL-02': {
    good: {
      'frontend/packages/features/probe/src/probe/contract/probe.interface.ts': `export interface IProbeModel { readonly value: number; }`,
    },
    bad: {
      'frontend/packages/features/probe/src/probe/contract/probe.interface.ts': `export interface IProbeModel { value: number; }`,
    },
  },
  'TS-MDL-03': {
    badCount: 2,
    good: {
      'frontend/packages/features/probe/src/probe/internal/probe.ts': `
runInAction(() => update());
reaction(read, update);
`,
    },
    bad: {
      'frontend/packages/features/probe/src/probe.ts': `
runInAction(() => update());
reaction(read, update);
`,
    },
  },
  'TS-MGR-01': {
    badCount: 2,
    good: {
      'frontend/packages/features/probe/src/probe/internal/probe-manager.ts': `
export class ProbeManager extends Disposable {
  static readonly deps = [] as const;
  constructor(instantiation: IInstantiationService) {
    super();
    this._register(instantiation.createInstance(OtherManager, true));
  }
}
`,
    },
    bad: {
      'frontend/packages/features/probe/src/probe/internal/probe-manager.ts': `
export class Probe extends Disposable {
  start() { instantiation.createInstance(OtherManager, true); }
}
`,
    },
  },
  'TS-MOBX-01': {
    badCount: 4,
    good: {
      'frontend/apps/desktop/src/main/index.ts': `
import { app } from 'electron';
export { app };
`,
      'frontend/apps/desktop/src/renderer/probe.tsx': `
import { observer } from 'mobx-react-lite';
export { observer };
`,
      'frontend/packages/features/probe/src/probe/contract/probe.interface.ts': `export interface IProbeModel { readonly value: number; }`,
      'frontend/packages/ui/src/widget.tsx': `export { memo } from 'react';`,
    },
    bad: {
      'frontend/apps/desktop/src/main/index.ts': `
import { configure } from 'mobx';
export { configure };
`,
      'frontend/packages/features/probe/src/probe/contract/probe.interface.ts': `
import { observer } from 'mobx-react-lite';
export { observer };
`,
      'frontend/packages/features/probe/src/probe.ts': `
import { observer } from 'mobx-react-lite';
export { observer };
`,
      'frontend/packages/ui/src/probe.ts': `
import { observer } from 'mobx-react-lite';
export { observer };
`,
    },
  },
  'TS-NAME-01': {
    good: {
      'frontend/packages/bedrock/src/example.mock.ts': `export const probe = true;`,
      'frontend/packages/features/probe/src/probe-schema.ts': `export const probe = true;`,
      'frontend/packages/ui/stories/probe.stories.tsx': `export default { title: 'Probe' };`,
    },
    bad: {
      'frontend/packages/features/probe/src/probe.schema.ts': `export const probe = true;`,
    },
  },
  'TS-NAME-02': {
    good: {
      'frontend/packages/features/probe/src/probe/internal/probe-service.ts': `
export class ProbeService extends Disposable implements IProbeService {
  static readonly deps = [] as const;
}
`,
      'frontend/packages/features/probe/src/probe/contract/probe.interface.ts': `
/** Provides a flag read by the probe. */
export interface IProbeService extends BrandedService {}
export const IProbeService = createServiceId<IProbeService>()('probeService');
`,
    },
    bad: {
      'frontend/packages/features/probe/src/probe/internal/probe-service.ts': `
export class ProbeService extends Disposable implements IProbeService {
  static readonly deps = [] as const;
}
`,
      'frontend/packages/features/probe/src/probe/contract/probe.interface.ts': `
/** Provides a flag read by the probe. */
export interface IProbeService extends BrandedService {}
export const IProbeService = createServiceId<IProbeService>()('wrongId');
`,
    },
  },
  'TS-NAME-03': {
    good: {
      'frontend/packages/data-service/src/probe-data/internal/probe-data-service.ts': `
export class ProbeDataService extends Disposable implements IProbeDataService {
  static readonly deps = [] as const;
}
`,
      'frontend/packages/data-service/src/probe-data/contract/probe-data.interface.ts': `
/** Serves the probe. */
export interface IProbeDataService extends BrandedService {}
export const IProbeDataService = createServiceId<IProbeDataService>()('probeDataService');
`,
    },
    bad: {
      'frontend/packages/data-service/src/probe/internal/probe-service.ts': `
export class ProbeService extends Disposable implements IProbeService {
  static readonly deps = [] as const;
}
`,
      'frontend/packages/data-service/src/probe/contract/probe.interface.ts': `
/** Serves the probe. */
export interface IProbeService extends BrandedService {}
export const IProbeService = createServiceId<IProbeService>()('probeService');
`,
    },
  },
  'TS-SVC-01': {
    badCount: 3,
    good: {
      'frontend/packages/features/probe/src/bridge.ts': `export const bridge: DesktopBridgeApi = { invoke: () => true };`,
      'frontend/packages/features/probe/src/probe.test.ts': `
const first: IProbeService = { enabled: true };
const second = { enabled: true } satisfies IProbeService;
const third = { enabled: true } as IProbeService;
export { first, second, third };
`,
    },
    bad: {
      'frontend/packages/features/probe/src/probe.ts': `
const first: IProbeService = { enabled: true };
const second = { enabled: true } satisfies IProbeService;
const third = { enabled: true } as IProbeService;
export { first, second, third };
`,
    },
  },
  'TS-SVC-02': {
    good: {
      'frontend/packages/features/probe/src/probe/internal/probe-service.ts': `
export class ProbeService extends Disposable implements IProbeService {
  static readonly deps = [] as const;
}
`,
      'frontend/packages/features/probe/src/probe/contract/probe.interface.ts': `
/** Provides a flag read by the probe. */
export interface IProbeService extends BrandedService {}
export const IProbeService = createServiceId<IProbeService>()('probeService');
`,
    },
    bad: {
      'frontend/packages/features/probe/src/probe/internal/probe-service.ts': `
export class ProbeService extends Disposable {
  field = true;
  static readonly deps = [] as const;
}
`,
      'frontend/packages/features/probe/src/probe/contract/probe.interface.ts': `
/** Provides a flag read by the probe. */
export interface IProbeService extends BrandedService {}
export const IProbeService = createServiceId<IProbeService>()('probeService');
`,
    },
  },
  'TS-SVC-03': {
    badCount: 2,
    good: {
      'frontend/packages/features/probe/src/probe.ts': `export const instantiation = new InstantiationService(registry);`,
    },
    bad: {
      'frontend/packages/features/probe/src/probe.ts': `
export const service = new ProbeService();
export const manager = new ProbeManager();
`,
    },
  },
  'TS-SVC-04': {
    good: {
      'frontend/packages/features/probe/src/probe.ts': `registry.register(IProbeService, ProbeService);`,
    },
    bad: {
      'frontend/packages/features/probe/src/probe.ts': `registry.registerInstance(IProbeService, probe);`,
    },
  },
  'TS-SVC-05': {
    good: {
      'frontend/packages/features/probe/src/probe/internal/probe-manager.ts': `
export class ProbeManager extends Disposable {
  static readonly deps = [] as const;
  override dispose(): void { close(); super.dispose(); }
}
`,
    },
    bad: {
      'frontend/packages/features/probe/src/probe/internal/probe-manager.ts': `
export class ProbeManager extends Disposable {
  static readonly deps = [] as const;
  override dispose(): void { close(); }
}
`,
    },
  },
  'UI-COLOR-01': {
    badCount: 4,
    good: {
      'frontend/packages/features/probe/src/views/probe-panel.tsx': `
export const ProbePanel = observer(function ProbePanel() {
  return <p className="text-destructive" />;
});
`,
      'frontend/packages/ui/src/styles.css': `
.shared {
  background: var(--baton-surface-panel);
  color: currentColor;
}
`,
      'frontend/packages/ui/src/styles.ts': `
export const classes = 'bg-primary text-muted-foreground';
export const style = { color: 'var(--baton-text-default)' };
`,
    },
    bad: {
      'frontend/packages/features/probe/src/views/probe-panel.tsx': `
export const ProbePanel = observer(function ProbePanel() {
  return <p className="text-red-500" />;
});
`,
      'frontend/packages/ui/src/styles.css': `
.custom {
  background: #123456;
}
`,
      'frontend/packages/ui/src/styles.ts': `
export const classes = 'hover:bg-blue-500';
export const style = { color: 'rebeccapurple' };
`,
    },
  },
  'UI-ARBITRARY-01': {
    badCount: 4,
    good: {
      'frontend/apps/desktop/src/renderer/screen.tsx': `
export const screen = <main className="flex w-(--baton-rail-width) data-[open=true]:hidden" />;
`,
      'frontend/packages/ui/src/screen.tsx': `
export const screen = <main className="w-[37px]" />;
`,
      'frontend/packages/features/daemon-status/src/views/daemon-status-details.tsx': `
export const screen = <dl className="grid-cols-[auto_minmax(0,1fr)]" />;
`,
    },
    bad: {
      'frontend/apps/desktop/src/renderer/screen.tsx': `
export const screen = <main className="w-[37px] md:-mt-[2px]! [contain:inline-size]" />;
`,
      'frontend/packages/features/daemon-status/src/views/daemon-status-details.tsx': `
export const screen = <dl className="grid-cols-[auto_minmax(0,1fr)] w-[37px]" />;
`,
    },
  },
  'UI-COPY-01': {
    badCount: 5,
    good: {
      'frontend/packages/ui/stories/screen.tsx': `
const command = '--filter!';
export const screen = (
  <main className={'block!'}>
    <ScreenHeader title="选择 3 个任务" />
    <p>正在连接 GitHub…</p>
    <pre>{'echo OK!'}</pre>
    <code>packages/ui/...</code>
    {/* ui-ignore UI-COPY-01: The quoted error comes from an external system. */}
    <p>系统错误!</p>
  </main>
);
`,
    },
    bad: {
      'frontend/packages/ui/stories/screen.tsx': `
const actions = [{ label: '返回GitHub' }];
export const screen = (
  <main>
    <p>加载中...</p>
    <p>保存成功！</p>
    <p aria-label={active ? '打开任务:' : '关闭任务'} />
    {'选择3 个任务'}
  </main>
);
`,
    },
  },
  'UI-TITLE-01': {
    badCount: 3,
    good: {
      'frontend/packages/ui/stories/screen.tsx': `
export const screen = (
  <>
    <Sheet title="任务属性" />
    <svg role="img"><title>任务图标</title></svg>
    <iframe title="预览" />
    <p aria-label="可访问名称" />
  </>
);
`,
    },
    bad: {
      'frontend/packages/ui/stories/screen.tsx': `
import { Button as SharedButton } from '@batonai/ui/components';
export const screen = (
  <>
    <a href="/" title="返回首页">返回</a>
    <span title={extra}>保存</span>
    <SharedButton title="删除">删除</SharedButton>
  </>
);
`,
    },
  },
  'UI-CTRL-01': {
    badCount: 13,
    good: {
      'frontend/apps/desktop/src/renderer/screen.tsx': `
import { Button, Image, Link } from '@batonai/ui/components';

export const screen = (
  <main>
    <form>
      <Button type="submit">保存</Button>
    </form>
    <Image src="/preview.png" alt="项目预览" />
    <Link href="/docs">查看文档</Link>
  </main>
);
`,
      'frontend/packages/ui/package.json': `
{
  "name": "@batonai/ui",
  "exports": {
    "./components": "./src/components.ts",
    "./styles.css": "./src/styles.css"
  },
  "dependencies": {
    "lucide-react": "1.75.0"
  }
}
`,
      'frontend/packages/ui/src/components/image/image.tsx': `
import { memo } from 'react';

export const Image = memo(() => <img src="/preview.png" alt="项目预览" />);
`,
      'frontend/packages/ui/src/components/link/link.tsx': `
import { memo } from 'react';

export const Link = memo(() => <a href="/docs">查看文档</a>);
`,
    },
    bad: {
      'frontend/apps/desktop/src/renderer/screen.tsx': `
export const screen = (
  <main>
    <button type="button">保存</button>
    <input />
    <textarea />
    <select />
    <dialog />
    <img src="/preview.png" alt="项目预览" />
    <a href="/docs">查看文档</a>
  </main>
);
`,
      'frontend/packages/features/probe/src/views/probe.jsx': `
export const view = (
  <main>
    <img src="/preview.png" alt="项目预览" />
    <a href="/docs">查看文档</a>
  </main>
);
`,
      'frontend/packages/ui/src/components/preview/preview.tsx': `
export const preview = <img src="/preview.png" alt="项目预览" />;
`,
      'frontend/packages/ui/stories/preview.stories.tsx': `
export const Example = (
  <main>
    <img src="/preview.png" alt="项目预览" />
    <a href="/docs">查看文档</a>
    <a href="/help">查看帮助</a>
  </main>
);
`,
    },
  },
  'UI-DEP-01': {
    badCount: 2,
    good: {
      'frontend/apps/desktop/package.json': `
{
  "name": "@batonai/desktop",
  "dependencies": {
    "@batonai/ui": "workspace:*"
  }
}
`,
      'frontend/packages/ui/package.json': `
{
  "name": "@batonai/ui",
  "exports": {
    "./components": "./src/components.ts",
    "./styles.css": "./src/styles.css"
  },
  "dependencies": {
    "lucide-react": "1.75.0"
  }
}
`,
    },
    bad: {
      'frontend/apps/desktop/package.json': `
{
  "name": "@batonai/desktop",
  "dependencies": {
    "lucide-react": "1.75.0",
    "@nextop-os/ui-system": "0.0.32"
  }
}
`,
    },
  },
  'UI-IMPORT-01': {
    badCount: 4,
    good: {
      'frontend/apps/desktop/src/renderer/screen.css': `@import "@batonai/ui/styles.css";`,
      'frontend/apps/desktop/src/renderer/screen.ts': `export { Button } from '@batonai/ui/components';`,
      'frontend/packages/ui/package.json': `
{
  "name": "@batonai/ui",
  "exports": {
    "./components": "./src/components.ts",
    "./styles.css": "./src/styles.css"
  },
  "dependencies": {
    "lucide-react": "1.75.0",
    "@pierre/diffs": "1.7.0-beta.4"
  }
}
`,
      'frontend/packages/ui/src/icons.ts': `export { Search } from 'lucide-react';`,
      'frontend/packages/ui/src/diff.ts': `export { parsePatchFiles } from '@pierre/diffs';`,
    },
    bad: {
      'frontend/apps/desktop/src/renderer/screen.css': `@import "shadcn/tailwind.css";`,
      'frontend/apps/desktop/src/renderer/screen.ts': `
export { Search } from 'lucide-react';
export { parsePatchFiles } from '@pierre/diffs';
export { Button } from '@batonai/ui/button';
`,
      'frontend/packages/ui/package.json': `
{
  "name": "@batonai/ui",
  "exports": {
    "./components": "./src/components.ts",
    "./styles.css": "./src/styles.css"
  },
  "dependencies": {
    "lucide-react": "1.75.0"
  }
}
`,
    },
  },
  'UI-RADIUS-01': {
    badCount: 6,
    good: {
      'frontend/packages/features/probe/src/views/probe-panel.tsx': `
export const ProbePanel = observer(function ProbePanel() {
  return <p className="rounded-lg" />;
});
`,
      'frontend/packages/ui/src/shape.css': `
.tier {
  border-radius: var(--baton-radius-lg) var(--baton-radius-lg) 0 0;
}
`,
      'frontend/packages/ui/src/shape.ts': `export const classes = 'rounded-lg md:rounded-xl rounded-t-md rounded-full rounded-none';`,
    },
    bad: {
      'frontend/packages/features/probe/src/views/probe-panel.tsx': `
export const ProbePanel = observer(function ProbePanel() {
  return <p className="rounded-[7px]" />;
});
`,
      'frontend/packages/ui/src/shape.css': `
.custom {
  border-radius: calc(var(--baton-radius-base) * 1.4);
}
`,
      'frontend/packages/ui/src/shape.ts': `
export const classes = 'rounded rounded-[6px] hover:rounded-4xl';
export const style = { borderRadius: '4px' };
`,
    },
  },
  'UI-TOKEN-01': {
    badCount: 2,
    good: {
      'frontend/apps/desktop/src/renderer/screen.css': `
.screen {
  height: var(--baton-control-height-md);
}
`,
    },
    bad: {
      'frontend/apps/desktop/src/renderer/screen.css': `
.screen {
  --baton-control-height-md: 40px;
}
`,
      'frontend/apps/desktop/src/renderer/screen.ts': `export const override = { '--baton-control-height-md': '40px' };`,
    },
  },
  'DEP-PATCH-01': {
    badCount: 5,
    good: {
      'package.json': `{ "name": "fixture", "private": true }`,
      'pnpm-workspace.yaml': `
patchedDependencies:
  "example@1.0.0": frontend/patches/example@1.0.0.patch
`,
      'frontend/patches/example@1.0.0.patch': `diff --git a/index.js b/index.js`,
      'frontend/patches/manifest.yaml': `
patches:
  - package: "example@1.0.0"
    patch: frontend/patches/example@1.0.0.patch
    approved_by: user
    approved_at: "2026-12-13"
    reason: Fix upstream bug that cannot be worked around in app code.
    remove_when: Upstream releases 1.0.1 with the fix.
`,
    },
    bad: {
      'package.json': `
{
  "name": "fixture",
  "pnpm": {
    "patchedDependencies": {
      "sneaky@1.0.0": "frontend/patches/sneaky@1.0.0.patch"
    }
  }
}
`,
      'pnpm-workspace.yaml': `
patchedDependencies:
  "unregistered@1.0.0": frontend/patches/unregistered@1.0.0.patch
`,
      'frontend/patches/unregistered@1.0.0.patch': `diff --git a/index.js b/index.js`,
      'frontend/patches/orphan@1.0.0.patch': `diff --git a/index.js b/index.js`,
      'frontend/patches/manifest.yaml': `
patches:
  - package: "stale@1.0.0"
    patch: frontend/patches/stale@1.0.0.patch
    approved_by: user
    approved_at: "2026-12-13"
    reason: Leftover entry after removing the patch.
    remove_when: Already removed.
  - package: "incomplete@1.0.0"
    patch: frontend/patches/incomplete@1.0.0.patch
    approved_by: user
    approved_at: "2026-12-13"
    reason: ""
    remove_when: Upstream fix.
`,
    },
  },
};

// Each file is materialized like the fixture table. Daemon sources are prefixed with a newline.
const goLintModule = (module) => ({
  [`${module}/go.mod`]: `module github.com/chovy-ai/batonai/${module}\ngo 1.27.4`,
});
const goLintFixtures = {
  good: {
    files: {
      ...goLintModule('daemon'),
      ...goLintModule('tools/devtools'),
      'daemon/internal/shared/proc/proc.go': `
// Package proc is a lint fixture that may use os/exec.
package proc

import (
	"errors"
	"os/exec"
)

// NotFound reports whether err means the executable is missing.
func NotFound(err error) bool {
	return errors.Is(err, exec.ErrNotFound)
}
`,
      'daemon/internal/infra/process/processimpl/process.go': `
// Package processimpl is a lint fixture that may use os/exec.
package processimpl

import (
	"errors"
	"os/exec"
)

// NotFound reports whether err means the executable is missing.
func NotFound(err error) bool {
	return errors.Is(err, exec.ErrNotFound)
}
`,
      'daemon/internal/modules/example/contract/example.go': `
// Package contract is a lint fixture for checked errors and allowed globals.
package contract

import "errors"

// ErrMissing reports a missing value.
var ErrMissing = errors.New("missing")

// ProviderSet lists the fixture's providers.
var ProviderSet = []string{"example"}

// Load returns the value as a number.
func Load(value any) (int, error) {
	if err := check(value); err != nil {
		return 0, err
	}
	number, ok := value.(int)
	if !ok {
		return 0, ErrMissing
	}
	return number, nil
}

func check(value any) error {
	if value == nil {
		return ErrMissing
	}
	return nil
}
`,
      'daemon/internal/modules/example/contract/example_test.go': `
package contract_test

import (
	"errors"
	"os/exec"
	"testing"
)

func TestNotFound(t *testing.T) {
	t.Parallel()
	if !errors.Is(exec.ErrNotFound, exec.ErrNotFound) {
		t.Fatal("exec.ErrNotFound does not match itself")
	}
}
`,
      'tools/devtools/run/run.go': `
// Package run is a lint fixture: devtools may use os/exec.
package run

import (
	"errors"
	"os/exec"
)

// NotFound reports whether err means the executable is missing.
func NotFound(err error) bool {
	return errors.Is(err, exec.ErrNotFound)
}
`,
    },
  },
  bad: {
    files: {
      ...goLintModule('daemon'),
      'daemon/internal/modules/example/internal/service/service.go': `
// Package service is a lint fixture for rejected daemon code.
package service

import (
	"errors"
	"os/exec"
)

var counter = 0

// NotFound uses os/exec outside infra/process.
func NotFound(err error) bool {
	counter++
	return counter > 0 && errors.Is(err, exec.ErrNotFound)
}

// Discard drops an error.
func Discard() {
	_ = fail()
}

// Number asserts a type without checking it.
func Number(value any) int {
	number := value.(int)
	return number
}

func fail() error {
	return errors.New("fail")
}
`,
    },
    expected: [
      { linter: 'gochecknoglobals', source: 'var counter = 0' },
      { linter: 'forbidigo', source: 'exec.ErrNotFound' },
      { linter: 'errcheck', source: '_ = fail()' },
      { linter: 'errcheck', source: 'number := value.(int)' },
    ].map((issue) => ({
      ...issue,
      file: 'daemon/internal/modules/example/internal/service/service.go',
    })),
  },
};

run();
