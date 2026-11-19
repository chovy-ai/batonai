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
const rows = [];
for (const module of ['daemon', 'server']) {
  for (const file of contracts(`${module}/internal`)) {
    const internalPath = file.slice(`${module}/internal/`.length).split('/');
    if (module === 'daemon' && ['app', 'infra'].includes(internalPath[0])) {
      continue;
    }
    const layered = module === 'daemon' && ['biz', 'platform'].includes(internalPath[0]);
    if (layered) {
      const [layer, group, ...rest] = internalPath;
      const parts = group === 'common' ? rest : [group, ...rest];
      if (
        parts.length !== 2 ||
        parts[1] !== `${parts[0]}.go` ||
        (layer === 'platform' && group === 'store' && rest.length !== 1)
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
    const title = layered
      ? `${module}/${internalPath.slice(0, -1).join('/')}`
      : `${module}/${match[1]}`;
    rows.push(`| ${title} | ${file} | ${dir}/${match[1]}impl/ | ${match[2]} |`);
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
  rows.push(`| ${title} | ${file} | ${target} | ${description ?? name} |`);
}
const file = 'AGENTS.md';
const start = '<!-- module-index:start -->';
const end = '<!-- module-index:end -->';
const text = readFileSync(file, 'utf8');
const block = `${start}\n| 模块 | 契约 | 实现 | 职责 |\n|---|---|---|---|\n${rows.sort().join('\n')}\n${end}`;
let updated = text.replace(new RegExp(`${start}[\\s\\S]*?${end}`), block);
updated = execFileSync('pnpm', ['exec', 'biome', 'format', '--stdin-file-path=AGENTS.md'], {
  input: updated,
  encoding: 'utf8',
});
if (process.argv.includes('--check')) {
  if (updated !== text) {
    throw new Error('Module index is stale; run make gen-index.');
  }
} else {
  writeFileSync(file, updated);
}
