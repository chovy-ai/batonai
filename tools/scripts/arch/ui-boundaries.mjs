import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, resolve, sep } from 'node:path';
import { parseSync } from 'oxc-parser';
import { createScanner, SyntaxKind } from 'typescript/unstable/ast';
import { sourceLine } from './typescript-files.mjs';
import { checkArbitraryUtilities, checkUiContent } from './ui-content.mjs';
import { uiExceptions } from './ui-exceptions.mjs';

const uiPackage = 'frontend/packages/ui';
const uiLibraries =
  /^(?:lucide-react|@phosphor-icons\/react|shadcn(?:-ui)?|@shadcn\/[^/]+|radix-ui|@radix-ui\/[^/]+|@base-ui\/[^/]+|@pierre\/[^/]+)(?:\/|$)/;
const excludedUiLibrary = /^@nextop-os\//;
const uiApplicationSource =
  /^frontend\/(?:apps\/(?:[^/]+\/src\/renderer\/|web\/src\/)|packages\/(?:features\/[^/]+|session-base|delegation-base)\/src\/views\/)/;
const uiPackageStyleSource = /^frontend\/packages\/ui\/(?:src|stories|browser|\.storybook)\//;
const colorProperty =
  /^(?:color|background(?:-color|Color)?|(?:border|outline|accent|caret|text-decoration)(?:-color|Color)|fill|stroke)$/i;
const colorLiteral =
  /#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{4}|[\da-f]{3})(?![\w-])|\b(?:rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch|color|color-mix)\(/i;
const defaultColorUtility =
  /(?:^|[\s:])(?:bg|text|border|divide|outline|ring|ring-offset|fill|stroke|accent|caret|decoration|from|via|to|shadow)-(?:black|white|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d+)(?=$|[\s/"'!])/;
const namedColorException = /^(?:currentcolor|transparent|none|inherit|initial|unset|revert)$/i;
const radiusProperty = /^(?:border(?:-[a-z]+)*-radius|border(?:[A-Z][a-z]+)*Radius)$/;
const radiusTierValue = /^(?:0|var\(--baton-radius-[\w-]+\))$/;
const radiusUtility =
  /^rounded(?:-(?:s|e|t|r|b|l|ss|se|es|ee|tl|tr|br|bl))?(?:-(none|xs|sm|md|lg|xl|2xl|3xl|full|\(--baton-radius-[\w-]+\)))?$/;

/** Checks that UI dependencies, imports, colors, radii and theme tokens stay behind packages/ui. */
export function checkUi(reject) {
  const manifestPath = `${uiPackage}/package.json`;
  const uiManifest = existsSync(manifestPath)
    ? JSON.parse(readFileSync(manifestPath, 'utf8'))
    : { exports: {} };
  const uiEntries = new Set(
    Object.keys(uiManifest.exports ?? {}).map((entry) => `@batonai/ui${entry.slice(1)}`),
  );
  const exceptions = uiExceptions.filter((entry) => {
    if (entry.reason?.trim() && (entry.file || entry.element)) {
      return true;
    }
    reject(
      'LINT-01',
      'tools/scripts/arch/ui-exceptions.mjs',
      1,
      `Give the ${entry.rule} exception a reason and a file or element scope.`,
    );
    return false;
  });
  const context = {
    reject(rule, file, line, message, details = {}) {
      if (
        !exceptions.some(
          (entry) =>
            entry.rule === rule &&
            (entry.file === undefined || entry.file === file) &&
            (entry.value === undefined || entry.value === details.value) &&
            (entry.element === undefined || entry.element === details.element),
        )
      ) {
        reject(rule, file, line, message);
      }
    },
    uiManifest,
    uiEntries,
    uiPath: resolve(uiPackage),
  };

  if (existsSync('package.json')) {
    checkDependencies(context, 'package.json');
  }
  for (const file of [...walk('frontend/apps'), ...walk('frontend/packages')]) {
    if (basename(file) === 'package.json') {
      checkDependencies(context, file);
    } else if (file.endsWith('.css')) {
      checkStylesheet(context, file);
    } else if (/\.[cm]?[jt]sx?$/.test(file)) {
      checkScript(context, file);
    }
  }
}

function walk(dir) {
  if (!existsSync(dir)) {
    return [];
  }
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (
      ['node_modules', 'out', 'release', 'dist', '.turbo', 'storybook-static'].includes(entry.name)
    ) {
      return [];
    }
    const path = `${dir}/${entry.name}`;
    return entry.isDirectory() ? walk(path) : [path];
  });
}

