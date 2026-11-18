import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import ts from 'typescript';

let errors = 0;
function reject(file, message) {
  console.error(`${file}: ${message}`);
  errors++;
}
export function checkGoImport(owner, imported) {
  if (!imported.startsWith('github.com/chovy-ai/batonai/')) return true;
  if (/(?:daemon.*server|server.*daemon)/.test(`${owner} ${imported}`)) return false;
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
  const source = ts.createSourceFile(
    file,
    readFileSync(file, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  );
  function visit(node) {
    const specifier =
      ts.isImportDeclaration(node) || ts.isExportDeclaration(node)
        ? node.moduleSpecifier
        : ts.isCallExpression(node) &&
            (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
              node.expression.getText(source) === 'require')
          ? node.arguments[0]
          : undefined;
    if (specifier && ts.isStringLiteral(specifier)) {
      const name = specifier.text;
      const target = ts.resolveModuleName(
        name,
        resolve(file),
        { moduleResolution: ts.ModuleResolutionKind.Bundler, module: ts.ModuleKind.Preserve },
        ts.sys,
      ).resolvedModule?.resolvedFileName;
      if (target) {
        const contract = target.replace(/\.tsx?$/, '.interface.ts');
        const ownModule = dirname(resolve(file)) === dirname(target);
        const composition = /\/(register|services)\.ts$/.test(resolve(file));
        if (existsSync(contract) && !ownModule && !composition)
          reject(file, `cross-module implementation import: ${name}`);
        if (name.startsWith('@batonai/') && name.includes('/src/'))
          reject(file, `private package import: ${name}`);
      } else if (name.startsWith('@batonai/') && name.includes('/src/'))
        reject(file, `private package import: ${name}`);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
}
if (errors) process.exitCode = 1;
else console.log('Module boundaries passed.');
