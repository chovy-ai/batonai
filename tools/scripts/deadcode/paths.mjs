import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Path helpers shared by the dead-code checks. Every path is repo-relative and uses `/`.

export const isUnder = (file, dir) => file === dir || file.startsWith(`${dir}/`);

/** Returns the exemption covering a repo-relative path, or undefined. */
export const exemptionFor = (config, file) =>
  config.exempt.find((entry) => isUnder(file, entry.path));

export const isTypeScriptTest = (file) => /\.test\.tsx?$/.test(file);
export const isTypeScriptTestSupport = (file) => /(?:^|\/)test-support\//.test(file);

/** Go test support is a package whose last path element ends with `test`, such as `storetest`. */
export const isGoTestSupport = (importPath) => /\/[a-z0-9]+test$/.test(importPath);

/** Lists repo-relative files under `dir` whose names match `pattern`, skipping build output. */
export function listFiles(root, dir, pattern) {
  const base = join(root, dir);
  if (!existsSync(base)) {
    return [];
  }
  return readdirSync(base, { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      return ['node_modules', 'out', 'dist', 'release', '.turbo'].includes(entry.name)
        ? []
        : listFiles(root, path, pattern);
    }
    return pattern.test(entry.name) ? [path] : [];
  });
}

/**
 * Returns the scripts that Makefile and lefthook.yml run with `node`. fallow reads package.json
 * scripts on its own but not these files, so the checker passes them as entries.
 */
export function scriptEntries(root) {
  const entries = new Set();
  for (const name of ['Makefile', 'lefthook.yml']) {
    const file = join(root, name);
    if (!existsSync(file)) {
      continue;
    }
    for (const match of readFileSync(file, 'utf8').matchAll(
      /\bnode\s+((?:tools\/)?scripts\/[\w./-]+\.mjs)\b/g,
    )) {
      entries.add(match[1]);
    }
  }
  return [...entries].sort();
}

/** Converts a UTF-16 offset in `source` to a 1-based line number. */
export function lineAt(source, offset) {
  let line = 1;
  for (
    let index = source.indexOf('\n');
    index !== -1 && index < offset;
    index = source.indexOf('\n', index + 1)
  ) {
    line++;
  }
  return line;
}