function styleScope(file) {
  const application = uiApplicationSource.test(file);
  return { application, styled: application || uiPackageStyleSource.test(file) };
}

function checkColor({ reject }, file, line, value, property) {
  const namedColor =
    colorProperty.test(property ?? '') &&
    /^[a-z]+$/i.test(value) &&
    !namedColorException.test(value);
  if (colorLiteral.test(value) || defaultColorUtility.test(value) || namedColor) {
    reject('UI-COLOR-01', file, line, `Use a semantic UI color token instead of ${value}.`, {
      value,
    });
  }
}

function checkRadius({ reject }, file, line, value, property) {
  if (radiusProperty.test(property ?? '')) {
    if (!value.split(/\s+|\s*\/\s*/).every((part) => radiusTierValue.test(part))) {
      reject('UI-RADIUS-01', file, line, `Use a shared radius tier instead of ${value}.`, {
        value,
      });
    }
    return;
  }
  for (const word of value.split(/\s+/)) {
    const utility = word.split(':').pop().replace(/^!|!$/g, '');
    if (utility.startsWith('rounded') && !utility.match(radiusUtility)?.[1]) {
      reject('UI-RADIUS-01', file, line, `Use a shared radius tier instead of ${word}.`, {
        value: word,
      });
    }
  }
}

function checkImport({ reject, uiEntries, uiPath }, file, line, name) {
  if (excludedUiLibrary.test(name)) {
    reject('UI-IMPORT-01', file, line, `Remove the excluded UI library import ${name}.`);
    return;
  }
  if (file.startsWith(`${uiPackage}/`)) {
    return;
  }
  if (uiLibraries.test(name)) {
    reject('UI-IMPORT-01', file, line, `Move the UI library import ${name} into ${uiPackage}.`);
  } else if (name.startsWith('@batonai/ui/') && !uiEntries.has(name)) {
    reject('UI-IMPORT-01', file, line, `Use a public @batonai/ui entry instead of ${name}.`);
  } else if (name.startsWith('.')) {
    const path = resolve(dirname(file), name);
    if (path === uiPath || path.startsWith(uiPath + sep)) {
      reject('UI-IMPORT-01', file, line, `Use a public @batonai/ui entry instead of ${name}.`);
    }
  }
}

function checkDependencies({ reject, uiManifest }, file) {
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
        reject('UI-DEP-01', file, 1, `Remove the excluded UI library dependency ${dependency}.`);
      } else if (!sharedUi && (uiLibraries.test(name) || uiLibraries.test(dependency))) {
        reject(
          'UI-DEP-01',
          file,
          1,
          `Move the UI library dependency ${dependency} into ${uiPackage}.`,
        );
      }
    }
  }
}

