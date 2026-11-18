import { execFileSync, spawnSync } from 'node:child_process';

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
const env = {
  ...process.env,
  VERSION: process.env.VERSION ?? revision(['describe', '--tags', '--always', '--dirty'], 'dev'),
  COMMIT: process.env.COMMIT ?? revision(['rev-parse', '--short', 'HEAD'], 'unknown'),
};
const result = spawnSync('pnpm', ['exec', 'turbo', 'run', ...process.argv.slice(2)], {
  env,
  stdio: 'inherit',
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
