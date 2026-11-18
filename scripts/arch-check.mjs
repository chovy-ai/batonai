import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { createScanner, SyntaxKind } from 'typescript/unstable/ast';

let errors = 0;
function reject(file, message) {
  console.error(`${file}: ${message}`);
  errors++;
}
export function checkGoImport(owner, imported) {
  if (!imported.startsWith('github.com/chovy-ai/batonai/')) return true;
  const prefix = 'github.com/chovy-ai/batonai/';
  const from = owner.slice(prefix.length).split('/')[0];
  const to = imported.slice(prefix.length).split('/')[0];
  if (
    (from === 'daemon' && to === 'server') ||
    (from === 'server' && to === 'daemon') ||
    (from === 'shared' && to !== 'shared')
  )
    return false;
  if (!/\/[^/]*impl(?:\/|$)/.test(imported)) return true;
  const implementation = imported.match(/^(.*\/[^/]*impl)(?:\/|$)/)[1];
  return (
    owner.includes('/cmd/') ||
    owner === implementation ||
    owner === `${implementation}_test` ||
    owner.startsWith(`${implementation}/`)
  );
}
for (const module of ['shared', 'daemon', 'server']) {
  if (!existsSync(`${module}/internal`) && !existsSync(`${module}/gen`)) continue;
  const json = execFileSync('go', ['list', '-json', `./${module}/...`], { encoding: 'utf8' });
  const packages = JSON.parse(`[${json.trim().replace(/}\s*\n{/g, '},{')}]`);
  for (const pkg of packages) {
    for (const imported of [
      ...(pkg.Imports ?? []),
      ...(pkg.TestImports ?? []),
      ...(pkg.XTestImports ?? []),
    ]) {
      if (!checkGoImport(pkg.ImportPath, imported))
        reject(pkg.ImportPath, `implementation import: ${imported}`);
    }
  }
}
function walk(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (['node_modules', 'out', 'release'].includes(entry.name)) return [];
    const path = `${dir}/${entry.name}`;
    return entry.isDirectory() ? walk(path) : /\.tsx?$/.test(path) ? [path] : [];
  });
}
for (const file of [...walk('apps'), ...walk('packages')]) {
  // bedrock is the migrated infrastructure library; it is not a domain service module.
  if (file.startsWith('packages/bedrock/') || file.startsWith('packages/proto/')) continue;
  const scanner = createScanner(true, undefined, readFileSync(file, 'utf8'));
  const tokens = [];
  for (let kind = scanner.scan(); kind !== SyntaxKind.EndOfFile; kind = scanner.scan()) {
    tokens.push({ kind, text: scanner.getTokenValue() || scanner.getTokenText() });
  }
  for (let i = 0; i < tokens.length; i++) {
    if (
      ![SyntaxKind.ImportKeyword, SyntaxKind.ExportKeyword].includes(tokens[i].kind) &&
      tokens[i].text !== 'require'
    )
      continue;
    for (let j = i + 1; j < tokens.length && tokens[j].kind !== SyntaxKind.SemicolonToken; j++) {
      if (tokens[j].kind !== SyntaxKind.StringLiteral) continue;
      const name = tokens[j].text;
      if (name.startsWith('@batonai/') && name.includes('/src/'))
        reject(file, `private package import: ${name}`);
      if (!name.startsWith('.')) break;
      const path = resolve(dirname(file), name);
      const typedPath = path.replace(/\.(?:js|jsx)$/, '.ts');
      const target = [typedPath, path, `${path}.ts`, `${path}.tsx`, `${path}/index.ts`].find(
        (p) => existsSync(p) && /\.tsx?$/.test(p),
      );
      if (!target) break;
      const contract = target.replace(/\.tsx?$/, '.interface.ts');
      const sameDirectory = dirname(resolve(file)) === dirname(target);
      const ownModule =
        sameDirectory &&
        (!dirname(file).endsWith('/services') ||
          basename(file).replace(/\.test\.tsx?$/, '.ts') === basename(target));
      const contractExport =
        tokens[i].kind === SyntaxKind.ExportKeyword && file.endsWith('/index.ts');
      const composition = /\/(register|services)\.ts$/.test(resolve(file));
      if (
        existsSync(contract) &&
        (!ownModule || contractExport || file.endsWith('.interface.ts')) &&
        !composition
      )
        reject(file, `cross-module implementation import: ${name}`);
      break;
    }
  }
}
if (errors) process.exitCode = 1;
else console.log('Module boundaries passed.');
