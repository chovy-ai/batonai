import { execFileSync } from 'node:child_process';
import { dirname } from 'node:path';

const prefix = 'github.com/chovy-ai/batonai/';
const layers = new Set(['app', 'biz', 'platform', 'infra']);
const transportModules = new Set(['native', 'stream', 'ticket']);
const scaffold = new Set(['migrations', 'storeimpl', 'storetest']);
// GO-LAYER-06 exempts these packages' go statements; app/ws only for its connection read/write loop.
const goroutinePackages = new Set([
  'daemon/internal/infra/lifecycle',
  'daemon/internal/infra/safego',
]);
const connectionLoop = { pkg: 'daemon/internal/app/ws', func: 'Handler.serveConnection' };

function location(path) {
  const [module, internal, layer, first, ...rest] = path.split('/');
  if (module !== 'daemon' || internal !== 'internal' || !layers.has(layer) || !first) {
    return undefined;
  }
  const common = first === 'common';
  const name = common ? rest.shift() : first;
  return { layer, name, common, rest };
}

function sameModule(owner, target) {
  return (
    owner.layer === target.layer && owner.common === target.common && owner.name === target.name
  );
}

// Returns [rule, violated constraint, fix] for a forbidden daemon package dependency.
function layerRule(owner, target, ownPackage, imported) {
  if (owner.layer === 'infra' && target.layer !== 'infra') {
    return [
      'GO-LAYER-01',
      'infra may import only infra',
      'Move reusable primitives to infra and inject upper-layer behavior.',
    ];
  }
  if (owner.layer === 'platform' && ['app', 'biz'].includes(target.layer)) {
    return [
      'GO-LAYER-02',
      'platform may not import app or biz',
      'Use a transport-neutral platform contract and convert data in the caller.',
    ];
  }
  if (
    owner.layer === 'biz' &&
    (target.layer === 'app' ||
      (target.layer === 'biz' && !target.common && !sameModule(owner, target) && !owner.common))
  ) {
    return [
      'GO-LAYER-03',
      'biz may not import app or another biz module outside biz/common',
      'Compose business modules in app or extract shared logic to biz/common.',
    ];
  }
  if (
    owner.layer === 'app' &&
    ((target.layer === 'app' && ownPackage !== imported && !target.common && !owner.common) ||
      (target.layer === 'platform' &&
        (target.name !== 'store' || target.rest.length > 0) &&
        !transportModules.has(target.name)))
  ) {
    return [
      'GO-LAYER-04',
      'app may import only biz, infra, app/common, platform transport modules and platform/store',
      'Use a business contract, the transaction boundary, or a transport contract.',
    ];
  }
  if (owner.layer === target.layer && owner.common && !target.common) {
    return [
      'GO-COMMON',
      `${owner.layer}/common may not import a regular ${owner.layer} module`,
      'Move the shared dependency to common or pass it in from the caller.',
    ];
  }
  return undefined;
}

function isStoreQuery(target) {
  return (
    target?.layer === 'platform' &&
    target.name === 'store' &&
    !target.common &&
    target.rest.length > 0 &&
    !scaffold.has(target.rest[0])
  );
}

function isBizImplementation(owner) {
  return owner?.layer === 'biz' && owner.rest[0] === `${owner.name}impl`;
}

function isDTO(imported) {
  return imported === `${prefix}shared/gen` || imported.startsWith(`${prefix}shared/gen/`);
}

function isSQL(imported) {
  return (
    imported === 'database/sql' ||
    imported === 'modernc.org/sqlite' ||
    imported.startsWith('modernc.org/sqlite/')
  );
}

function checkLayerImport({ path, alias, line }, file, owner, report) {
  const ownPackage = dirname(file);
  const packagePath = path.startsWith(prefix) ? path.slice(prefix.length) : undefined;
  const target = packagePath && location(packagePath);
  const storeQuery = isStoreQuery(target);
  if (owner?.layer === 'biz' && !owner.rest.length && (isDTO(path) || isSQL(path) || storeQuery)) {
    report(
      'GO-MODEL-01',
      line,
      `The biz contract ${ownPackage} imports ${path}; contracts may not use protocol DTOs, database packages or generated queries.`,
      'Keep protocol and database types out of the biz contract.',
    );
  }
  if (owner?.layer !== 'app' && isDTO(path)) {
    report(
      'GO-LAYER-05',
      line,
      `${ownPackage} imports the protocol package ${path}; only app may import shared/gen.`,
      'Move protocol DTOs and conversions to app.',
    );
  }
  const ownsStoreQuery =
    owner?.layer === 'platform' &&
    owner.rest[0] === `${owner.name}impl` &&
    target?.rest[0] === owner.name;
  if (storeQuery && !isBizImplementation(owner) && !isStoreQuery(owner) && !ownsStoreQuery) {
    report(
      'GO-MODEL-02',
      line,
      `${ownPackage} imports the generated store queries ${path}.`,
      'Use generated store queries only in their store package, the owning platform implementation or a biz implementation.',
    );
  }
  if (target?.rest[0] === `${target?.name}test` && !file.endsWith('_test.go')) {
    report(
      'GO-DIR-02',
      line,
      `The production file imports the mock package ${path}.`,
      'Import generated mocks only from a _test.go file.',
    );
  }
  if (target && owner) {
    checkDependency(owner, target, alias, ownPackage, packagePath, line, report);
  }
}

