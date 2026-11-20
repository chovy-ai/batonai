import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadConfig } from './deadcode/config.mjs';
import { checkFallow } from './deadcode/fallow.mjs';
import { checkGo } from './deadcode/go.mjs';
import { checkMembers } from './deadcode/members.mjs';
import { checkTestSupportImports } from './deadcode/test-support.mjs';

// Repo-wide dead-code check. Configuration: deadcode.yaml. Run through `pnpm deadcode`, which
// installs the pinned Go deadcode tool first. Prints findings to the terminal; in enforce mode
// any finding fails the run. Tool failures always fail the run.

const root = process.cwd();
const deadcode = resolve('.tools/bin/deadcode');
const fallow = resolve('node_modules/.bin/fallow');
for (const [tool, path, fix] of [
  ['deadcode', deadcode, 'make deadcode-tool'],
  ['fallow', fallow, 'pnpm install'],
]) {
  if (!existsSync(path)) {
    throw new Error(`${tool} is not installed at ${path}. Run \`${fix}\`.`);
  }
}

const config = loadConfig(root);
const started = performance.now();
const [go, ts] = await Promise.all([
  checkGo(config, { root, deadcode }),
  checkFallow(config, { root, fallow }),
]);
const findings = [
  ...go,
  ...ts,
  ...checkMembers(config, { root }),
  ...checkTestSupportImports({ root }),
].sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.name.localeCompare(b.name));

for (const finding of findings) {
  const where = finding.line ? `${finding.file}:${finding.line}` : finding.file;
  console.log(
    `[${finding.kind}] ${where}${finding.name ? ` ${finding.name}` : ''}\n  ${finding.message}`,
  );
}
const seconds = ((performance.now() - started) / 1000).toFixed(1);
if (findings.length === 0) {
  console.log(`No dead code found (${seconds}s).`);
} else if (config.mode === 'enforce') {
  console.error(`${findings.length} dead-code findings (${seconds}s).`);
  process.exitCode = 1;
} else {
  console.log(
    `${findings.length} dead-code findings (${seconds}s). deadcode.yaml is in report mode, so the run passes.`,
  );
}