function checkStylesheet(context, file) {
  const source = readFileSync(file, 'utf8');
  const comments = [...source.matchAll(/\/\*([\s\S]*?)\*\//g)];
  const css = source.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ' '));
  for (const match of css.matchAll(/@import\s+(?:url\(\s*)?(?:["']([^"']+)["']|([^\s);]+))/gi)) {
    checkImport(context, file, sourceLine(css, match.index), match[1] ?? match[2]);
  }
  const { application, styled } = styleScope(file);
  if (!styled) {
    return;
  }
  const report = contentReporter(
    context,
    file,
    source,
    comments.map((match) => ({
      value: match[1],
      start: match.index,
      end: match.index + match[0].length,
    })),
  );
  const scoped = {
    ...context,
    reject: (rule, _file, line, message, details) => report(rule, line, message, details),
  };
  for (const match of css.matchAll(/[;{]\s*([\w-]+)\s*:\s*([^;{}]+)/g)) {
    const [, property, raw] = match;
    const value = raw.trim();
    const line = sourceLine(css, match.index + match[0].indexOf(property));
    checkColor(scoped, file, line, value, property);
    checkRadius(scoped, file, line, value, property);
    if (application && property.startsWith('--baton-')) {
      scoped.reject(
        'UI-TOKEN-01',
        file,
        line,
        `Define the shared token ${property} in ${uiPackage}/src/tokens.css.`,
      );
    }
  }
  for (const match of css.matchAll(/@apply\s+([^;]+)/g)) {
    const line = sourceLine(css, match.index);
    checkColor(scoped, file, line, match[1].trim());
    checkRadius(scoped, file, line, match[1].trim());
    if (application) {
      checkArbitraryUtilities(report, line, match[1]);
    }
  }
}

function checkScript(context, file) {
  const source = readFileSync(file, 'utf8');
  const { application, styled } = styleScope(file);
  let scoped = context;
  if (styled) {
    const { program, comments } = parseSync(file, source);
    const report = contentReporter(context, file, source, comments);
    checkUiContent(program, source, application, report);
    scoped = {
      ...context,
      reject: (rule, _file, line, message, details) => report(rule, line, message, details),
    };
  }
  const scanner = createScanner(true, undefined, source);
  const tokens = [];
  for (let kind = scanner.scan(); kind !== SyntaxKind.EndOfFile; kind = scanner.scan()) {
    tokens.push({
      kind,
      text: scanner.getTokenValue() || scanner.getTokenText(),
      offset: scanner.getTokenStart(),
    });
  }
  for (let i = 0; i < tokens.length; i++) {
    const value = literal(tokens[i]);
    const line = () => sourceLine(source, tokens[i].offset);
    if (
      application &&
      value?.startsWith('--baton-') &&
      tokens[i + 1]?.kind === SyntaxKind.ColonToken
    ) {
      scoped.reject(
        'UI-TOKEN-01',
        file,
        line(),
        `Define the shared token ${value} in ${uiPackage}/src/tokens.css.`,
      );
    }
    if (styled && value !== undefined) {
      const operator = tokens[i - 1]?.kind;
      const property =
        operator === SyntaxKind.ColonToken || operator === SyntaxKind.EqualsToken
          ? tokens[i - 2]?.text
          : undefined;
      checkColor(scoped, file, line(), value.trim(), property);
      checkRadius(scoped, file, line(), value.trim(), property);
    }
    const name = moduleSpecifier(tokens, i);
    if (name !== undefined) {
      checkImport(context, file, line(), name);
    }
  }
}

const suppressibleUiRule = /^UI-(?:COLOR|TOKEN|RADIUS|TITLE|ARBITRARY|COPY)-01$/;

function contentReporter(context, file, source, comments) {
  const suppressions = new Map();
  for (const { value, start, end } of comments) {
    const directive = value.trim();
    if (!directive.startsWith('ui-ignore ')) {
      continue;
    }
    const line = sourceLine(source, start);
    const match = /^ui-ignore (UI-[A-Z]+-01): [^\s][^\r\n]*$/.exec(directive);
    if (!match || !suppressibleUiRule.test(match[1]) || line !== sourceLine(source, end)) {
      context.reject(
        'LINT-01',
        file,
        line,
        'Use a single-line ui-ignore with a UI rule and a reason.',
      );
      continue;
    }
    const lineStart = source.lastIndexOf('\n', start - 1) + 1;
    const prefix = source.slice(lineStart, start).trim();
    const targetLine = prefix && prefix !== '{' ? line : line + 1;
    suppressions.set(targetLine, match[1]);
  }
  return (rule, line, message, details) => {
    if (suppressions.get(line) !== rule) {
      context.reject(rule, file, line, message, details);
    }
  };
}

function literal(token) {
  if ([SyntaxKind.StringLiteral, SyntaxKind.NoSubstitutionTemplateLiteral].includes(token?.kind)) {
    return token.text;
  }
}

function moduleSpecifier(tokens, index) {
  const token = tokens[index];
  const next = tokens[index + 1];
  if (token.kind === SyntaxKind.ImportKeyword) {
    return importSpecifier(tokens, index);
  }
  if (token.kind === SyntaxKind.ExportKeyword) {
    const clause = next?.kind === SyntaxKind.TypeKeyword ? tokens[index + 2] : next;
    return [SyntaxKind.OpenBraceToken, SyntaxKind.AsteriskToken].includes(clause?.kind)
      ? fromSpecifier(tokens, index)
      : undefined;
  }
  if (token.kind === SyntaxKind.Identifier && token.text === 'require') {
    return next?.kind === SyntaxKind.OpenParenToken ? literal(tokens[index + 2]) : undefined;
  }
}

function importSpecifier(tokens, index) {
  const next = tokens[index + 1];
  if (next?.kind === SyntaxKind.OpenParenToken) {
    return literal(tokens[index + 2]);
  }
  if (next?.kind === SyntaxKind.DotToken) {
    return;
  }
  return literal(next) ?? fromSpecifier(tokens, index);
}

function fromSpecifier(tokens, index) {
  for (let i = index + 1; i < tokens.length; i++) {
    const kind = tokens[i].kind;
    if (
      [SyntaxKind.SemicolonToken, SyntaxKind.ImportKeyword, SyntaxKind.ExportKeyword].includes(kind)
    ) {
      break;
    }
    if (kind === SyntaxKind.FromKeyword) {
      const path = literal(tokens[i + 1]);
      if (path !== undefined) {
        return path;
      }
    }
  }
}
