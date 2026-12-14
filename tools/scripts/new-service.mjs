import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { domainFiles, serviceInventory } from './arch/typescript-files.mjs';

const scopes = {
  infra: ['frontend/packages/infra/src', 'frontend/packages/infra/src/register.ts'],
  'session-base': [
    'frontend/packages/session-base/src',
    'frontend/packages/session-base/src/register.ts',
  ],
  'data-service': [
    'frontend/packages/data-service/src',
    'frontend/packages/data-service/src/register.ts',
  ],
  main: ['frontend/apps/desktop/src/main/services', 'frontend/apps/desktop/src/main/services.ts'],
  renderer: [
    'frontend/apps/desktop/src/renderer',
    'frontend/apps/desktop/src/renderer/services.ts',
  ],
};
const usage =
  'pnpm new:service <infra|data-service|session-base|feature:<name>|main|renderer> <module-name> [--model] [--manager a,b] [--dry-run]';
export const kebabName = /^[a-z][a-z0-9]*(?:-[a-z][a-z0-9]*)*$/;
export const pascal = (name) =>
  name
    .split('-')
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join('');

function scopeOptions(args) {
  const [scope, input, ...flags] = args;
  const feature = scope?.startsWith('feature:') ? scope.slice('feature:'.length) : undefined;
  if (
    (!Object.hasOwn(scopes, scope) && !kebabName.test(feature ?? '')) ||
    !kebabName.test(input ?? '')
  ) {
    throw new Error(usage);
  }
  const name = scope === 'data-service' && !input.endsWith('-data') ? `${input}-data` : input;
  return { scope, feature, name, flags };
}

function options(args) {
  const { scope, feature, name, flags } = scopeOptions(args);
  let model = false;
  let dryRun = false;
  let managers = [];
  for (let i = 0; i < flags.length; i++) {
    switch (flags[i]) {
      case '--model':
        if (!feature && scope !== 'renderer' && scope !== 'session-base') {
          throw new Error('MobX models are available in session-base, features and renderer.');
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
  return { scope, feature, name, model, dryRun, managers };
}

export function serviceTemplate({ scope, name, model, managers }) {
  const title = pascal(name);
  const service = `${title}Service`;
  const contract = `I${service}`;
  const modelClass = `${title}Model`;
  const id = `${name[0]}${title.slice(1)}Service`;
  const contractPath = `../contract/${name}.interface`;
  const managerClasses = managers.map((manager) => `${pascal(manager)}Manager`);
  const files = {
    [`contract/${name}.interface.ts`]: `import { type BrandedService, createServiceId } from '@batonai/bedrock/di';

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
    [`internal/${name}-service.ts`]: `${managers.length ? "import { IInstantiationService } from '@batonai/bedrock/di';\n" : ''}import { Disposable } from '@batonai/bedrock/dispose';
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
    [`internal/${name}-service.test.ts`]: `import { InstantiationService, ServiceRegistry, getService } from '@batonai/bedrock/di';
import { expect, it } from 'vitest';
import { ${contract} } from '${contractPath}';
import { ${service} } from './${name}-service';
it('creates and disposes the ${name} service', () => {
  const container = new InstantiationService(
    new ServiceRegistry().register(${contract}, ${service}),
  );
  try {
    const service = getService(container, ${contract});
    expect(service).toBeDefined();
${model ? '    expect(service.model.ready).toBe(false);\n' : ''}  } finally {
    container.dispose();
  }
});
`,
  };
  if (scope === 'data-service') {
    files[`internal/${name}-mapper.ts`] = `export function map${title}<Value>(value: Value): Value {
  return value;
}
`;
    files[`internal/${name}-mapper.test.ts`] = `import { expect, it } from 'vitest';
import { map${title} } from './${name}-mapper';

it('maps the source value', () => {
  expect(map${title}(42)).toBe(42);
});
`;
  }
  if (model) {
    files[`internal/${name}-model.ts`] = `import { makeAutoObservable } from 'mobx';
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
    files[`internal/${manager}-manager.ts`] =
      `import { Disposable } from '@batonai/bedrock/dispose';

export class ${managerClasses[index]} extends Disposable {
  static readonly deps = [] as const;
}
`;
  }
  return { service, contract, files };
}

export function insertAfter(source, marker, line, command = 'service') {
  const pattern = new RegExp(`^([ \\t]*)// new:${command}:${marker}$`, 'gm');
  if ([...source.matchAll(pattern)].length !== 1) {
    throw new Error(`Expected one ${marker} marker.`);
  }
  return source.replace(pattern, (comment, indent) => `${comment}\n${indent}${line}`);
}

function generate(settings) {
  const { scope, feature, name, dryRun } = settings;
  const root = feature ? `frontend/packages/features/${feature}/src` : scopes[scope][0];
  const registration = feature ? `${root}/register.ts` : scopes[scope][1];
  if (!existsSync(registration)) {
    throw new Error(`Unknown service scope: ${scope}`);
  }
  const directory = `${root}/${name}`;
  if (existsSync(directory)) {
    throw new Error(`Module already exists: ${directory}`);
  }
  const { service, contract, files } = serviceTemplate(settings);
  if (serviceInventory(domainFiles()).contracts.some(({ name }) => name === contract)) {
    throw new Error(`Service contract already exists: ${contract}`);
  }
  const contractImport = `/contract/${name}.interface`;
  const importPath = `./${relative(dirname(registration), directory)}`;
  let composition = readFileSync(registration, 'utf8');
  composition = insertAfter(composition, 'register', `.register(${contract}, ${service})`);
  composition = insertAfter(composition, 'ids', `${contract},`);
  composition = `import { ${contract} } from '${importPath}${contractImport}';\nimport { ${service} } from '${importPath}/internal/${name}-service';\n${composition}`;

  const edits = new Map([[registration, composition]]);
  if (scope === 'infra' || scope === 'data-service' || scope === 'session-base') {
    const index = `${root}/index.ts`;
    edits.set(
      index,
      insertAfter(
        readFileSync(index, 'utf8'),
        'exports',
        `export * from './${name}/contract/${name}.interface';`,
      ),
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
    mkdirSync(`${directory}/contract`);
    mkdirSync(`${directory}/internal`);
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

export function withScaffoldLock(action) {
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
    return action();
  } finally {
    rmdirSync(lock);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {
    if (process.argv.includes('--help')) {
      console.log(usage);
    } else {
      const settings = options(process.argv.slice(2));
      if (settings.dryRun) {
        generate(settings);
      } else {
        withScaffoldLock(() => generate(settings));
      }
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
