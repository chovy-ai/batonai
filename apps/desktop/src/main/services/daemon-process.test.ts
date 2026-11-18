import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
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
};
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
afterEach(() => vi.useRealTimers());
it('waits for a valid handshake and keeps credentials out of command-line arguments', async () => {
  const service = new DaemonProcessService(environment);
  expect(() => service.getConfig()).toThrow('not ready');
  const start = service.start();
  const [, args, options] = mocks.spawn.mock.calls[0] ?? [];
  expect(args).toEqual(['--listen', '127.0.0.1:0', '--allowed-origin', 'app://batonai']);
  expect(options.env.BATONAI_DAEMON_TOKEN).toMatch(/^[a-f0-9]{64}$/);
  process.stdout.write('{"event":"ready","port":12345,"pid":123,"version":"test"}\n');
  await start;
  expect(service.getConfig().baseUrl).toBe('http://127.0.0.1:12345');
  await service.stop();
  expect(process.stdin.writableEnded).toBe(true);
  expect(process.kill).toHaveBeenCalledWith('SIGTERM');
  service.dispose();
});
it('rejects malformed readiness and shuts down the child', async () => {
  const service = new DaemonProcessService(environment);
  const result = expect(service.start()).rejects.toThrow('Invalid daemon ready handshake');
  process.stdout.write('{"event":"ready","port":70000,"pid":123,"version":"test"}\n');
  await result;
  expect(process.kill).toHaveBeenCalledWith('SIGTERM');
  service.dispose();
});
it('reports unexpected exits and invalidates credentials', async () => {
  const service = new DaemonProcessService(environment);
  const start = service.start();
  process.stdout.write('{"event":"ready","port":12345,"pid":123,"version":"test"}\n');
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
  const service = new DaemonProcessService(environment);
  const result = expect(service.start()).rejects.toThrow('timed out');
  await vi.advanceTimersByTimeAsync(10_000);
  await result;
  expect(process.kill).toHaveBeenCalledWith('SIGTERM');
  service.dispose();
});
it('handles spawn failure without waiting for an exit event that will never occur', async () => {
  const service = new DaemonProcessService(environment);
  process.pid = undefined;
  const result = expect(service.start()).rejects.toThrow('ENOENT');
  process.emit('error', new Error('ENOENT'));
  await result;
  service.dispose();
});
