import { type ChildProcessWithoutNullStreams, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createWriteStream, mkdirSync, type WriteStream } from 'node:fs';
import { dirname } from 'node:path';
import { createInterface } from 'node:readline';
import { Emitter } from '@batonai/bedrock/event';
import type { DaemonConfig } from '@batonai/core';
import type { IDaemonProcessService } from './daemon-process.interface';
import { IDesktopEnvironment } from './environment.interface';

export class DaemonProcessService implements IDaemonProcessService {
  declare readonly _serviceBrand: undefined;
  static readonly deps = [IDesktopEnvironment] as const;
  private process?: ChildProcessWithoutNullStreams;
  private config?: DaemonConfig;
  private log?: WriteStream;
  private stopping = false;
  private readonly exited = new Emitter<[Error]>();
  readonly onUnexpectedExit = this.exited.event;
  constructor(private readonly environment: IDesktopEnvironment) {}
  async start(): Promise<void> {
    if (this.process) throw new Error('Daemon is already started');
    this.stopping = false;
    const token = randomBytes(32).toString('hex');
    mkdirSync(dirname(this.environment.logPath), { recursive: true });
    this.log = createWriteStream(this.environment.logPath, { flags: 'a', mode: 0o600 });
    this.log.on('error', () => {
      this.process?.stdin.end();
    });
    const child = spawn(
      this.environment.daemonPath,
      ['--listen', '127.0.0.1:0', '--allowed-origin', this.environment.allowedOrigin],
      {
        env: { ...process.env, BATONAI_DAEMON_TOKEN: token },
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      },
    );
    this.process = child;
    child.stdin.on('error', () => {});
    child.stderr.pipe(this.log);
    const lines = createInterface({ input: child.stdout });
    let ready = false;
    try {
      await new Promise<void>((resolve, reject) => {
        const fail = (error: Error) => {
          if (!ready) reject(error);
          else if (!this.stopping) this.exited.fire(error);
        };
        const timeout = setTimeout(() => {
          reject(new Error('Daemon startup timed out after 10 seconds'));
        }, 10_000);
        const clear = () => clearTimeout(timeout);
        child.once('error', (error) => {
          clear();
          fail(error);
        });
        child.once('exit', (code, signal) => {
          clear();
          this.config = undefined;
          lines.close();
          this.log?.end();
          fail(new Error(`Daemon exited (code=${code}, signal=${signal})`));
        });
        lines.on('line', (line) => {
          if (ready) return;
          try {
            const message: unknown = JSON.parse(line);
            if (
              typeof message !== 'object' ||
              message === null ||
              !('event' in message) ||
              message.event !== 'ready' ||
              !('port' in message) ||
              !Number.isInteger(message.port) ||
              Number(message.port) < 1 ||
              Number(message.port) > 65535 ||
              !('pid' in message) ||
              message.pid !== child.pid ||
              !('version' in message) ||
              typeof message.version !== 'string'
            )
              throw new Error('Invalid daemon ready handshake');
            this.config = { baseUrl: `http://127.0.0.1:${message.port}`, token };
            ready = true;
            clear();
            resolve();
          } catch (error) {
            clear();
            reject(error);
          }
        });
      });
    } catch (error) {
      await this.stop();
      throw error;
    }
  }
  getConfig(): DaemonConfig {
    if (!this.config) throw new Error('Daemon is not ready');
    return { ...this.config };
  }
  async stop(): Promise<void> {
    this.stopping = true;
    this.config = undefined;
    const child = this.process;
    if (!child || child.pid === undefined || child.exitCode !== null || child.signalCode !== null) {
      this.process = undefined;
      this.log?.end();
      return;
    }
    await new Promise<void>((resolve) => {
      const timeout = setTimeout(() => {
        child.kill('SIGKILL');
      }, 5000);
      child.once('exit', () => {
        clearTimeout(timeout);
        resolve();
      });
      child.stdin.end();
      child.kill('SIGTERM');
    });
    this.process = undefined;
    this.log?.end();
  }
  dispose(): void {
    this.stopping = true;
    this.process?.stdin.end();
    this.exited.dispose();
  }
}
