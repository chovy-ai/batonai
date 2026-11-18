import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, resolve, sep } from 'node:path';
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
const uiPackage = 'packages/ui';
const uiPath = resolve(uiPackage);
const uiManifest = JSON.parse(readFileSync(`${uiPackage}/package.json`, 'utf8'));
const uiEntries = new Set(
  Object.keys(uiManifest.exports).map((entry) => `@batonai/ui${entry.slice(1)}`),
);
const uiLibraries =
  /^(?:lucide-react|shadcn(?:-ui)?|@shadcn\/[^/]+|radix-ui|@radix-ui\/[^/]+|@base-ui\/[^/]+)(?:\/|$)/;
const excludedUiLibrary = /^@nextop-os\//;

const uiApplicationSource = /^apps\/(?:[^/]+\/src\/renderer\/|web\/src\/)/;
const uiPackageStyleSource = /^packages\/ui\/(?:src|stories|\.storybook)\//;
const colorProperty =
  /^(?:color|background(?:-color|Color)?|(?:border|outline|accent|caret|text-decoration)(?:-color|Color)|fill|stroke)$/i;
const colorLiteral =
  /#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{4}|[\da-f]{3})(?![\w-])|\b(?:rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch|color|color-mix)\(/i;
const defaultColorUtility =
  /(?:^|[\s:])(?:bg|text|border|divide|outline|ring|ring-offset|fill|stroke|accent|caret|decoration|from|via|to|shadow)-(?:black|white|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d+)(?=$|[\s/"'!])/;
const namedColorException = /^(?:currentcolor|transparent|none|inherit|initial|unset|revert)$/i;

function checkUiColor(file, value, property) {
  const namedColor =
    colorProperty.test(property ?? '') &&
    /^[a-z]+$/i.test(value) &&
    !namedColorException.test(value);
  if (colorLiteral.test(value) || defaultColorUtility.test(value) || namedColor) {
    reject(file, `use a semantic UI color token: ${value}`);
  }
}

const radiusProperty = /^(?:border(?:-[a-z]+)*-radius|border(?:[A-Z][a-z]+)*Radius)$/;
const radiusTierValue = /^(?:0|var\(--baton-radius-[\w-]+\))$/;
const radiusUtility =
  /^rounded(?:-(?:s|e|t|r|b|l|ss|se|es|ee|tl|tr|br|bl))?(?:-(none|xs|sm|md|lg|xl|full|\(--baton-radius-[\w-]+\)))?$/;

function checkUiRadius(file, value, property) {
  if (radiusProperty.test(property ?? '')) {
    if (!value.split(/\s+|\s*\/\s*/).every((part) => radiusTierValue.test(part))) {
      reject(file, `use a shared radius tier: ${value}`);
    }
    return;
  }
  for (const word of value.split(/\s+/)) {
    const utility = word.split(':').pop().replace(/^!|!$/g, '');
    if (!utility.startsWith('rounded')) continue;
    const match = utility.match(radiusUtility);
    if (!match?.[1]) reject(file, `use a shared radius tier: ${word}`);
  }
}

function checkUiImport(file, name) {
  if (excludedUiLibrary.test(name)) {
    reject(file, `excluded UI library import: ${name}`);
    return;
  }
  if (file.startsWith(`${uiPackage}/`)) return;
  if (uiLibraries.test(name)) {
    reject(file, `UI library import belongs in ${uiPackage}: ${name}`);
  } else if (name.startsWith('@batonai/ui/') && !uiEntries.has(name)) {
    reject(file, `use a public @batonai/ui import: ${name}`);
  } else if (name.startsWith('.')) {
    const path = resolve(dirname(file), name);
    if (path === uiPath || path.startsWith(uiPath + sep)) {
      reject(file, `use a public @batonai/ui import: ${name}`);
    }
  }
}

function checkUiDependencies(file) {
  const sharedUi = file === `${uiPackage}/package.json`;
  const manifest = sharedUi ? uiManifest : JSON.parse(readFileSync(file, 'utf8'));
  for (const field of [
    'dependencies',
    'devDependencies',
    'peerDependencies',
    'optionalDependencies',
  ]) {
    for (const [name, version] of Object.entries(manifest[field] ?? {})) {
      const alias = version.match(/^npm:((?:@[^/]+\/)?[^@]+)(?:@|$)/)?.[1];
      const dependency = alias ?? name;
      if (excludedUiLibrary.test(name) || excludedUiLibrary.test(dependency)) {
        reject(file, `excluded UI library dependency: ${dependency}`);
      } else if (!sharedUi && (uiLibraries.test(name) || uiLibraries.test(dependency))) {
        reject(file, `UI library dependency belongs in ${uiPackage}: ${dependency}`);
      }
    }
  }
}

function walk(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (
      ['node_modules', 'out', 'release', 'dist', '.turbo', 'storybook-static'].includes(entry.name)
    )
      return [];
    const path = `${dir}/${entry.name}`;
    return entry.isDirectory() ? walk(path) : [path];
  });
}

