import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

function contracts(dir) {
  if (!existsSync(dir)) return [];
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
    if (!match) continue;
    const dir = file.slice(0, file.lastIndexOf('/'));
    if (!existsSync(`${dir}/${match[1]}impl`)) continue;
    rows.push(`| ${module}/${match[1]} | ${file} | ${dir}/${match[1]}impl/ | ${match[2]} |`);
  }
}
function typescriptContracts(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory())
      return ['node_modules', 'out', 'release'].includes(entry.name)
        ? []
        : typescriptContracts(path);
    return path.endsWith('.interface.ts') ? [path] : [];
  });
}
for (const contract of [
  ...typescriptContracts('packages/core/src'),
  ...typescriptContracts('apps/desktop/src/main'),
]) {
  const text = readFileSync(contract, 'utf8');
  const name = text.match(/export interface (I\w+) extends BrandedService/)[1];
  const description =
    text.match(/\/\*\* ([^*]+) \*\/\s*export interface I\w+ extends BrandedService/)?.[1] ?? name;
  const implementation = contract.replace('.interface.ts', '.ts');
  const target = existsSync(implementation)
    ? implementation
    : contract.includes('core/')
      ? 'apps/desktop/src/preload/index.ts'
      : 'apps/desktop/src/main/services.ts';
  rows.push(`| ${name} | ${contract} | ${target} | ${description} |`);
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
  if (updated !== text) throw new Error('Module index is stale; run make gen-index.');
} else writeFileSync(file, updated);
