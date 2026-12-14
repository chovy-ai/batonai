import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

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
// `pnpm dev:daemon --port <port>` pins the persistent instance's listener; the default is a free port.
const { values: options } = parseArgs({
  args: process.argv.slice(3),
  options: { port: { type: 'string' } },
});
const endpoint = process.env.BATONAI_DAEMON_ENDPOINT;
if (mode === 'attach' && endpoint) {
  run('pnpm', ['dev']);
} else if (mode === 'daemon' || mode === 'attach') {
  const { version } = JSON.parse(
    readFileSync(new URL('../../frontend/apps/desktop/package.json', import.meta.url), 'utf8'),
  );
  run('make', ['build-devtools', `VERSION=${version}`]);
  if (mode === 'daemon') {
    run('make', ['build-daemon', `VERSION=${version}`]);
    const home = join(homedir(), '.baton-dev');
    const port = options.port === undefined ? [] : ['--port', options.port];
    run('./bin/batonctl', ['up', '--id', 'dev', '--home', home, ...port, '--electron-native'], {
      stdio: ['inherit', 'ignore', 'inherit'],
    });
  } else {
    const status = JSON.parse(
      run('./bin/batonctl', ['status', 'dev'], {
        encoding: 'utf8',
        stdio: ['inherit', 'pipe', 'inherit'],
      }),
    );
    if (status.status !== 'running' || typeof status.home !== 'string') {
      throw new Error('The dev daemon is not running');
    }
    run('pnpm', ['dev'], {
      env: {
        ...process.env,
        BATONAI_DAEMON_ENDPOINT: join(status.home, 'run', 'endpoint.json'),
      },
    });
  }
} else {
  throw new Error('Expected daemon or attach');
}
