import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';
import { checkFrontendRules } from './frontend-rules.mjs';
import { checkTypeScriptImports, moduleReferences } from './ts-imports.mjs';
import {
  contractModuleRoot,
  isComposition,
  isLayerRegistration,
  isTest,
  kebabCase,
  matchingService,
  serviceInventory,
  sourceLine,
} from './typescript-files.mjs';

export function checkTypeScript(files, reject) {
  const { contracts, implementations } = serviceInventory(files);
  const modules = new Set([
    ...contracts.map(({ file }) => contractModuleRoot(file)),
    ...implementations.map(({ file }) => dirname(dirname(file))),
  ]);

  for (const file of files) {
    checkSourceFile(file, modules, reject);
  }
  checkContractInventory(contracts, implementations, reject);
  checkFrontendRules(files, reject);
}

function checkSourceFile(file, modules, reject) {
  const source = readFileSync(file, 'utf8');
  const name = basename(file);
  const owner = dirname(file);
  const underMainServices =
    owner === 'frontend/apps/desktop/src/main/services' ||
    owner.startsWith('frontend/apps/desktop/src/main/services/');
  checkTypeScriptImports(file, source, reject);
  if (
    !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*(?:\.interface\.ts|(?:\.test|\.stories)?\.tsx?)$/.test(name) &&
    name !== 'env.d.ts' &&
    !name.endsWith('.config.ts')
  ) {
    reject(
      'TS-NAME-01',
      file,
      1,
      'Use a kebab-case filename with an optional .interface, .test or .stories suffix.',
    );
  }
  const segments = owner.split('/');
  const inContract = segments.includes('contract');
  const inInternal = segments.includes('internal');
  const inImpl = segments.includes('impl');
  if (
    inImpl ||
    ((modules.has(owner) || underMainServices) &&
      !inContract &&
      !inInternal &&
      name !== 'index.ts') ||
    (inContract && !name.endsWith('.interface.ts') && name !== 'index.ts') ||
    (name.endsWith('.interface.ts') && basename(owner) !== 'contract') ||
    (/-(?:service|manager|model)\.tsx?$/.test(name) && !isComposition(file) && !inInternal)
  ) {
    reject(
      'TS-DIR-02',
      file,
      1,
      'Keep contracts in contract/ (*.interface.ts) and move implementation files to internal/ (do not use impl/).',
    );
  }
  if (!isTest(file) && source.includes('TODO(new:service)')) {
    reject('TS-DOC-01', file, 1, 'Replace the scaffold placeholder with the contract behavior.');
  }
  if (isComposition(file)) {
    checkAssembly(file, source, reject);
  }
}

function checkContractInventory(contracts, implementations, reject) {
  for (const { file, name, description, source, offset } of contracts) {
    const line = sourceLine(source, offset);
    const typeName = /^I([A-Z]\w*)Service$/.exec(name)?.[1];
    const expectedId = typeName && `${typeName[0].toLowerCase()}${typeName.slice(1)}Service`;
    const modRoot = contractModuleRoot(file);
    const modName = basename(modRoot);
    const declaration = new RegExp(
      `export\\s+const\\s+${name}\\s*=\\s*createServiceId<\\s*${name}\\s*>\\s*\\(\\s*\\)\\s*\\(\\s*(['"])${expectedId}\\1\\s*,?\\s*\\)`,
    );
    if (
      !typeName ||
      kebabCase(typeName) !== modName ||
      basename(file) !== `${modName}.interface.ts` ||
      !declaration.test(source)
    ) {
      reject(
        'TS-NAME-02',
        file,
        line,
        'Align the service interface, DI identifier, module directory and contract filename.',
      );
    }
    if (basename(dirname(file)) === 'contract') {
      checkModuleIndex(modRoot, modName, reject);
    }
    if (
      file.startsWith('frontend/packages/data-service/src/') &&
      (!name.endsWith('DataService') || !typeName || kebabCase(typeName) !== modName)
    ) {
      reject(
        'TS-NAME-03',
        file,
        line,
        'Name the data contract IXxxDataService and its folder xxx-data.',
      );
    }
    if (!description) {
      reject('TS-DOC-01', file, line, 'Document the service contract with a JSDoc comment.');
    }
    if (
      implementations.filter((implementation) => matchingService({ file, name }, implementation))
        .length !== 1
    ) {
      reject(
        'TS-DIR-03',
        file,
        line,
        `Provide exactly one internal/*-service.ts implementing ${name}.`,
      );
    }
  }
  for (const { file, name } of implementations) {
    if (!contracts.some((contract) => matchingService(contract, { file, name }))) {
      reject('TS-DIR-03', file, 1, `Declare the ${name} service contract.`);
    }
    if (basename(file) !== `${basename(dirname(dirname(file)))}-service.ts`) {
      reject('TS-DIR-02', file, 1, 'Name the implementation internal/<module>-service.ts.');
    }
  }
}