function checkDependency(owner, target, alias, ownPackage, imported, line, report) {
  const violation = layerRule(owner, target, ownPackage, imported);
  if (violation) {
    const [rule, constraint, fix] = violation;
    report(rule, line, `${ownPackage} imports ${imported}; ${constraint}.`, fix);
  }
  if (
    owner.layer === 'app' &&
    imported === 'daemon/internal/platform/store' &&
    (alias === '.' || alias === '_')
  ) {
    report(
      'GO-LAYER-04',
      line,
      `${ownPackage} imports platform/store as "${alias}", which bypasses store.TxRunner.`,
      'Import store by name and depend only on store.TxRunner.',
    );
  }
}

function checkLayerImports(source, owner, report) {
  for (const imported of source.imports ?? []) {
    checkLayerImport(imported, source.file, owner, report);
    if (imported.alias === '.') {
      checkDaemonUsage(imported.path, '*', imported.line, source.file, owner, report);
    }
  }
  for (const { path, symbol, line } of source.selectors ?? []) {
    checkDaemonUsage(path, symbol, line, source.file, owner, report);
  }
}

function checkDaemonUsage(path, symbol, line, file, owner, report) {
  if (
    owner?.layer === 'app' &&
    path === `${prefix}daemon/internal/platform/store` &&
    symbol !== 'TxRunner'
  ) {
    report(
      'GO-LAYER-04',
      line,
      `${dirname(file)} uses store.${symbol}; app may use only store.TxRunner.`,
      'Depend only on store.TxRunner from app.',
    );
  }
  if (
    path === 'connectrpc.com/connect' &&
    ['NewError', '*'].includes(symbol) &&
    dirname(file) !== 'daemon/internal/app/common/errmap'
  ) {
    report(
      'GO-ERR',
      line,
      `${dirname(file)} ${symbol === '*' ? 'dot-imports connect' : 'calls connect.NewError'} outside app/common/errmap.`,
      'Return a module error and map it to a Connect code in app/common/errmap.',
      '§9.3.14',
    );
  }
  if (owner?.layer === 'biz' && !file.endsWith('_test.go') && isTimeOrID(path, symbol)) {
    report(
      'GO-TIME',
      line,
      `Business code ${symbol === '*' ? `dot-imports ${path}` : `calls ${path}.${symbol}`}.`,
      'Inject infra/clock.Clock or infra/idgen.Generator into business code.',
    );
  }
}

function isTimeOrID(path, name) {
  return (
    (path === 'time' && ['Now', 'Since', 'Until', '*'].includes(name)) ||
    (path === 'github.com/google/uuid' && (name.startsWith('New') || name === '*'))
  );
}

function checkLayout(source, owner, report) {
  if (source.sqlc && !isStoreQuery(owner)) {
    report(
      'GO-MODEL-02',
      1,
      `sqlc generated ${source.file} outside platform/store/<module>/.`,
      'Generate SQL queries under platform/store/<module>/.',
    );
  }
  if (!owner || !['biz', 'platform'].includes(owner.layer) || isStoreQuery(owner)) {
    return;
  }
  const [part, ...rest] = owner.rest;
  if (owner.layer === 'platform' && owner.name === 'store' && part === 'migrations') {
    return;
  }
  const rootContract = !part && source.file.endsWith(`/${owner.name}.go`);
  // <module>impl/ may contain internal subpackages (GO-IMPORT keeps them private to the
  // implementation); <module>test/ stays a single package.
  const implementation = part === `${owner.name}impl`;
  const mocks = part === `${owner.name}test` && rest.length === 0;
  if (!rootContract && !implementation && !mocks) {
    report(
      'GO-DIR-01',
      1,
      `${source.file} is neither the contract ${owner.name}.go nor inside ${owner.name}impl/ or directly in ${owner.name}test/.`,
      'Put the contract in <module>.go, implementations in <module>impl/ (subpackages allowed), and mocks in <module>test/.',
    );
  }
}

function checkConcurrency(source, owner, report) {
  if (owner?.layer === 'platform') {
    return;
  }
  const packagePath = dirname(source.file);
  const connectionLoopFile =
    packagePath === connectionLoop.pkg && !source.file.endsWith('_test.go');
  for (const { line, func } of source.goroutines ?? []) {
    if (
      goroutinePackages.has(packagePath) ||
      (connectionLoopFile && func === connectionLoop.func)
    ) {
      continue;
    }
    report(
      'GO-LAYER-06',
      line,
      `${packagePath} starts a goroutine in ${func || 'a package initializer'}; only platform, infra/lifecycle, infra/safego and the app/ws connection loop (${connectionLoop.func}) may.`,
      'Put background work in platform and start goroutines through safego.',
    );
  }
  const lifecycleFixture =
    packagePath === 'daemon/internal/infra/lifecycle' && source.file.endsWith('_test.go');
  if (!lifecycleFixture) {
    for (const line of source.runners ?? []) {
      report(
        'GO-LAYER-06',
        line,
        `${packagePath} implements lifecycle.Runner outside platform.`,
        'Implement lifecycle.Runner in platform.',
      );
    }
  }
}

export function checkGoLayers(files, reject, scanner) {
  if (files.length === 0) {
    return;
  }
  const scans = JSON.parse(
    execFileSync('go', ['run', scanner], {
      input: JSON.stringify(files),
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
    }),
  );
  for (const source of scans) {
    const owner = location(dirname(source.file));
    const report = (rule, line, problem, fix, section = '§9.3.13') =>
      reject(
        rule,
        source.file,
        line,
        `${problem}\nFix: ${fix} See docs/architecture.md ${section}.`,
      );
    checkLayerImports(source, owner, report);
    checkLayout(source, owner, report);
    checkConcurrency(source, owner, report);
  }
}
