import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isTypeScriptTest, isTypeScriptTestSupport, lineAt, listFiles } from './paths.mjs';

// Rejects production TypeScript that imports a `test-support/` directory. Test support is judged
// only by tests, so production code must not keep it alive.
// Input: the repo root. Output: findings. Side effects: reads source files.

const IMPORT = /\b(?:from|import)\s*\(?\s*['"]([^'"]*\btest-support\b[^'"]*)['"]/g;

export function checkTestSupportImports({ root, dirs = ['frontend/apps', 'frontend/packages'] }) {
  const findings = [];
  for (const file of dirs.flatMap((dir) => listFiles(root, dir, /\.(?:ts|tsx|mts|mjs)$/))) {
    if (isTypeScriptTest(file) || isTypeScriptTestSupport(file)) {
      continue;
    }
    const source = readFileSync(join(root, file), 'utf8');
    for (const match of source.matchAll(IMPORT)) {
      findings.push({
        kind: 'test-support-import',
        file,
        line: lineAt(source, match.index),
        name: match[1],
        message: 'Production code imports test support. Import it only from test files.',
      });
    }
  }
  return findings;
}
