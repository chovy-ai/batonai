import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { domainFiles, serviceInventory } from './arch/typescript-files.mjs';
import {
  insertAfter,
  kebabName,
  pascal,
  serviceTemplate,
  withScaffoldLock,
} from './new-service.mjs';

const usage = 'pnpm new:feature <name> [--dry-run]';
const example = 'packages/features/daemon-status';
const desktop = 'apps/desktop/package.json';
const composition = 'apps/desktop/src/renderer/services.ts';
const lockfile = 'pnpm-lock.yaml';

function featureFiles(name, title, contract, service) {
  const manifest = JSON.parse(readFileSync(`${example}/package.json`, 'utf8'));
  manifest.name = `@batonai/feature-${name}`;
  delete manifest.dependencies['@batonai/data-service'];
  delete manifest.dependencies['@batonai/ui'];
  const idList = `${name[0]}${title.slice(1)}ServiceIds`;
  const jobs = `${name[0]}${title.slice(1)}Jobs`;
  return {
    'package.json': `${JSON.stringify(manifest, null, 2)}\n`,
    'tsconfig.json': readFileSync(`${example}/tsconfig.json`, 'utf8'),
    'vitest.config.ts': readFileSync(`${example}/vitest.config.ts`, 'utf8'),
    'src/env.d.ts': readFileSync(`${example}/src/env.d.ts`, 'utf8'),
    'src/test-support/setup.ts': readFileSync(`${example}/src/test-support/setup.ts`, 'utf8'),
    'src/index.ts': `export * from './${name}/${name}.interface';\n`,
    'src/register.ts': `import { defineModule, type ServiceRegistry } from '@batonai/bedrock/di';
import type { JobContribution } from '@batonai/infra';
import { ${contract} } from './${name}/${name}.interface';
import { ${service} } from './${name}/impl/${name}-service';

type RequiredServices = 'instantiation';
type FeatureServices = (typeof ${idList})[number]['name'];
type FeatureRegistration = ReturnType<
  typeof defineModule<RequiredServices, RequiredServices | FeatureServices, FeatureServices>
>;

export const configure${title}Feature: FeatureRegistration = defineModule(
  (registry: ServiceRegistry<RequiredServices>) => registry
    // new:service:register
    .register(${contract}, ${service}),
);

export const ${idList} = [
  ${contract},
  // new:service:ids
] as const;
export const ${jobs}: readonly JobContribution[] = [];
`,
    'src/views/index.ts': `export { ${title}Panel } from './${name}-panel';\n`,
    [`src/views/${name}-panel.tsx`]: `import { useService } from '@batonai/bedrock/di/react';
import { observer } from 'mobx-react-lite';
import { ${contract} } from '../${name}/${name}.interface';
import styles from './${name}-panel.module.css';

export const ${title}Panel = observer(function ${title}Panel() {
  const { ready } = useService(${contract}).model;
  return <section className={styles.panel} aria-busy={!ready} />;
});
`,
    [`src/views/${name}-panel.module.css`]: '.panel { min-width: 0; }\n',
  };
}

function integrate(name, title) {
  const identifier = `${name[0]}${title.slice(1)}`;
  const register = `configure${title}Feature`;
  const ids = `${identifier}ServiceIds`;
  const jobs = `${identifier}Jobs`;
  const pkg = JSON.parse(readFileSync(desktop, 'utf8'));
  pkg.dependencies[`@batonai/feature-${name}`] = 'workspace:*';
  let source = readFileSync(composition, 'utf8');
  const target = /^(\s*)return new InstantiationService\((\w+)\);$/m;
  if (!target.test(source)) {
    throw new Error('Could not locate the renderer container assembly.');
  }
  source = source.replace(
    target,
    (_, indent, previous) =>
      `${indent}const with${title} = ${register}(${previous});\n${indent}return new InstantiationService(with${title});`,
  );
  source = insertAfter(source, 'ids', `...${ids},`, 'feature');
  source = insertAfter(source, 'jobs', `...${jobs},`, 'feature');
  source = `import { ${register}, ${ids}, ${jobs} } from '@batonai/feature-${name}/register';\n${source}`;
  return { [desktop]: `${JSON.stringify(pkg, null, 2)}\n`, [composition]: source };
}

function generate(name, dryRun) {
  const root = `packages/features/${name}`;
  if (existsSync(root)) {
    throw new Error(`Feature already exists: ${root}`);
  }
  const title = pascal(name);
  const {
    contract,
    service,
    files: services,
  } = serviceTemplate({
    scope: `feature:${name}`,
    name,
    model: true,
    managers: [],
  });
  if (serviceInventory(domainFiles()).contracts.some((entry) => entry.name === contract)) {
    throw new Error(`Service contract already exists: ${contract}`);
  }
  const files = {
    ...featureFiles(name, title, contract, service),
    ...Object.fromEntries(
      Object.entries(services).map(([path, content]) => [`src/${name}/${path}`, content]),
    ),
  };
  const created = Object.keys(files).map((file) => `${root}/${file}`);
  if (dryRun) {
    console.log([...created, desktop, composition, lockfile, 'AGENTS.md'].join('\n'));
    return;
  }

  const edits = integrate(name, title);
  const originals = [desktop, composition, lockfile, 'AGENTS.md'].map((file) => [
    file,
    readFileSync(file),
  ]);
  mkdirSync(root);
  try {
    for (const [file, content] of Object.entries(files)) {
      const path = `${root}/${file}`;
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, content);
    }
    for (const [file, content] of Object.entries(edits)) {
      writeFileSync(file, content);
    }
    execFileSync('pnpm', ['exec', 'biome', 'check', '--write', ...created, ...Object.keys(edits)], {
      stdio: 'inherit',
    });
    execFileSync('pnpm', ['install', '--offline', '--ignore-scripts'], { stdio: 'inherit' });
    execFileSync('make', ['gen-index'], { stdio: 'inherit' });
  } catch (error) {
    for (const [file, content] of originals) {
      writeFileSync(file, content);
    }
    rmSync(root, { recursive: true, force: true });
    throw error;
  }
  console.log(`Created ${root}. Replace TODO(new:service) in the contract with its behavior.`);
}

try {
  const [name, ...flags] = process.argv.slice(2);
  if (name === '--help') {
    console.log(usage);
  } else if (!kebabName.test(name ?? '') || flags.some((flag) => flag !== '--dry-run')) {
    throw new Error(usage);
  } else if (flags.includes('--dry-run')) {
    generate(name, true);
  } else {
    withScaffoldLock(() => generate(name, false));
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
