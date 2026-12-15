import { dirname, join, normalize } from 'node:path';
import { createScanner, SyntaxKind } from 'typescript/unstable/ast';
import { isImplementationEntry, sourceLine } from './typescript-files.mjs';

export function checkTypeScriptImports(file, source, reject) {
  for (const { name, line, isExport } of moduleReferences(source)) {
    if (name.startsWith('@batonai/') && /\/(?:src|impl|internal|contract)\//.test(name)) {
      reject('TS-DIR-01', file, line, `Import the public package contract instead of ${name}.`);
      continue;
    }
    if (!name.startsWith('.')) {
      continue;
    }
    const path = normalize(join(dirname(file), name));
    const implementation = /^(.*?)\/(?:internal|impl)(?:\/|$)/.exec(path);
    if (implementation) {
      const root = implementation[1];
      if (
        !isImplementationEntry(file) &&
        (!file.startsWith(`${root}/internal/`) || (isExport && file.endsWith('/index.ts')))
      ) {
        reject('TS-DIR-01', file, line, `Import the module contract instead of ${name}.`);
      }
      continue;
    }
    const contract = /^(.*?)\/contract(?:\/|$)/.exec(path);
    if (contract) {
      const root = contract[1];
      if (!file.startsWith(`${root}/`)) {
        reject('TS-DIR-01', file, line, `Import the module root index instead of ${name}.`);
      }
    }
  }
}

export function moduleReferences(source) {
  const tokens = scanTokens(source);
  return tokens.flatMap((token, index) => {
    const target = importTarget(tokens, index);
    if (
      target?.kind !== SyntaxKind.StringLiteral &&
      target?.kind !== SyntaxKind.NoSubstitutionTemplateLiteral
    ) {
      return [];
    }
    return [
      {
        name: target.value,
        line: sourceLine(source, target.offset),
        isExport: token.kind === SyntaxKind.ExportKeyword,
      },
    ];
  });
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
