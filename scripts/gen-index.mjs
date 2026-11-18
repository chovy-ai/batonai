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
    const text = readFileSync(file, 'utf8');
    const match = text.match(/\/\/ Package (\w+) ([^.\n]+)[.。]/);
    if (!match) {
      continue;
    }
    const dir = file.slice(0, file.lastIndexOf('/'));
    if (!existsSync(`${dir}/${match[1]}impl`)) {
      continue;
    }
    rows.push(`| ${module}/${match[1]} | ${file} | ${dir}/${match[1]}impl/ | ${match[2]} |`);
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
