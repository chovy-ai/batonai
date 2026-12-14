import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, normalize } from 'node:path';
import { parseSync, Visitor } from 'oxc-parser';
import { checkReactRendering } from './react-rendering.mjs';
import { moduleReferences } from './ts-imports.mjs';
import { featureName, isTest, sourceLine } from './typescript-files.mjs';

const commonLayers = ['infra', 'data-service', 'ui', 'session-base', 'delegation-base'];
const allowedDependencies = {
  infra: ['bedrock', 'proto', 'tsconfig'],
  'data-service': ['bedrock', 'infra', 'proto', 'tsconfig'],
  'session-base': ['bedrock', 'infra', 'data-service', 'ui', 'tsconfig'],
  'delegation-base': ['bedrock', 'infra', 'data-service', 'session-base', 'ui', 'tsconfig'],
  feature: [
    'delegation-base',
    'session-base',
    'bedrock',
    'infra',
    'data-service',
    'ui',
    'tsconfig',
    'feature',
  ],
  ui: ['bedrock', 'tsconfig'],
};
const featureEntries = ['.', './register', './views'];
// Public modules a base package exposes besides the one named after it; its entry and views may
// use their contracts too (session-base: the composer, 2026-12-14).
const secondaryModules = { 'session-base': ['session-composer'] };
const viewDependencies = new Set([
  '@batonai/ui',
  '@batonai/ui/components',
  '@batonai/ui/icons',
  '@batonai/bedrock/di/react',
  'mobx-react-lite',
  'react',
]);
const uiStylesheet = '@batonai/ui/styles.css';
const rendererEntry = /^frontend\/apps\/[^/]+\/src\/(?:renderer\/)?(?:src|index|main)\.tsx$/;

export function checkFrontendRules(files, reject) {
  const graph = new Map();
  const manifests = frontendManifests();
  const themeImports = [];
  for (const { root, kind, feature } of manifests) {
    const manifest = `${root}/package.json`;
    checkManifest(manifest, kind, feature, graph, reject);
    checkStylesheets(root, kind, reject);
  }
  for (const file of files) {
    const source = readFileSync(file, 'utf8');
    inspectComponents(file, source, reject);
    checkSessionImports(file, source, reject);
    checkReactRendering(file, source, reject);
    for (const reference of moduleReferences(source)) {
      inspectReference(file, reference, graph, reject);
      if (reference.name === uiStylesheet) {
        themeImports.push({ file, line: reference.line });
      }
    }
  }
  checkFeatureCycles(graph, reject);
  checkThemeImports(themeImports, reject);
}

function frontendManifests() {
  const children = (path) =>
    existsSync(path)
      ? readdirSync(path, { withFileTypes: true })
          .filter((entry) => entry.isDirectory())
          .map((entry) => entry.name)
      : [];
  return [
    ...commonLayers.map((kind) => ({ root: `frontend/packages/${kind}`, kind })),
    ...children('frontend/packages/features').map((feature) => ({
      root: `frontend/packages/features/${feature}`,
      kind: 'feature',
      feature,
    })),
    ...children('frontend/apps').map((name) => ({ root: `frontend/apps/${name}`, kind: 'app' })),
  ].filter(({ root }) => existsSync(root));
}

function checkManifest(file, kind, feature, graph, reject) {
  if (!existsSync(file)) {
    return;
  }
  const manifest = JSON.parse(readFileSync(file, 'utf8'));
  const { dependencies, devDependencies, peerDependencies, optionalDependencies } = manifest;
  for (const name of Object.keys({
    ...dependencies,
    ...devDependencies,
    ...peerDependencies,
    ...optionalDependencies,
  })) {
    checkDependency(kind, name, file, 1, reject);
    recordFeatureEdge(graph, feature, name, file, 1);
  }
  if (!feature && kind !== 'session-base' && kind !== 'delegation-base') {
    return;
  }
  const module = feature ?? kind;
  const allowed = {
    '.': './src/index.ts',
    './register': './src/register.ts',
    './views': './src/views/index.ts',
  };
  if (
    manifest.name !== (!feature ? `@batonai/${kind}` : `@batonai/feature-${feature}`) ||
    Object.keys(manifest.exports ?? {}).length !== featureEntries.length ||
    featureEntries.some((entry) => manifest.exports?.[entry] !== allowed[entry])
  ) {
    reject(
      'TS-FEAT-01',
      file,
      1,
      'Declare only the feature contract, registration and views entry points.',
    );
  }
  const index = join(dirname(file), 'src/index.ts');
  const contract = `./${module}/contract/${module}.interface`;
  const contractBarrel = `./${module}/contract`;
  const barrel = `./${module}`;
  if (!existsSync(index)) {
    reject('TS-FEAT-02', file, 1, 'Expose the public service from src/index.ts.');
    return;
  }
  const secondary = (secondaryModules[module] ?? []).map(
    (name) => `./${name}/contract/${name}.interface`,
  );
  checkFeatureBarrel(index, contract, contractBarrel, barrel, secondary, reject);
}

