import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ICertificateService } from './certificate.interface';
import type { IDesktopEnvironment } from './environment.interface';

const mocks = vi.hoisted(() => ({ spawn: vi.fn() }));
vi.mock('node:child_process', () => ({ spawn: mocks.spawn }));
vi.mock('node:fs', () => ({ mkdirSync: vi.fn(), createWriteStream: () => new PassThrough() }));

import { DaemonProcessService } from './daemon-process';

const environment: IDesktopEnvironment = {
  _serviceBrand: undefined,
  daemonPath: '/test/daemon',
  rendererRoot: '/test/renderer',
  preloadPath: '/test/preload.cjs',
  logPath: '/test/daemon.log',
  rendererUrl: 'app://batonai/index.html',
  allowedOrigin: 'app://batonai',
  development: false,
  packaged: false,
  appVersion: 'test',
  tlsDir: '/test/tls',
};
const certificates: ICertificateService = {
  _serviceBrand: undefined,
  fingerprint: () => 'test-fingerprint',
  install: vi.fn(),
  tlsOptions: () => ({}),
  dispose: vi.fn(),
};
const ready = `${JSON.stringify({
  event: 'ready',
  port: 12345,
  pid: 123,
  version: 'test',
  certPem: 'public-cert',
  certSha256: 'test-fingerprint',
})}\n`;
class Process extends EventEmitter {
  pid: number | undefined = 123;
  exitCode: number | null = null;
  signalCode: string | null = null;
  stdin = new PassThrough();
  stdout = new PassThrough();
  stderr = new PassThrough();
  kill = vi.fn((signal: string) => {
    this.signalCode = signal;
    this.emit('exit', null, signal);
    return true;
  });
}
let process: Process;
beforeEach(() => {
  process = new Process();
  mocks.spawn.mockReturnValue(process);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});
it('waits for a valid handshake and keeps credentials out of command-line arguments', async () => {
  const service = new DaemonProcessService(environment, certificates);
  expect(() => service.getConfig()).toThrow('not ready');
  const start = service.start();
  const [, args, options] = mocks.spawn.mock.calls[0] ?? [];
  expect(args).toEqual([
    '--listen',
    '127.0.0.1:0',
    '--allowed-origin',
    'app://batonai',
    '--tls-dir',
    '/test/tls',
  ]);
  expect(options.env.BATONAI_DAEMON_TOKEN).toMatch(/^[a-f0-9]{64}$/);
  process.stdout.write(ready);
  await start;
  expect(service.getConfig()).toEqual({
    baseUrl: 'https://127.0.0.1:12345',
    wsUrl: 'wss://127.0.0.1:12345/stream',
    token: options.env.BATONAI_DAEMON_TOKEN,
  });
  await service.stop();
  expect(process.stdin.writableEnded).toBe(true);
  expect(process.kill).toHaveBeenCalledWith('SIGTERM');
  service.dispose();
});
it('rejects malformed readiness and shuts down the child', async () => {
  const service = new DaemonProcessService(environment, certificates);
  const result = expect(service.start()).rejects.toThrow('Invalid daemon ready handshake');
  process.stdout.write('{"event":"ready","port":70000,"pid":123,"version":"test"}\n');
  await result;
  expect(process.kill).toHaveBeenCalledWith('SIGTERM');
  service.dispose();
});
it('reports unexpected exits and invalidates credentials', async () => {
  const service = new DaemonProcessService(environment, certificates);
  const start = service.start();
  process.stdout.write(ready);
  await start;
  const listener = vi.fn();
  service.onUnexpectedExit(listener);
  process.exitCode = 1;
  process.emit('exit', 1, null);
  expect(listener).toHaveBeenCalledOnce();
  expect(() => service.getConfig()).toThrow('not ready');
  await service.stop();
  service.dispose();
});
it('bounds startup waiting to ten seconds', async () => {
  vi.useFakeTimers();
  const service = new DaemonProcessService(environment, certificates);
  const result = expect(service.start()).rejects.toThrow('timed out');
  await vi.advanceTimersByTimeAsync(10_000);
  await result;
  expect(process.kill).toHaveBeenCalledWith('SIGTERM');
  service.dispose();
});
it('handles spawn failure without waiting for an exit event that will never occur', async () => {
  const service = new DaemonProcessService(environment, certificates);
  process.pid = undefined;
  const result = expect(service.start()).rejects.toThrow('ENOENT');
  process.emit('error', new Error('ENOENT'));
  await result;
  service.dispose();
});

it('ignores attach variables in packaged builds and rejects version mismatches', async () => {
  vi.stubEnv('BATONAI_DAEMON_URL', 'https://127.0.0.1:7777');
  vi.stubEnv('BATONAI_DAEMON_TOKEN', 'attach-token');
  vi.stubEnv('BATONAI_DAEMON_TLS_DIR', '/attached');
  const service = new DaemonProcessService(
    { ...environment, packaged: true, appVersion: '2.0.0' },
    certificates,
  );
  const result = expect(service.start()).rejects.toThrow('differs from BatonAI');
  process.stdout.write(ready);
  await result;
  expect(process.kill).toHaveBeenCalledWith('SIGTERM');
});
