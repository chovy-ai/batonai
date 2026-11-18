import { dirname, join, normalize } from 'node:path';
import { createScanner, SyntaxKind } from 'typescript/unstable/ast';
import { isComposition, sourceLine } from './typescript-files.mjs';

export function checkTypeScriptImports(file, source, reject) {
  const tokens = scanTokens(source);
  for (let i = 0; i < tokens.length; i++) {
    const imported = importTarget(tokens, i);
    if (
      imported?.kind !== SyntaxKind.StringLiteral &&
      imported?.kind !== SyntaxKind.NoSubstitutionTemplateLiteral
    ) {
      continue;
    }
    const name = imported.value;
    const line = sourceLine(source, imported.offset);
    const isExport = tokens[i].kind === SyntaxKind.ExportKeyword;
    if (name.startsWith('@batonai/') && /\/(?:src|impl)\//.test(name)) {
      reject('TS-DIR-01', file, line, `Import the public package contract instead of ${name}.`);
      continue;
    }
    if (!name.startsWith('.')) {
      continue;
    }
    const path = normalize(join(dirname(file), name));
    const implementation = /^(.*?)\/impl(?:\/|$)/.exec(path);
    if (!implementation) {
      continue;
    }
    const root = implementation[1];
    if (
      !isComposition(file) &&
      (!file.startsWith(`${root}/impl/`) || (isExport && file.endsWith('/index.ts')))
    ) {
      reject('TS-DIR-01', file, line, `Import the module contract instead of ${name}.`);
    }
  }
}

function scanTokens(source) {
  const scanner = createScanner(true, undefined, source);
  const tokens = [];
  for (let kind = scanner.scan(); kind !== SyntaxKind.EndOfFile; kind = scanner.scan()) {
    tokens.push({
      kind,
      value:
        kind === SyntaxKind.StringLiteral || kind === SyntaxKind.NoSubstitutionTemplateLiteral
          ? scanner.getTokenValue()
          : scanner.getTokenText(),
      offset: scanner.getTokenStart(),
    });
  }
  return tokens;
}

function importTarget(tokens, index) {
  const { kind, value } = tokens[index];
  const next = tokens[index + 1];
  if (!next) {
    return;
  }
  const isImport = kind === SyntaxKind.ImportKeyword;
  const isExport = kind === SyntaxKind.ExportKeyword;
  const isRequire = value === 'require' && next.value === '(';
  if (!(isImport || isExport || isRequire)) {
    return;
  }
  if (next.value === '(' && !isExport) {
    return tokens[index + 2];
  }
  if (isImport && next.kind === SyntaxKind.StringLiteral) {
    return next;
  }
  if (isImport || ['{', '*', 'type'].includes(next.value)) {
    return fromTarget(tokens, index + 1);
  }
}

function fromTarget(tokens, start) {
  for (let i = start; i < tokens.length; i++) {
    const value = tokens[i].value;
    if (value === 'from' && tokens[i + 1]?.kind === SyntaxKind.StringLiteral) {
      return tokens[i + 1];
    }
    if ([';', 'import', 'export'].includes(value)) {
      return;
    }
  }
}
