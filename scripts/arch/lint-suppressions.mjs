import { readdirSync, readFileSync } from 'node:fs';
import { createScanner, getLeadingCommentRanges, SyntaxKind } from 'typescript/unstable/ast';
import { sourceLine } from './typescript-files.mjs';

const skippedDirectories = new Set([
  '.git',
  '.tools',
  '.turbo',
  'bin',
  'dist',
  'node_modules',
  'out',
  'release',
  'packages/proto/src',
  'scripts/arch/fixtures',
]);

export function checkLintSuppressions(reject, directory = '.') {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const file = directory === '.' ? entry.name : `${directory}/${entry.name}`;
    if (
      entry.isDirectory() &&
      !skippedDirectories.has(file) &&
      !skippedDirectories.has(entry.name)
    ) {
      checkLintSuppressions(reject, file);
    } else if (entry.isFile() && /\.(?:go|[cm]?[jt]sx?)$/.test(file)) {
      const source = readFileSync(file, 'utf8');
      const report = (offset, message) =>
        reject('LINT-01', file, sourceLine(source, offset), message);
      if (file.endsWith('.go')) {
        checkGoHeader(source, report);
      } else {
        checkScriptComments(source, report);
      }
    }
  }
}

function checkGoHeader(source, report) {
  const comments = getLeadingCommentRanges(source, 0) ?? [];
  const header = comments.map(({ pos, end }) => source.slice(pos, end));
  if (header.some((comment) => /^\/\/ Code generated .* DO NOT EDIT\.$/.test(comment))) {
    return;
  }
  for (const [index, comment] of header.entries()) {
    if (/^\/\/\s*nolint\b/.test(comment)) {
      report(comments[index].pos, 'Place Go suppressions on the relevant declaration or line.');
    }
  }
}

function checkScriptComments(source, report) {
  const scanner = createScanner(false, undefined, source);
  const templateBraces = [];
  for (let kind = scanner.scan(); kind !== SyntaxKind.EndOfFile; kind = scanner.scan()) {
    if (kind === SyntaxKind.TemplateHead) {
      templateBraces.push(0);
    } else if (templateBraces.length) {
      trackTemplate(scanner, kind, templateBraces);
    }
    if (kind === SyntaxKind.SingleLineCommentTrivia || kind === SyntaxKind.MultiLineCommentTrivia) {
      const offset = scanner.getTokenStart();
      let lineOffset = offset + 2;
      const comment = scanner.getTokenText().slice(2).replace(/\*\/$/, '');
      for (const line of comment.split('\n')) {
        const message = suppressionError(line.trim().replace(/^\*\s*/, ''));
        if (message) {
          report(lineOffset, message);
        }
        lineOffset += line.length + 1;
      }
    }
  }
}

function trackTemplate(scanner, kind, braces) {
  const index = braces.length - 1;
  if (kind === SyntaxKind.OpenBraceToken) {
    braces[index]++;
  } else if (kind === SyntaxKind.CloseBraceToken) {
    if (braces[index] > 0) {
      braces[index]--;
    } else if (scanner.reScanTemplateToken(false) === SyntaxKind.TemplateTail) {
      braces.pop();
    }
  }
}

function suppressionError(directive) {
  if (/^biome-ignore-(?:all|start|end)\b/.test(directive)) {
    return 'Use a single-line Biome suppression for the specific rule.';
  }
  if (
    /^biome-ignore\s+lint\b/.test(directive) &&
    !/^biome-ignore\s+lint(?:\/[\w-]+){2}(?:\([^\n]*\))?\s*:\s*\S/.test(directive)
  ) {
    return 'Name the Biome lint group and rule, then explain the suppression after a colon.';
  }
  if (/^@ts-(?:ignore|nocheck)\b/i.test(directive)) {
    return 'Use @ts-expect-error with a reason on the affected line.';
  }
  if (
    /^@ts-expect-error\b/i.test(directive) &&
    !/^@ts-expect-error[\s:-]*[^\s:-]/i.test(directive)
  ) {
    return 'Explain why this TypeScript error is expected.';
  }
}
