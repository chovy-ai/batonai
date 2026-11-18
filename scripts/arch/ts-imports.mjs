import { dirname, join, normalize } from 'node:path';
import { createScanner, SyntaxKind } from 'typescript/unstable/ast';
import { isComposition, sourceLine } from './typescript-files.mjs';

export function checkTypeScriptImports(file, source, reject) {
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
  for (let i = 0; i < tokens.length; i++) {
    const { kind, value } = tokens[i];
    const next = tokens[i + 1];
    const isImport = kind === SyntaxKind.ImportKeyword;
    const isExport = kind === SyntaxKind.ExportKeyword;
    const isRequire = value === 'require' && next?.value === '(';
    if (!(isImport || isExport || isRequire) || !next) continue;

    let imported;
    if (next.value === '(' && !isExport) {
      imported = tokens[i + 2];
    } else if (isImport && next.kind === SyntaxKind.StringLiteral) {
      imported = next;
    } else if (isImport || ['{', '*', 'type'].includes(next.value)) {
      for (let j = i + 1; j < tokens.length; j++) {
        if (tokens[j].value === 'from' && tokens[j + 1]?.kind === SyntaxKind.StringLiteral) {
          imported = tokens[j + 1];
          break;
        }
        if ([';', 'import', 'export'].includes(tokens[j].value)) break;
      }
    }
    if (
      imported?.kind !== SyntaxKind.StringLiteral &&
      imported?.kind !== SyntaxKind.NoSubstitutionTemplateLiteral
    )
      continue;
    const name = imported.value;
    const line = sourceLine(source, imported.offset);
    if (name.startsWith('@batonai/') && /\/(?:src|impl)\//.test(name)) {
      reject('TS-DIR-01', file, line, `Import the public package contract instead of ${name}.`);
      continue;
    }
    if (!name.startsWith('.')) continue;
    const path = normalize(join(dirname(file), name));
    const implementation = /^(.*?)\/impl(?:\/|$)/.exec(path);
    if (!implementation) continue;
    const root = implementation[1];
    if (
      !isComposition(file) &&
      (!file.startsWith(`${root}/impl/`) || (isExport && file.endsWith('/index.ts')))
    ) {
      reject('TS-DIR-01', file, line, `Import the module contract instead of ${name}.`);
    }
  }
}
