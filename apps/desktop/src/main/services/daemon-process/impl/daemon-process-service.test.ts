import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { getService, InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ICertificateService } from '../../certificate/certificate.interface';
import { IDesktopEnvironmentService } from '../../desktop-environment/desktop-environment.interface';

const mocks = vi.hoisted(() => ({ spawn: vi.fn() }));
vi.mock('node:child_process', () => ({ spawn: mocks.spawn }));

import { IDaemonProcessService } from '../daemon-process.interface';
import { DaemonProcessService } from './daemon-process-service';
import { parseAttachment } from './handshake';

const environment: IDesktopEnvironmentService = {
  _serviceBrand: undefined,
  daemonPath: '/test/daemon',
  rendererRoot: '/test/renderer',
  preloadPath: '/test/preload.cjs',
  rendererUrl: 'app://batonai/index.html',
  allowedOrigin: 'app://batonai',
  development: false,
  packaged: false,
  appVersion: 'test',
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
    this.emit('close', null, signal);
    return true;
  });
}
let process: Process;
let dispose: (() => void) | undefined;

function createService(settings = environment) {
  const container = new InstantiationService(
    new ServiceRegistry()
      .registerInstance(IDesktopEnvironmentService, settings)
      .registerInstance(ICertificateService, certificates)
      .register(IDaemonProcessService, DaemonProcessService),
  );
  dispose = () => container.dispose();
  return getService(container, IDaemonProcessService);
}
beforeEach(() => {
  process = new Process();
  mocks.spawn.mockReturnValue(process);
});
afterEach(() => {
  dispose?.();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});
it('waits for a valid handshake and keeps credentials out of command-line arguments', async () => {
  vi.stubEnv('BATONAI_HOME', '/isolated/override');
  const service = createService();
  expect(() => service.getConfig()).toThrow('not ready');
  const start = service.start();
  const [, args, options] = mocks.spawn.mock.calls[0] ?? [];
  expect(args).toEqual(['--listen', '127.0.0.1:0', '--allowed-origin', 'app://batonai']);
  expect(options.env.BATONAI_HOME).toBeUndefined();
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
});
it('rejects malformed readiness and shuts down the child', async () => {
  const service = createService();
  const result = expect(service.start()).rejects.toThrow('Invalid daemon ready handshake');
  process.stdout.write('{"event":"ready","port":70000,"pid":123,"version":"test"}\n');
  await result;
  expect(process.kill).toHaveBeenCalledWith('SIGTERM');
});
it('reports unexpected exits and invalidates credentials', async () => {
  const service = createService();
  const start = service.start();
  process.stdout.write(ready);
  await start;
  const listener = vi.fn();
  service.onUnexpectedExit(listener);
  process.exitCode = 1;
  process.emit('exit', 1, null);
  process.emit('close', 1, null);
  expect(listener).toHaveBeenCalledOnce();
  expect(() => service.getConfig()).toThrow('not ready');
  await service.stop();
});
it('bounds startup waiting to thirty seconds', async () => {
  vi.useFakeTimers();
  const service = createService();
  const result = expect(service.start()).rejects.toThrow('timed out');
  await vi.advanceTimersByTimeAsync(29_999);
  expect(process.kill).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  await result;
  expect(process.kill).toHaveBeenCalledWith('SIGTERM');
});
it('handles spawn failure without waiting for an exit event that will never occur', async () => {
  const service = createService();
  process.pid = undefined;
  const result = expect(service.start()).rejects.toThrow('ENOENT');
  process.emit('error', new Error('ENOENT'));
  await result;
});

it('ignores attach variables in packaged builds and rejects version mismatches', async () => {
  vi.stubEnv('BATONAI_DAEMON_CONNECTION', '/attached/run/connection.json');
  const service = createService({ ...environment, packaged: true, appVersion: '2.0.0' });
  const result = expect(service.start()).rejects.toThrow('differs from BatonAI');
  process.stdout.write(ready);
  await result;
  expect(process.kill).toHaveBeenCalledWith('SIGTERM');
});

it('reports a non-restartable fatal reason received while stdout drains', async () => {
  const service = createService();
  const start = service.start();
  const result = expect(start).rejects.toMatchObject({
    exitCode: 3,
    message: expect.stringMatching(
      /^The data was saved by a newer version of BatonAI\. Install the newer version to continue\.\n\nDaemon failed \(db_newer_than_app\): database version 2 is newer than 1\n\nLogs: .*\/\.baton-dev\/logs$/,
    ),
  });
  process.exitCode = 3;
  process.emit('exit', 3, null);
  process.stdout.write(
    '{"event":"fatal","reason":"db_newer_than_app","errmsg":"database version 2 is newer than 1"}\n',
  );
  process.emit('close', 3, null);
  await result;
  expect(mocks.spawn).toHaveBeenCalledOnce();
});

it('validates the attach connection version, loopback endpoint and pinned stream address', () => {
  const fixture = {
    schema: 1,
    baseUrl: 'https://127.0.0.1:12345',
    wsUrl: 'wss://127.0.0.1:12345/stream',
    token: 'test-token',
    certPath: '/fixture/cert.pem',
    certSha256: 'test-fingerprint',
  };
  expect(parseAttachment(JSON.stringify(fixture)).config.token).toBe('test-token');
  expect(() => parseAttachment(JSON.stringify({ ...fixture, schema: 2 }))).toThrow(
    'Invalid daemon connection',
  );
  expect(() =>
    parseAttachment(JSON.stringify({ ...fixture, baseUrl: 'https://example.invalid:12345' })),
  ).toThrow('loopback');
  expect(() =>
    parseAttachment(JSON.stringify({ ...fixture, wsUrl: 'wss://example.invalid:12345/stream' })),
  ).toThrow('stream endpoint');
});