function moduleLiteral(token) {
  if ([SyntaxKind.StringLiteral, SyntaxKind.NoSubstitutionTemplateLiteral].includes(token?.kind))
    return token.text;
}

function moduleSpecifier(tokens, index) {
  const token = tokens[index];
  const next = tokens[index + 1];
  if (token.kind === SyntaxKind.ImportKeyword) {
    if (next?.kind === SyntaxKind.OpenParenToken) return moduleLiteral(tokens[index + 2]);
    if (next?.kind === SyntaxKind.DotToken) return;
    const sideEffect = moduleLiteral(next);
    if (sideEffect !== undefined) return sideEffect;
  } else if (token.kind === SyntaxKind.ExportKeyword) {
    const clause = next?.kind === SyntaxKind.TypeKeyword ? tokens[index + 2] : next;
    if (![SyntaxKind.OpenBraceToken, SyntaxKind.AsteriskToken].includes(clause?.kind)) return;
  } else if (token.kind === SyntaxKind.Identifier && token.text === 'require') {
    if (next?.kind === SyntaxKind.OpenParenToken) return moduleLiteral(tokens[index + 2]);
    return;
  } else {
    return;
  }

  for (let i = index + 1; i < tokens.length; i++) {
    const kind = tokens[i].kind;
    if (
      [SyntaxKind.SemicolonToken, SyntaxKind.ImportKeyword, SyntaxKind.ExportKeyword].includes(kind)
    )
      break;
    if (kind === SyntaxKind.FromKeyword) {
      const path = moduleLiteral(tokens[i + 1]);
      if (path !== undefined) return path;
    }
  }
}

checkUiDependencies('package.json');
for (const file of [...walk('apps'), ...walk('packages')]) {
  if (basename(file) === 'package.json') {
    checkUiDependencies(file);
    continue;
  }
  const checkTokenOverride = uiApplicationSource.test(file);
  const checkColor =
    (checkTokenOverride || uiPackageStyleSource.test(file)) &&
    file !== `${uiPackage}/src/tokens.css`;
  if (file.endsWith('.css')) {
    const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, quoted, unquoted] of css.matchAll(
      /@import\s+(?:url\(\s*)?(?:["']([^"']+)["']|([^\s);]+))/gi,
    )) {
      checkUiImport(file, quoted ?? unquoted);
    }
    if (checkColor) {
      for (const [, property, value] of css.matchAll(/[;{]\s*([\w-]+)\s*:\s*([^;{}]+)/g)) {
        checkUiColor(file, value.trim(), property);
        checkUiRadius(file, value.trim(), property);
        if (checkTokenOverride && property.startsWith('--baton-')) {
          reject(file, `define shared tokens in packages/ui/src/tokens.css: ${property}`);
        }
      }
      for (const [, utilities] of css.matchAll(/@apply\s+([^;]+)/g)) {
        checkUiColor(file, utilities.trim());
        checkUiRadius(file, utilities.trim());
      }
    }
    continue;
  }
  if (!/\.[cm]?[jt]sx?$/.test(file)) continue;
  // bedrock is the migrated infrastructure library; it is not a domain service module.
  const checkServiceBoundary =
    /\.tsx?$/.test(file) &&
    !file.startsWith('packages/bedrock/') &&
    !file.startsWith('packages/proto/');
  const scanner = createScanner(true, undefined, readFileSync(file, 'utf8'));
  const tokens = [];
  for (let kind = scanner.scan(); kind !== SyntaxKind.EndOfFile; kind = scanner.scan()) {
    tokens.push({ kind, text: scanner.getTokenValue() || scanner.getTokenText() });
  }
  for (let i = 0; i < tokens.length; i++) {
    const value = moduleLiteral(tokens[i]);
    if (
      checkTokenOverride &&
      value?.startsWith('--baton-') &&
      tokens[i + 1]?.kind === SyntaxKind.ColonToken
    ) {
      reject(file, `define shared tokens in packages/ui/src/tokens.css: ${value}`);
    }
    if (checkColor) {
      if (value !== undefined) {
        const operator = tokens[i - 1]?.kind;
        const property =
          operator === SyntaxKind.ColonToken || operator === SyntaxKind.EqualsToken
            ? tokens[i - 2]?.text
            : undefined;
        checkUiColor(file, value.trim(), property);
        checkUiRadius(file, value.trim(), property);
      }
    }
    const name = moduleSpecifier(tokens, i);
    if (name === undefined) continue;
    checkUiImport(file, name);
    if (!checkServiceBoundary) continue;
    if (name.startsWith('@batonai/') && name.includes('/src/'))
      reject(file, `private package import: ${name}`);
    if (!name.startsWith('.')) continue;
    const path = resolve(dirname(file), name);
    const typedPath = path.replace(/\.(?:js|jsx)$/, '.ts');
    const target = [typedPath, path, `${path}.ts`, `${path}.tsx`, `${path}/index.ts`].find(
      (p) => existsSync(p) && /\.tsx?$/.test(p),
    );
    if (!target) continue;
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
  }
}
if (errors) process.exitCode = 1;
else console.log('Module boundaries passed.');
