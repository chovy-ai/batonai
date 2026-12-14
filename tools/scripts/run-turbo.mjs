import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

function revision(args, fallback) {
  try {
    return execFileSync('git', args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return fallback;
  }
}
const { version } = JSON.parse(
  readFileSync(new URL('../../frontend/apps/desktop/package.json', import.meta.url), 'utf8'),
);
const env = {
  ...process.env,
  VERSION: process.env.VERSION ?? version,
  COMMIT: process.env.COMMIT ?? revision(['rev-parse', '--short', 'HEAD'], 'unknown'),
};
const result = spawnSync('pnpm', ['exec', 'turbo', 'run', ...process.argv.slice(2)], {
  env,
  stdio: 'inherit',
});
if (result.error) {
  throw result.error;
}
process.exitCode = result.status ?? 1;
