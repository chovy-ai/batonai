import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, normalize } from 'node:path';
import { moduleReferences } from './ts-imports.mjs';
import { featureName, isTest } from './typescript-files.mjs';

const commonLayers = ['infra', 'data-service', 'ui'];
const allowedDependencies = {
  infra: ['bedrock', 'proto', 'tsconfig'],
  'data-service': ['bedrock', 'infra', 'proto', 'tsconfig'],
  feature: ['bedrock', 'infra', 'data-service', 'ui', 'tsconfig', 'feature'],
  ui: ['bedrock', 'tsconfig'],
};
const featureEntries = ['.', './register', './views'];
const viewDependencies = new Set([
  '@batonai/ui',
  '@batonai/bedrock/di/react',
  'mobx-react-lite',
  'react',
]);

export function checkFrontendRules(files, reject) {
  const graph = new Map();
  const manifests = frontendManifests();
  const styles = new Map();
  for (const { root, kind, feature } of manifests) {
    const manifest = `${root}/package.json`;
    checkManifest(manifest, kind, feature, graph, reject);
    for (const file of stylesheets(`${root}/src`)) {
      styles.set(file, []);
    }
  }
  for (const file of files) {
    const source = readFileSync(file, 'utf8');
    inspectComponents(file, source, reject);
    for (const reference of moduleReferences(source)) {
      inspectReference(file, reference, graph, styles, reject);
    }
  }
  checkFeatureCycles(graph, reject);
  checkStylesheets(styles, reject);
}

function frontendManifests() {
  const children = (path) =>
    existsSync(path)
      ? readdirSync(path, { withFileTypes: true })
          .filter((entry) => entry.isDirectory())
          .map((entry) => entry.name)
      : [];
  return [
    ...commonLayers.map((kind) => ({ root: `packages/${kind}`, kind })),
    ...children('packages/features').map((feature) => ({
      root: `packages/features/${feature}`,
      kind: 'feature',
      feature,
    })),
    ...children('apps').map((name) => ({ root: `apps/${name}`, kind: 'app' })),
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
  if (!feature) {
    return;
  }
  const allowed = {
    '.': './src/index.ts',
    './register': './src/register.ts',
    './views': './src/views/index.ts',
  };
  if (
    manifest.name !== `@batonai/feature-${feature}` ||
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
  const contract = `./${feature}/${feature}.interface`;
  const barrel = `./${feature}`;
  if (!existsSync(index)) {
    reject('TS-FEAT-02', file, 1, 'Expose the public service from src/index.ts.');
    return;
  }
  checkFeatureBarrel(index, contract, barrel, reject);
}

function checkFeatureBarrel(file, contract, barrel, reject) {
  const source = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
  const declarations = source
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean);
  if (
    !declarations.length ||
    declarations.some((declaration) => {
      const ref = moduleReferences(declaration)[0];
      return (
        !ref?.isExport ||
        (ref.name !== contract && ref.name !== barrel && ref.name !== `${barrel}/index`)
      );
    })
  ) {
    reject('TS-FEAT-02', file, 1, 'Re-export only the feature public service contract.');
  }
  const module = join(dirname(file), barrel, 'index.ts');
  if (existsSync(module)) {
    const source = readFileSync(module, 'utf8');
    const name = basename(contract);
    if (moduleReferences(source).some((ref) => ref.name !== `./${name}`)) {
      reject('TS-FEAT-02', module, 1, 'Re-export only the feature public service contract.');
    }
  }
}

function layer(file) {
  if (file.startsWith('apps/')) {
    return 'app';
  }
  if (featureName(file)) {
    return 'feature';
  }
  return /^packages\/([^/]+)\//.exec(file)?.[1];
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

function inspectReference(file, { name, line, isExport }, graph, styles, reject) {
  const owner = layer(file);
  const feature = featureName(file);
  const target = name.startsWith('.') ? normalize(join(dirname(file), name)) : undefined;
  if (target) {
    checkRelativeDependency(file, target, owner, line, reject);
    if (name.endsWith('.css')) {
      const usage = styles.get(target) ?? [];
      usage.push({ file, line, isExport });
      styles.set(target, usage);
    }
  } else {
    checkDependency(owner, name, file, line, reject);
    recordFeatureEdge(graph, feature, name, file, line);
  }
  if (
    owner === 'data-service' &&
    file.endsWith('.interface.ts') &&
    /^@batonai\/proto(?:\/|$)/.test(name)
  ) {
    reject('TS-LAYER-02', file, line, 'Keep protocol types in the data-service implementation.');
  }
  if (/^@batonai\/feature-[^/]+\/(?:views|register)(?:\/|$)/.test(name) && owner !== 'app') {
    reject('TS-FEAT-01', file, line, 'Only apps can import feature views or registration.');
  }
  if (feature && file.includes('/src/views/')) {
    checkViewReference(file, feature, target, name, line, reject);
  }
}

function checkRelativeDependency(file, target, owner, line, reject) {
  const sourceRoot = file.split('/src/')[0];
  const targetRoot = target.split('/src/')[0];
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
  const root = `packages/features/${feature}/src/`;
  const service = root + feature;
  const ownContract = [
    `${root}index`,
    service,
    `${service}/index`,
    `${service}/${feature}.interface`,
  ];
  const path = target?.replace(/\.ts$/, '');
  if (
    path?.startsWith(`${root}views/`) ||
    ownContract.includes(path) ||
    viewDependencies.has(name) ||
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
      file.startsWith('packages/ui/') ||
      file.includes('/src/views/') ||
      /^apps\/[^/]+\/src\/renderer\//.test(file)
    )
  ) {
    return;
  }
  const exports = source.match(/\bexport\s+(?:const|function|class)\s+[A-Z]\w*/g) ?? [];
  const reexports = [...source.matchAll(/\bexport\s*\{([^}]+)\}/g)].flatMap((match) =>
    match[1].split(',').filter((name) => /^[A-Z]\w*/.test(name.trim())),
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
      return stylesheets(path);
    }
    return entry.name.endsWith('.css') ? [path] : [];
  });
}

function checkStylesheets(styles, reject) {
  for (const [file, uses] of styles) {
    const style = readStyle(file);
    if (file.endsWith('.module.css')) {
      checkCssModule(file, uses, style, reject);
    } else if (
      uses.length !== 1 ||
      !/^apps\/[^/]+\/src\/(?:renderer\/)?(?:src|index|main)\.tsx$/.test(uses[0].file)
    ) {
      reject('TS-CSS-01', file, 1, 'Import global CSS once from the app renderer entry.');
    }
    if (/@import\b/.test(style)) {
      reject(
        'TS-CSS-01',
        file,
        1,
        'Import styles at their TypeScript entry so stylesheet ownership can be checked.',
      );
    }
  }
}

function checkCssModule(file, uses, style, reject) {
  const expected = file.replace(/\.module\.css$/, '.tsx');
  if (
    !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*\.module\.css$/.test(basename(file)) ||
    uses.length !== 1 ||
    uses[0].file !== expected ||
    uses[0].isExport ||
    /:global\b/.test(style)
  ) {
    reject(
      'TS-CSS-01',
      file,
      1,
      'Use local CSS Modules imported only by the same-named component.',
    );
  }
}

function readStyle(file) {
  return existsSync(file) ? readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '') : '';
}