function checkModuleIndex(modRoot, modName, reject) {
  const indexPath = `${modRoot}/index.ts`;
  if (!existsSync(indexPath)) {
    reject(
      'TS-DIR-02',
      indexPath,
      1,
      'Provide an index.ts at the module root that re-exports contract/*.interface.',
    );
    return;
  }
  const source = readFileSync(indexPath, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
  const declarations = source
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean);
  const refs = declarations.map((declaration) => moduleReferences(declaration)[0]);
  const primary = `./contract/${modName}.interface`;
  const validContractExport = (ref) =>
    Boolean(ref?.isExport && /^\.\/contract\/[a-z][a-z0-9-]*\.interface$/.test(ref.name));
  if (
    !declarations.length ||
    refs.some((ref) => !validContractExport(ref)) ||
    !refs.some((ref) => ref?.name === primary)
  ) {
    reject(
      'TS-DIR-02',
      indexPath,
      1,
      `Re-export only contract/*.interface (including ${primary}) from the module root index.ts.`,
    );
  }
}

function checkAssembly(file, source, reject) {
  const list = /export const (\w+ServiceIds)\s*=\s*\[([^\]]*)\]/s.exec(source);
  const ids = new Set(
    list?.[2]
      .replace(/\/\/[^\n]*/g, '')
      .split(',')
      .map((id) => id.trim()),
  );
  for (const match of source.matchAll(/\.(?:register|registerWithArgs)\(\s*(I\w+Service)\b/g)) {
    if (!ids.has(match[1])) {
      reject(
        'TS-DI-01',
        file,
        sourceLine(source, match.index),
        `Add ${match[1]} to the assembly test service ID list.`,
      );
    }
  }
  if (!list) {
    reject('TS-DI-01', file, 1, 'Export the IDs registered by this composition root.');
    return;
  }
  if (isLayerRegistration(file)) {
    checkRendererContribution(file, source, list[1], reject);
    return;
  }
  const testPath = file.replace(/\.ts$/, '.test.ts');
  const test = existsSync(testPath) ? readFileSync(testPath, 'utf8') : '';
  const iterates = new RegExp(`for\\s*\\(const\\s+\\w+\\s+of\\s+${list[1]}\\s*\\)`);
  if (!iterates.test(test)) {
    reject('TS-DI-01', file, 1, 'Use the service ID list in the composition test.');
  }
  if (
    file.endsWith('/renderer/services.ts') &&
    (!/of\s+rendererJobs\b/.test(test) || !/createInstance\(\s*\w+\s*\)/.test(test))
  ) {
    reject(
      'TS-DI-01',
      file,
      1,
      'Instantiate every rendererJobs contribution in the composition test.',
    );
  }
}

function checkRendererContribution(file, source, ids, reject) {
  const appFile = 'frontend/apps/desktop/src/renderer/services.ts';
  if (!existsSync(appFile)) {
    return;
  }
  const appSource = readFileSync(appFile, 'utf8');
  const jobs = /export const (\w+Jobs)\s*(?::[^=]+)?=\s*\[/.exec(source)?.[1];
  const appIds = /export const rendererServiceIds\s*=\s*\[([^\]]*)\]/s.exec(appSource)?.[1] ?? '';
  const appJobs =
    /export const rendererJobs[^=]*=([\s\S]*?)(?:as const|;)/.exec(appSource)?.[1] ?? '';
  if (!appIds.includes(`...${ids}`) || (jobs && !appJobs.includes(`...${jobs}`))) {
    reject('TS-DI-01', file, 1, 'Include the package IDs and jobs in the renderer assembly lists.');
  }
}
