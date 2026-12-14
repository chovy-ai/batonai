import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { domainFiles, matchingService, serviceInventory } from './arch/typescript-files.mjs';

function contracts(dir) {
  if (!existsSync(dir)) {
    return [];
  }
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = `${dir}/${entry.name}`;
    return entry.isDirectory()
      ? contracts(file)
      : file.endsWith(`/${entry.name.replace('.go', '')}.go`) &&
          !file.includes('impl/') &&
          !file.includes('test/')
        ? [file]
        : [];
  });
}

function daemonModuleRows() {
  const root = 'daemon/internal/modules';
  if (!existsSync(root)) {
    return [];
  }
  const out = [];
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) {
      continue;
    }
    const contractDir = `${root}/${entry.name}/contract`;
    const implDir = `${root}/${entry.name}/internal`;
    if (!existsSync(contractDir) || !existsSync(implDir)) {
      continue;
    }
    const files = readdirSync(contractDir)
      .filter((name) => name.endsWith('.go') && !name.endsWith('_test.go'))
      .sort();
    for (const name of files) {
      const text = readFileSync(`${contractDir}/${name}`, 'utf8');
      const match = text.match(/\/\/ Package contract ([^.\n]+)[.。]/);
      if (match) {
        out.push(`| daemon/modules/${entry.name} | ${contractDir}/ | ${implDir}/ | ${match[1]} |`);
        break;
      }
    }
  }
  return out;
}

// Business modules of each cloud server service: server/internal/<service>/modules/<module>/contract.
function serverModuleRows() {
  const root = 'server/internal';
  if (!existsSync(root)) {
    return [];
  }
  const out = [];
  for (const service of readdirSync(root, { withFileTypes: true })) {
    const modulesDir = `${root}/${service.name}/modules`;
    if (!service.isDirectory() || !existsSync(modulesDir)) {
      continue;
    }
    for (const entry of readdirSync(modulesDir, { withFileTypes: true })) {
      const contractDir = `${modulesDir}/${entry.name}/contract`;
      const implDir = `${modulesDir}/${entry.name}/internal`;
      if (!entry.isDirectory() || !existsSync(contractDir) || !existsSync(implDir)) {
        continue;
      }
      const files = readdirSync(contractDir)
        .filter((name) => name.endsWith('.go') && !name.endsWith('_test.go'))
        .sort();
      for (const name of files) {
        const match = readFileSync(`${contractDir}/${name}`, 'utf8').match(
          /\/\/ Package contract ([^.\n]+)[.。]/,
        );
        if (match) {
          out.push(
            `| server/${service.name}/${entry.name} | ${contractDir}/ | ${implDir}/ | ${match[1]} |`,
          );
          break;
        }
      }
    }
  }
  return out;
}

const domainRows = {
  'daemon/AGENTS.md': daemonModuleRows(),
  'server/AGENTS.md': serverModuleRows(),
  'sandboxes/AGENTS.md': [],
  'frontend/AGENTS.md': [],
};

for (const module of ['daemon', 'server', 'sandboxes']) {
  for (const file of contracts(`${module}/internal`)) {
    const internalPath = file.slice(`${module}/internal/`.length).split('/');
    if (module === 'daemon' && ['gateway', 'modules', 'shared'].includes(internalPath[0])) {
      continue;
    }
    const layered = module === 'daemon' && internalPath[0] === 'infra';
    if (layered) {
      const [layer, group, ...rest] = internalPath;
      const parts = group === 'common' ? rest : [group, ...rest];
      if (
        parts.length !== 2 ||
        parts[1] !== `${parts[0]}.go` ||
        (layer === 'infra' && group === 'store' && rest.length !== 1)
      ) {
        continue;
      }
    }
    const text = readFileSync(file, 'utf8');
    const match = text.match(/\/\/ Package (\w+) ([^.\n]+)[.。]/);
    if (!match) {
      continue;
    }
    const dir = file.slice(0, file.lastIndexOf('/'));
    if (!existsSync(`${dir}/${match[1]}impl`)) {
      continue;
    }
    const title =
      layered || module === 'sandboxes'
        ? `${module}/${internalPath.slice(0, -1).join('/')}`
        : `${module}/${match[1]}`;
    domainRows[`${module}/AGENTS.md`].push(
      `| ${title} | ${file} | ${dir}/${match[1]}impl/ | ${match[2]} |`,
    );
  }
}

const { contracts: services, implementations } = serviceInventory(domainFiles());
for (const { file, name, description } of services) {
  const target = implementations.find((implementation) =>
    matchingService({ file, name }, implementation),
  )?.file;
  if (!target) {
    throw new Error(`Missing implementation for ${name}`);
  }
  const title =
    services.filter((service) => service.name === name).length > 1
      ? name + (file.includes('/src/main/') ? ' (main)' : ' (renderer)')
      : name;
  domainRows['frontend/AGENTS.md'].push(
    `| ${title} | ${file} | ${target} | ${description ?? name} |`,
  );
}

const start = '<!-- module-index:start -->';
const end = '<!-- module-index:end -->';
const checkOnly = process.argv.includes('--check');
const stale = [];

for (const [file, rows] of Object.entries(domainRows)) {
  const text = readFileSync(file, 'utf8');
  const block = `${start}\n| Module | Contract | Implementation | Responsibility |\n|---|---|---|---|\n${rows.sort().join('\n')}\n${end}`;
  const replaced = text.replace(new RegExp(`${start}[\\s\\S]*?${end}`), block);
  const updated = execFileSync('pnpm', ['exec', 'biome', 'format', '--stdin-file-path', file], {
    input: replaced,
    encoding: 'utf8',
  });
  if (checkOnly) {
    if (updated !== text) {
      stale.push(file);
    }
  } else {
    writeFileSync(file, updated);
  }
}

if (stale.length > 0) {
  throw new Error(`Module index is stale in ${stale.join(', ')}; run make gen-index.`);
}
