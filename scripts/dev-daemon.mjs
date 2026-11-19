import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const daemonHome = process.env.BATONAI_HOME || join(homedir(), '.baton-dev');
const env = {
  ...process.env,
  BATONAI_DAEMON_TOKEN: process.env.BATONAI_DAEMON_TOKEN || 'batonai-local-development',
  BATONAI_DAEMON_TLS_DIR: process.env.BATONAI_DAEMON_TLS_DIR || join(daemonHome, 'tls'),
};
const mode = process.argv[2];
if (mode === 'attach') {
  env.BATONAI_DAEMON_URL ||= 'https://127.0.0.1:7777';
  const result = spawnSync('pnpm', ['dev'], { env, stdio: 'inherit' });
  if (result.error) {
    throw result.error;
  }
  process.exitCode = result.status ?? 1;
} else if (mode === 'daemon') {
  const { version } = JSON.parse(
    readFileSync(new URL('../apps/desktop/package.json', import.meta.url), 'utf8'),
  );
  const build = spawnSync('make', ['build-daemon', `VERSION=${version}`], { stdio: 'inherit' });
  if (build.error) {
    throw build.error;
  }
  if (build.status !== 0) {
    process.exit(build.status ?? 1);
  }
  const child = spawn(
    './bin/daemon',
    [
      '--listen',
      '127.0.0.1:7777',
      '--allowed-origin',
      'http://127.0.0.1:5173',
      '--exit-on-stdin-eof=false',
    ],
    { env: { ...env, BATONAI_HOME: daemonHome }, stdio: 'inherit' },
  );
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => child.kill(signal));
  }
  child.once('error', (error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
  child.once('close', (code) => {
    process.exitCode ||= code ?? 1;
  });
} else {
  throw new Error('Expected daemon or attach');
}
