import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkGoLayers } from './go-layers.mjs';

const scanner = fileURLToPath(new URL('./goscan/main.go', import.meta.url));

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
  const checkedImports = new Set();
  const layeredFiles = new Set();
  const checkedPackages = new Set();
  for (const module of ['shared', 'daemon', 'server', 'devtools']) {
    if (!existsSync(`${module}/go.mod`)) {
      continue;
    }
    const builds = ['daemon', 'devtools'].includes(module) ? [[], ['-tags', 'dev']] : [[]];
    for (const tags of builds) {
      for (const pkg of listPackages(module, tags)) {
        collectDaemonSources(pkg, layeredFiles, checkedPackages.has(pkg.ImportPath), reject);
        checkedPackages.add(pkg.ImportPath);
        checkPackageImports(pkg, checkedImports, reject);
      }
    }
  }
  checkGoLayers([...layeredFiles], reject, scanner);
}

function collectDaemonSources(pkg, files, checked, reject) {
  if (!pkg.ImportPath.startsWith('github.com/chovy-ai/batonai/daemon/internal/')) {
    return;
  }
  if (!/\/internal\/(app|biz|platform|infra)(?:\/|$)/.test(pkg.ImportPath)) {
    if (!checked) {
      reject(
        'GO-DIR-01',
        relative('.', pkg.Dir),
        1,
        'Place daemon modules under app, biz, platform, or infra.',
      );
    }
    return;
  }
  const fields = ['GoFiles', 'CgoFiles', 'TestGoFiles', 'XTestGoFiles'];
  for (const name of fields.flatMap((key) => pkg[key] ?? [])) {
    files.add(relative('.', `${pkg.Dir}/${name}`));
  }
}

function listPackages(module, tags) {
  const json = execFileSync('go', ['list', '-json', ...tags, `./${module}/...`], {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
  return json.trim() ? JSON.parse(`[${json.trim().replace(/^}\n(?={)/gm, '},\n')}]`) : [];
}

function checkPackageImports(pkg, checked, reject) {
  if (pkg.ImportPath.startsWith('github.com/chovy-ai/batonai/daemon/cmd/')) {
    for (const imported of pkg.Imports ?? []) {
      if (imported === 'os/exec' || imported.startsWith('github.com/chovy-ai/batonai/devtools/')) {
        reject(
          'GO-EXEC',
          pkg.ImportPath,
          1,
          'Use the daemon process contract. Devtools may be used by tests only.',
        );
      }
    }
  }
  for (const imported of [
    ...(pkg.Imports ?? []),
    ...(pkg.TestImports ?? []),
    ...(pkg.XTestImports ?? []),
  ]) {
    const key = `${pkg.ImportPath} ${imported}`;
    if (!checked.has(key) && !checkGoImport(pkg.ImportPath, imported)) {
      reject(
        'GO-IMPORT',
        pkg.ImportPath,
        1,
        `Import the module contract instead of ${imported}. See docs/architecture.md §7.2.`,
      );
    }
    checked.add(key);
  }
}
