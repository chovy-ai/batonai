import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { scriptEntries } from './paths.mjs';

// TypeScript file, export and dependency check through fallow.
// Input: the normalized config, the repo root and the fallow binary path.
// Output: findings { kind, file, line, name, message }.
// Errors: rejects when fallow fails or prints unreadable output.
// Side effects: writes a generated fallow config into a temporary directory and removes it.
//
// fallow runs twice. The production pass skips tests and test support, so it reports code that
// only tests use. The full pass keeps them, so it also reports unused test support.

// fallow's report keys, each mapped to the finding kind it produces.
const CATEGORIES = [
  ['unused_files', 'unused-file'],
  ['unused_exports', 'unused-export'],
  ['unused_types', 'unused-export'],
  ['unused_enum_members', 'unused-member'],
  ['unused_class_members', 'unused-member'],
  ['unused_dependencies', 'unused-dependency'],
  ['unused_dev_dependencies', 'unused-dependency'],
  ['unused_optional_dependencies', 'unused-dependency'],
];

export async function checkFallow(config, { root, fallow }) {
  const scratch = mkdtempSync(join(tmpdir(), 'batonai-deadcode-'));
  try {
    const configPath = join(scratch, '.fallowrc.json');
    writeFileSync(configPath, JSON.stringify(fallowConfig(config, root)));
    const run = promisify(execFile);
    const pass = async (flags) => {
      const args = [
        'dead-code',
        '--root',
        root,
        '--config',
        configPath,
        '--format',
        'json',
        '--quiet',
        ...flags,
      ];
      try {
        return JSON.parse(
          (await run(fallow, args, { cwd: root, maxBuffer: 256 * 1024 * 1024 })).stdout,
        );
      } catch (error) {
        // fallow exits 1 when it has findings; its JSON report is still on stdout.
        if (error.code === 1 && error.stdout) {
          return JSON.parse(error.stdout);
        }
        throw new Error(`running fallow ${args.join(' ')}: ${error.stderr || error.message}`);
      }
    };
    const [production, full] = await Promise.all([pass(['--production']), pass([])]);
    return mergePasses(normalize(production), normalize(full));
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

/** Builds the fallow config from deadcode.yaml. Exported for the fixture tests. */
export function fallowConfig(config, root) {
  const publicPackages = [];
  const entry = [...scriptEntries(root)];
  const ignoreFindings = [];
  for (const { path, category } of config.exempt) {
    if (category === 'generated') {
      ignoreFindings.push(`${path}/**`);
      continue;
    }
    // A workspace package keeps its own internal checks; a plain directory becomes an entry.
    const manifest = join(root, path, 'package.json');
    if (existsSync(manifest)) {
      publicPackages.push(JSON.parse(readFileSync(manifest, 'utf8')).name);
    } else {
      entry.push(`${path}/**`);
    }
  }
  const devEntries = config.devEntries.map((path) => `${path}/**`);
  return {
    entry: [...entry, ...devEntries],
    publicPackages,
    ignoreFindings,
    ignoreDependencies: config.dependencies,
    production: { ignore: ['**/test-support/**', ...devEntries] },
    // Props types and alias groups are API style, not dead code.
    rules: { 'private-type-leak': 'off', 'duplicate-exports': 'off' },
  };
}

function normalize(report) {
  const findings = [];
  for (const [key, kind] of CATEGORIES) {
    for (const item of report[key] ?? []) {
      const name =
        item.export_name ??
        item.package_name ??
        (item.member_name ? `${item.parent_name}.${item.member_name}` : '');
      findings.push({ kind, file: item.path, line: item.line ?? 0, name });
    }
  }
  return findings;
}

/** Labels each finding by which passes report it. Exported for the fixture tests. */
export function mergePasses(production, full) {
  const key = (finding) => `${finding.kind}|${finding.file}|${finding.name}`;
  const unusedEverywhere = new Set(full.map(key));
  const merged = new Map();
  for (const finding of production) {
    merged.set(key(finding), {
      ...finding,
      message: unusedEverywhere.has(key(finding))
        ? 'Nothing uses this. Remove it.'
        : 'Only tests use this. Remove it or use it from production code.',
    });
  }
  for (const finding of full) {
    if (!merged.has(key(finding))) {
      merged.set(key(finding), {
        ...finding,
        message: 'Nothing uses this, not even tests. Remove it.',
      });
    }
  }
  return [...merged.values()];
}
