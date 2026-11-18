import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, relative } from 'node:path';
import { domainFiles, serviceInventory } from './arch/typescript-files.mjs';

const scopes = {
  core: ['packages/core/src', 'packages/core/src/register.ts'],
  main: ['apps/desktop/src/main/services', 'apps/desktop/src/main/services.ts'],
  renderer: ['apps/desktop/src/renderer', 'apps/desktop/src/renderer/services.ts'],
};
const usage =
  'pnpm new:service <core|main|renderer> <module-name> [--model] [--manager a,b] [--dry-run]';
const kebabName = /^[a-z][a-z0-9]*(?:-[a-z][a-z0-9]*)*$/;
const pascal = (name) =>
  name
    .split('-')
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join('');

function options(args) {
  const [scope, name, ...flags] = args;
  if (!Object.hasOwn(scopes, scope) || !kebabName.test(name ?? '')) {
    throw new Error(usage);
  }
  let model = false;
  let dryRun = false;
  let managers = [];
  for (let i = 0; i < flags.length; i++) {
    switch (flags[i]) {
      case '--model':
        if (scope === 'main') {
          throw new Error('MobX models are available in core and renderer.');
        }
        model = true;
        break;
      case '--dry-run':
        dryRun = true;
        break;
      case '--manager':
        if (!flags[i + 1]) {
          throw new Error('--manager requires a comma-separated list.');
        }
        managers = flags[++i].split(',');
        if (
          managers.some((manager) => !kebabName.test(manager)) ||
          new Set(managers).size !== managers.length
        ) {
          throw new Error('Manager names must be distinct and kebab-case.');
        }
        break;
      default:
        throw new Error(`Unknown option ${flags[i]}\n${usage}`);
    }
  }
  return { scope, name, model, dryRun, managers };
}

function template({ scope, name, model, managers }, directory) {
  const title = pascal(name);
  const service = `${title}Service`;
  const contract = `I${service}`;
  const modelClass = `${title}Model`;
  const id = `${name[0]}${title.slice(1)}Service`;
  const contractPath = `../${name}.interface`;
  const managerClasses = managers.map((manager) => `${pascal(manager)}Manager`);
  const files = {
    [`${name}.interface.ts`]: `import { type BrandedService, createServiceId } from '@batonai/bedrock/di';

${
  model
    ? `export interface I${modelClass} {
  readonly ready: boolean;
}

`
    : ''
}/** TODO(new:service) Describe inputs, outputs, errors, concurrency and side effects. */
export interface ${contract} extends BrandedService {${
      model
        ? `
  readonly model: I${modelClass};
`
        : ''
    }}
export const ${contract} = createServiceId<${contract}>()('${id}');
`,
    [`impl/${name}-service.ts`]: `${managers.length ? "import { IInstantiationService } from '@batonai/bedrock/di';\n" : ''}import { Disposable } from '@batonai/bedrock/dispose';
import type { ${contract}${model ? `, I${modelClass}` : ''} } from '${contractPath}';
${model ? `import { ${modelClass} } from './${name}-model';\n` : ''}${managers.map((manager, index) => `import { ${managerClasses[index]} } from './${manager}-manager';\n`).join('')}
export class ${service} extends Disposable implements ${contract} {
  static readonly deps = [${managers.length ? 'IInstantiationService' : ''}] as const;
  declare readonly _serviceBrand: undefined;
${model ? `  readonly model: I${modelClass} = new ${modelClass}();\n` : ''}${
  managers.length
    ? `
  constructor(instantiation: IInstantiationService) {
    super();
${managerClasses.map((manager) => `    this._register(instantiation.createInstance(${manager}));\n`).join('')}  }
`
    : ''
}}
`,
    [`impl/${name}-service.test.ts`]: `import { InstantiationService, ServiceRegistry, getService } from '@batonai/bedrock/di';
import { expect, it } from 'vitest';
import { ${contract} } from '${contractPath}';
import { ${service} } from './${name}-service';
${model ? `import { expectAnemicModel } from '${relative(`${directory}/impl`, 'packages/core/src/test-support/model-assertions')}';\n` : ''}
it('creates and disposes the ${name} service', () => {
  const container = new InstantiationService(
    new ServiceRegistry().register(${contract}, ${service}),
  );
  try {
    const service = getService(container, ${contract});
    expect(service).toBeDefined();
${model ? '    expectAnemicModel(service.model);\n' : ''}  } finally {
    container.dispose();
  }
});
`,
  };
  if (scope === 'core') {
    files['index.ts'] = `export * from './${name}.interface';\n`;
  }
  if (model) {
    files[`impl/${name}-model.ts`] = `import { makeAutoObservable } from 'mobx';
import type { I${modelClass} } from '${contractPath}';

export class ${modelClass} implements I${modelClass} {
  ready = false;

  constructor() {
    makeAutoObservable(this);
  }
}
`;
  }
  for (const [index, manager] of managers.entries()) {
    files[`impl/${manager}-manager.ts`] = `import { Disposable } from '@batonai/bedrock/dispose';

export class ${managerClasses[index]} extends Disposable {
  static readonly deps = [] as const;
}
`;
  }
  return { service, contract, files };
}

