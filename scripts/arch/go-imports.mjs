import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

export function checkGoImport(owner, imported) {
  if (!imported.startsWith('github.com/chovy-ai/batonai/')) {
    return true;
  }
  const prefix = 'github.com/chovy-ai/batonai/';
  const from = owner.slice(prefix.length).split('/')[0];
  const to = imported.slice(prefix.length).split('/')[0];
  if (
    (from === 'daemon' && to === 'server') ||
    (from === 'server' && to === 'daemon') ||
    (from === 'shared' && to !== 'shared')
  ) {
    return false;
  }
  if (!/\/[^/]*impl(?:\/|$)/.test(imported)) {
    return true;
  }
  const implementation = imported.match(/^(.*\/[^/]*impl)(?:\/|$)/)[1];
  return (
    owner.includes('/cmd/') ||
    owner === implementation ||
    owner === `${implementation}_test` ||
    owner.startsWith(`${implementation}/`)
  );
}
export function checkGoModules(reject) {
  for (const module of ['shared', 'daemon', 'server']) {
    if (!existsSync(`${module}/internal`) && !existsSync(`${module}/gen`)) {
      continue;
    }
    const json = execFileSync('go', ['list', '-json', `./${module}/...`], { encoding: 'utf8' });
    const packages = JSON.parse(`[${json.trim().replace(/}\s*\n{/g, '},{')}]`);
    for (const pkg of packages) {
      for (const imported of [
        ...(pkg.Imports ?? []),
        ...(pkg.TestImports ?? []),
        ...(pkg.XTestImports ?? []),
      ]) {
        if (!checkGoImport(pkg.ImportPath, imported)) {
          reject(
            'GO-IMPORT',
            pkg.ImportPath,
            1,
            `Import the module contract instead of ${imported}.`,
          );
        }
      }
    }
  }
}