function checkFeatureBarrel(file, contract, contractBarrel, barrel, secondary, reject) {
  const source = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
  const declarations = source
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean);
  const allowedTargets = new Set([
    contract,
    contractBarrel,
    `${contractBarrel}/index`,
    barrel,
    `${barrel}/index`,
    ...secondary,
  ]);
  if (
    !declarations.length ||
    declarations.some((declaration) => {
      const ref = moduleReferences(declaration)[0];
      return !ref?.isExport || !allowedTargets.has(ref.name);
    })
  ) {
    reject('TS-FEAT-02', file, 1, 'Re-export only the feature public service contract.');
  }
  const moduleIndex = join(dirname(file), barrel, 'index.ts');
  const contractName = basename(contract);
  if (existsSync(moduleIndex)) {
    const moduleSource = readFileSync(moduleIndex, 'utf8');
    const allowedModuleTargets = new Set([
      `./contract/${contractName}`,
      './contract',
      './contract/index',
    ]);
    if (moduleReferences(moduleSource).some((ref) => !allowedModuleTargets.has(ref.name))) {
      reject('TS-FEAT-02', moduleIndex, 1, 'Re-export only the feature public service contract.');
    }
  }
  const contractIndex = join(dirname(file), contractBarrel, 'index.ts');
  if (existsSync(contractIndex)) {
    const contractSource = readFileSync(contractIndex, 'utf8');
    if (moduleReferences(contractSource).some((ref) => ref.name !== `./${contractName}`)) {
      reject('TS-FEAT-02', contractIndex, 1, 'Re-export only the feature public service contract.');
    }
  }
}

function layer(file) {
  if (file.startsWith('frontend/apps/')) {
    return 'app';
  }
  if (featureName(file)) {
    return 'feature';
  }
  return /^frontend\/packages\/([^/]+)\//.exec(file)?.[1];
}

/** Workspace package that owns a repository path, e.g. frontend/packages/ui or frontend/packages/features/x. */
function packageRoot(path) {
  return /^frontend\/(?:packages\/features\/[^/]+|packages\/[^/]+|apps\/[^/]+)/.exec(path)?.[0];
}

function packageName(root) {
  const manifest = `${root}/package.json`;
  return existsSync(manifest) ? JSON.parse(readFileSync(manifest, 'utf8')).name : undefined;
}

function packageLayer(name) {
  if (name.startsWith('@batonai/feature-')) {
    return 'feature';
  }
  return /^@batonai\/([^/]+)/.exec(name)?.[1];
}

function checkDependency(owner, name, file, line, reject) {
  const dependency = packageLayer(name);
  const allowed = allowedDependencies[owner];
  if (allowed && dependency && !allowed.includes(dependency)) {
    reject('TS-LAYER-01', file, line, `The ${owner} layer cannot depend on ${name}.`);
  }
}

function inspectReference(file, { name, line }, graph, reject) {
  const owner = layer(file);
  const feature = featureName(file);
  const target = name.startsWith('.') ? normalize(join(dirname(file), name)) : undefined;
  const ownName = packageName(packageRoot(file));
  if (target) {
    checkRelativeDependency(file, target, owner, line, reject);
  } else if (ownName && (name === ownName || name.startsWith(`${ownName}/`))) {
    // A package may import its own public entry points, e.g. Storybook stories in packages/ui.
  } else {
    checkDependency(owner, name, file, line, reject);
    recordFeatureEdge(graph, feature, name, file, line);
  }
  if (
    owner === 'data-service' &&
    (file.endsWith('.interface.ts') || file.includes('/contract/')) &&
    /^@batonai\/proto(?:\/|$)/.test(name)
  ) {
    reject('TS-LAYER-02', file, line, 'Keep protocol types in the data-service implementation.');
  }
  if (/^@batonai\/feature-[^/]+\/views(?:\/|$)/.test(name) && owner !== 'app') {
    reject(
      'TS-FEAT-01',
      file,
      line,
      'Only apps can import feature views; move cross-feature UI components to packages/ui.',
    );
  } else if (/^@batonai\/feature-[^/]+\/register(?:\/|$)/.test(name) && owner !== 'app') {
    reject('TS-FEAT-01', file, line, 'Only apps can import feature registration.');
  }
  checkCommonEntry(file, name, owner, feature, target, line, reject);
}