function insertAfter(source, marker, line) {
  const pattern = new RegExp(`^([ \\t]*)// new:service:${marker}$`, 'gm');
  if ([...source.matchAll(pattern)].length !== 1) {
    throw new Error(`Expected one ${marker} marker.`);
  }
  return source.replace(pattern, (comment, indent) => `${comment}\n${indent}${line}`);
}

function generate(settings) {
  const { scope, name, dryRun } = settings;
  const [root, registration] = scopes[scope];
  const directory = `${root}/${name}`;
  if (existsSync(directory)) {
    throw new Error(`Module already exists: ${directory}`);
  }
  const { service, contract, files } = template(settings, directory);
  if (serviceInventory(domainFiles()).contracts.some(({ name }) => name === contract)) {
    throw new Error(`Service contract already exists: ${contract}`);
  }
  const contractImport = scope === 'core' ? '' : `/${name}.interface`;
  const importPath = `./${relative(dirname(registration), directory)}`;
  let composition = readFileSync(registration, 'utf8');
  composition = insertAfter(composition, 'register', `.register(${contract}, ${service})`);
  composition = insertAfter(composition, 'ids', `${contract},`);
  composition = `import { ${contract} } from '${importPath}${contractImport}';\nimport { ${service} } from '${importPath}/impl/${name}-service';\n${composition}`;

  const edits = new Map([[registration, composition]]);
  if (scope === 'core') {
    const index = `${root}/index.ts`;
    edits.set(
      index,
      insertAfter(readFileSync(index, 'utf8'), 'exports', `export * from './${name}';`),
    );
  }
  const created = Object.keys(files).map((file) => `${directory}/${file}`);
  if (dryRun) {
    console.log([...created, ...edits.keys(), 'AGENTS.md'].join('\n'));
    return;
  }

  const originals = new Map(
    [...edits.keys(), 'AGENTS.md'].map((file) => [file, readFileSync(file)]),
  );
  mkdirSync(directory);
  try {
    mkdirSync(`${directory}/impl`);
    for (const [file, content] of Object.entries(files)) {
      writeFileSync(`${directory}/${file}`, content);
    }
    for (const [file, content] of edits) {
      writeFileSync(file, content);
    }
    execFileSync('pnpm', ['exec', 'biome', 'check', '--write', ...created, ...edits.keys()], {
      stdio: 'inherit',
    });
    execFileSync('make', ['gen-index'], { stdio: 'inherit' });
  } catch (error) {
    for (const [file, content] of originals) {
      writeFileSync(file, content);
    }
    rmSync(directory, { recursive: true, force: true });
    throw error;
  }
  console.log(`Created ${directory}. Replace TODO(new:service) in the contract with its behavior.`);
}

function run(settings) {
  if (settings.dryRun) {
    return generate(settings);
  }
  const lock = 'node_modules/.batonai-new-service';
  try {
    mkdirSync(lock);
  } catch (error) {
    if (error.code === 'EEXIST') {
      throw new Error('Another service scaffold is in progress.');
    }
    throw error;
  }
  try {
    generate(settings);
  } finally {
    rmdirSync(lock);
  }
}

try {
  if (process.argv.includes('--help')) {
    console.log(usage);
  } else {
    run(options(process.argv.slice(2)));
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
