import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: 'inherit', ...options });
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
  return result.stdout;
}

const mode = process.argv[2];
const connection = process.env.BATONAI_DAEMON_CONNECTION;
if (mode === 'attach' && connection) {
  run('pnpm', ['dev']);
} else if (mode === 'daemon' || mode === 'attach') {
  const { version } = JSON.parse(
    readFileSync(new URL('../apps/desktop/package.json', import.meta.url), 'utf8'),
  );
  const configuredHome = process.env.BATONAI_HOME || join(homedir(), '.baton-dev');
  run('make', ['build-devtools', `VERSION=${version}`]);
  if (mode === 'daemon') {
    run('make', ['build-daemon', `VERSION=${version}`]);
    run('./bin/batonctl', ['up', '--id', 'dev', '--home', configuredHome, '--electron-native'], {
      stdio: ['inherit', 'ignore', 'inherit'],
    });
  } else {
    const status = JSON.parse(
      run('./bin/batonctl', ['status', 'dev'], {
        encoding: 'utf8',
        stdio: ['inherit', 'pipe', 'inherit'],
      }),
    );
    if (status.state !== 'running' || typeof status.home !== 'string') {
      throw new Error('The dev daemon is not running');
    }
    run('pnpm', ['dev'], {
      env: {
        ...process.env,
        BATONAI_DAEMON_CONNECTION: join(status.home, 'run', 'connection.json'),
      },
    });
  }
} else {
  throw new Error('Expected daemon or attach');
}