function checkCommonEntry(file, name, owner, feature, target, line, reject) {
  const storyComposition =
    file === 'frontend/packages/features/agent/stories/agent-config-fixture.ts';
  if (
    ['@batonai/session-base/register', '@batonai/delegation-base/register'].includes(name) &&
    owner !== 'app' &&
    !isTest(file) &&
    !storyComposition
  ) {
    reject('TS-FEAT-01', file, line, 'Only apps can import session-base registration.');
  }
  if (
    name === '@batonai/session-base/views' &&
    owner !== 'app' &&
    !((feature || owner === 'delegation-base') && file.includes('/src/views/'))
  ) {
    reject('TS-FEAT-01', file, line, 'Only apps and feature views can import session-base views.');
  }
  if (
    name === '@batonai/delegation-base/views' &&
    owner !== 'app' &&
    !(feature && file.includes('/src/views/'))
  ) {
    reject(
      'TS-FEAT-01',
      file,
      line,
      'Only apps and feature views can import delegation-base views.',
    );
  }
  if (
    (feature || owner === 'session-base' || owner === 'delegation-base') &&
    file.includes('/src/views/')
  ) {
    checkViewReference(file, feature, target, name, line, reject);
  }
}

function checkRelativeDependency(file, target, owner, line, reject) {
  const sourceRoot = packageRoot(file);
  const targetRoot = packageRoot(target);
  if (!layer(target) || sourceRoot === targetRoot || !owner) {
    return;
  }
  reject(
    'TS-LAYER-01',
    file,
    line,
    'Use the public package entry when crossing workspace packages.',
  );
}

function checkViewReference(file, feature, target, name, line, reject) {
  const ownLayer = layer(file);
  const root = feature
    ? `frontend/packages/features/${feature}/src/`
    : `frontend/packages/${ownLayer}/src/`;
  const module = feature ?? ownLayer;
  const service = root + module;
  const ownContract = [
    `${root}index`,
    service,
    `${service}/index`,
    `${service}/contract`,
    `${service}/contract/index`,
    `${service}/contract/${module}.interface`,
    ...(secondaryModules[module] ?? []).map((name) => `${root}${name}/contract/${name}.interface`),
  ];
  const path = target?.replace(/\.ts$/, '');
  if (
    path?.startsWith(`${root}views/`) ||
    ownContract.includes(path) ||
    viewDependencies.has(name) ||
    ((feature || ownLayer === 'delegation-base') && name === '@batonai/session-base/views') ||
    (feature && name === '@batonai/delegation-base/views') ||
    (!feature && name === `@batonai/${ownLayer}`) ||
    name === `@batonai/feature-${feature}` ||
    (isTest(file) && ['vitest', 'react-dom/client'].includes(name))
  ) {
    return;
  }
  reject(
    'TS-FEAT-03',
    file,
    line,
    'Views can use only their public feature contract and presentation dependencies.',
  );
}

function recordFeatureEdge(graph, feature, name, file, line) {
  const dependency = /^@batonai\/feature-([^/]+)/.exec(name)?.[1];
  if (feature && dependency && feature !== dependency) {
    const edges = graph.get(feature) ?? new Map();
    edges.set(dependency, { file, line });
    graph.set(feature, edges);
  }
}

function checkFeatureCycles(graph, reject) {
  const visited = new Set();
  const active = new Set();
  function visit(feature) {
    if (visited.has(feature)) {
      return;
    }
    active.add(feature);
    for (const [next, { file, line }] of graph.get(feature) ?? []) {
      if (active.has(next)) {
        reject('TS-FEAT-04', file, line, `Remove the cyclic feature dependency on ${next}.`);
      } else {
        visit(next);
      }
    }
    active.delete(feature);
    visited.add(feature);
  }
  for (const feature of graph.keys()) {
    visit(feature);
  }
}

