import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';
import { checkTypeScriptImports } from './ts-imports.mjs';
import {
  isComposition,
  isTest,
  kebabCase,
  moduleName,
  serviceInventory,
  sourceLine,
} from './typescript-files.mjs';

export function checkTypeScript(files, reject) {
  const { contracts, implementations } = serviceInventory(files);
  const modules = new Set([
    ...contracts.map(({ file }) => dirname(file)),
    ...implementations.map(({ file }) => dirname(dirname(file))),
  ]);

  for (const file of files) {
    checkSourceFile(file, modules, reject);
  }
  checkContractInventory(contracts, implementations, reject);
}

function checkSourceFile(file, modules, reject) {
  const source = readFileSync(file, 'utf8');
  const name = basename(file);
  const owner = dirname(file);
  const underMainServices =
    owner === 'apps/desktop/src/main/services' ||
    owner.startsWith('apps/desktop/src/main/services/');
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
  if (
    ((modules.has(owner) || underMainServices) &&
      !owner.split('/').includes('impl') &&
      !name.endsWith('.interface.ts') &&
      name !== 'index.ts') ||
    (/-(?:service|manager|model)\.tsx?$/.test(name) &&
      !isComposition(file) &&
      !file.includes('/impl/'))
  ) {
    reject(
      'TS-DIR-02',
      file,
      1,
      'Keep contracts and index.ts at the module root and move implementation files to impl/.',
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
    const declaration = new RegExp(
      `export\\s+const\\s+${name}\\s*=\\s*createServiceId<\\s*${name}\\s*>\\s*\\(\\s*\\)\\s*\\(\\s*(['"])${expectedId}\\1\\s*,?\\s*\\)`,
    );
    if (
      !typeName ||
      kebabCase(typeName) !== moduleName(file) ||
      basename(file) !== `${moduleName(file)}.interface.ts` ||
      !declaration.test(source)
    ) {
      reject(
        'TS-NAME-02',
        file,
        line,
        'Align the service interface, DI identifier, module directory and contract filename.',
      );
    }
    if (!description) {
      reject('TS-DOC-01', file, line, 'Document the service contract with a JSDoc comment.');
    }
    if (implementations.filter((implementation) => implementation.name === name).length !== 1) {
      reject(
        'TS-DIR-03',
        file,
        line,
        `Provide exactly one impl/*-service.ts implementing ${name}.`,
      );
    }
  }
  for (const { file, name } of implementations) {
    if (!contracts.some((contract) => contract.name === name)) {
      reject('TS-DIR-03', file, 1, `Declare the ${name} service contract.`);
    }
    if (basename(file) !== `${moduleName(dirname(file))}-service.ts`) {
      reject('TS-DIR-02', file, 1, 'Name the implementation impl/<module>-service.ts.');
    }
  }
}

function checkAssembly(file, source, reject) {
  const list = /export const (?:core|main|renderer)ServiceIds\s*=\s*\[([^\]]*)\]/s.exec(source);
  const ids = new Set(
    list?.[1]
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
        `Add ${match[1]} to the assembly test's service ID list.`,
      );
    }
  }
  const testPath =
    file === 'packages/core/src/register.ts'
      ? 'apps/desktop/src/renderer/services.test.ts'
      : file.replace(/\.ts$/, '.test.ts');
  const testedList =
    file === 'apps/desktop/src/main/services.ts' ? 'mainServiceIds' : 'rendererServiceIds';
  const iterates = new RegExp(`for\\s*\\(const\\s+\\w+\\s+of\\s+${testedList}\\s*\\)`);
  if (!list || !existsSync(testPath) || !iterates.test(readFileSync(testPath, 'utf8'))) {
    reject('TS-DI-01', file, 1, 'Use the service ID list in the composition test.');
  }
  if (file === 'apps/desktop/src/renderer/services.ts' && !ids.has('...coreServiceIds')) {
    reject('TS-DI-01', file, 1, 'Include coreServiceIds in the renderer assembly test.');
  }
}