function inspectComponents(file, source, reject) {
  if (
    !file.endsWith('.tsx') ||
    isTest(file) ||
    !(
      file.startsWith('frontend/packages/ui/src/') ||
      file.includes('/src/views/') ||
      /^frontend\/apps\/[^/]+\/src\/renderer\//.test(file)
    )
  ) {
    return;
  }
  const component = (name) => /^[A-Z]\w*$/.test(name) && !/^[A-Z][A-Z0-9_]*$/.test(name);
  const exports = [...source.matchAll(/\bexport\s+(?:const|function|class)\s+(\w+)/g)]
    .map((match) => match[1])
    .filter(component);
  const reexports = [...source.matchAll(/\bexport\s*\{([^}]+)\}/g)].flatMap((match) =>
    match[1]
      .split(',')
      .map((name) =>
        name
          .trim()
          .split(/\s+as\s+/)
          .pop(),
      )
      .filter(component),
  );
  if (source.trimEnd().split('\n').length > 200 || exports.length + reexports.length > 1) {
    reject(
      'TS-CMP-06',
      file,
      1,
      'Keep component files under 201 lines and export at most one component.',
    );
  }
}

function stylesheets(root) {
  if (!existsSync(root)) {
    return [];
  }
  return readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
    const path = `${root}/${entry.name}`;
    if (entry.isDirectory()) {
      return entry.name === 'node_modules' || entry.name === 'out' ? [] : stylesheets(path);
    }
    return entry.name.endsWith('.css') ? [path] : [];
  });
}

/** Components are styled with Tailwind classes and shared components; the theme lives in packages/ui. */
function checkStylesheets(root, kind, reject) {
  for (const file of stylesheets(`${root}/src`)) {
    if (kind === 'feature' || kind === 'session-base' || kind === 'delegation-base') {
      reject(
        'TS-CSS-01',
        file,
        1,
        'Style feature views with Tailwind classes and @batonai/ui components instead of CSS files.',
      );
    } else if (file.endsWith('.module.css')) {
      reject(
        'TS-CSS-01',
        file,
        1,
        'Use Tailwind classes and semantic tokens instead of CSS Modules.',
      );
    }
  }
}

function checkThemeImports(imports, reject) {
  const perApp = new Map();
  for (const { file, line } of imports) {
    if (file.startsWith('frontend/packages/ui/')) {
      continue;
    }
    if (!rendererEntry.test(file)) {
      reject('TS-CSS-01', file, line, `Import ${uiStylesheet} once from the app renderer entry.`);
      continue;
    }
    const app = packageRoot(file);
    const count = (perApp.get(app) ?? 0) + 1;
    perApp.set(app, count);
    if (count > 1) {
      reject('TS-CSS-01', file, line, `Import ${uiStylesheet} once from the app renderer entry.`);
    }
  }
}

function checkSessionImports(file, source, reject) {
  const delegation = file.startsWith('frontend/packages/delegation-base/');
  if (!delegation && !file.startsWith('frontend/packages/session-base/')) {
    return;
  }
  const report = (node, target) => {
    const name = target?.value ?? target?.quasis?.[0]?.value?.cooked;
    if (name === '@batonai/data-service') {
      reject(
        delegation ? 'TS-DELEGATION-01' : 'TS-SESSION-01',
        file,
        sourceLine(source, node.start),
        delegation
          ? 'Delegation base may import only data types and IDelegationDataService; tests may assemble IFileDataService.'
          : 'Session base may import only data types, IFileDataService and IResourceDataService.',
      );
    }
  };
  const declaration = (node) => {
    if (node.importKind === 'type' || node.exportKind === 'type') {
      return;
    }
    const allowed =
      node.specifiers?.length &&
      node.specifiers.every((specifier) => {
        const name = specifier.imported ?? specifier.local;
        return (
          specifier.importKind === 'type' ||
          specifier.exportKind === 'type' ||
          (delegation &&
            isTest(file) &&
            specifier.type === 'ImportSpecifier' &&
            (name?.name ?? name?.value) === 'IFileDataService') ||
          ((specifier.type === 'ImportSpecifier' || specifier.type === 'ExportSpecifier') &&
            (delegation
              ? ['IDelegationDataService']
              : ['IFileDataService', 'IResourceDataService']
            ).includes(name?.name ?? name?.value))
        );
      });
    if (!allowed) {
      report(node, node.source);
    }
  };
  new Visitor({
    ImportDeclaration: declaration,
    ExportNamedDeclaration: declaration,
    ExportAllDeclaration: declaration,
    ImportExpression: (node) => report(node, node.source),
    CallExpression: (node) => {
      if (node.callee.type === 'Identifier' && node.callee.name === 'require') {
        report(node, node.arguments[0]);
      }
    },
    TSImportEqualsDeclaration: (node) => {
      if (node.importKind !== 'type' && node.moduleReference.type === 'TSExternalModuleReference') {
        report(node, node.moduleReference.expression);
      }
    },
  }).visit(parseSync(file, source).program);
}
