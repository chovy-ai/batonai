import { type ChildProcessWithoutNullStreams, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createWriteStream, mkdirSync, type WriteStream } from 'node:fs';
import { dirname } from 'node:path';
import { createInterface } from 'node:readline';
import { Disposable } from '@batonai/bedrock/dispose';
import { Emitter } from '@batonai/bedrock/event';
import { ICertificateService } from '../../certificate/certificate.interface';
import { IDesktopEnvironmentService } from '../../desktop-environment/desktop-environment.interface';
import {
  DaemonExitError,
  EXIT_BUDGET_MS,
  parseFatal,
  parseReady,
  READY_BUDGET_MS,
  type ReadyDaemon,
} from './handshake';

export class ChildProcessManager extends Disposable {
  static readonly deps = [IDesktopEnvironmentService, ICertificateService] as const;
  private process?: ChildProcessWithoutNullStreams;
  private log?: WriteStream;
  private shutdown?: Promise<void>;
  private readonly exited = this._register(new Emitter<[Error]>());
  readonly onUnexpectedExit = this.exited.event;

  constructor(
    private readonly environment: IDesktopEnvironmentService,
    private readonly certificates: ICertificateService,
  ) {
    super();
  }

  async start(
    signal: AbortSignal,
    onReady: (ready: ReadyDaemon & { version: string }) => void,
  ): Promise<void> {
    signal.throwIfAborted();
    const token = randomBytes(32).toString('hex');
    mkdirSync(dirname(this.environment.logPath), { recursive: true });
    const log = createWriteStream(this.environment.logPath, { flags: 'a', mode: 0o600 });
    this.log = log;
    log.on('error', () => this.process?.stdin.end());
    try {
      const child = spawn(
        this.environment.daemonPath,
        [
          '--listen',
          '127.0.0.1:0',
          '--allowed-origin',
          this.environment.allowedOrigin,
          '--tls-dir',
          this.environment.tlsDir,
        ],
        {
          env: { ...process.env, BATONAI_DAEMON_TOKEN: token },
          stdio: ['pipe', 'pipe', 'pipe'],
          windowsHide: true,
        },
      );
      this.process = child;
      child.stdin.on('error', () => {});
      child.stderr.pipe(log);
      await this.waitReady(child, token, signal, onReady);
    } catch (error) {
      await this.stop();
      throw error;
    }
  }

  private waitReady(
    child: ChildProcessWithoutNullStreams,
    token: string,
    signal: AbortSignal,
    onReady: (ready: ReadyDaemon & { version: string }) => void,
  ): Promise<void> {
    const lines = createInterface({ input: child.stdout });
    return new Promise((resolve, reject) => {
      let ready = false;
      let reported = false;
      let fatal: ReturnType<typeof parseFatal>;
      const abort = () => fail(signal.reason);
      const timeout = setTimeout(
        () => fail(new Error(`Daemon startup timed out after ${READY_BUDGET_MS / 1000} seconds`)),
        READY_BUDGET_MS,
      );
      const finishStartup = () => {
        clearTimeout(timeout);
        signal.removeEventListener('abort', abort);
      };
      const fail = (error: Error) => {
        if (reported) {
          return;
        }
        reported = true;
        finishStartup();
        if (!ready) {
          reject(error);
        } else if (!signal.aborted) {
          this.exited.fire(error);
        }
      };
      lines.on('line', (line) => {
        try {
          fatal = parseFatal(line) ?? fatal;
          if (!ready && !fatal && !reported) {
            onReady(
              parseReady(line, child.pid, token, (pem) => this.certificates.fingerprint(pem)),
            );
            ready = true;
            finishStartup();
            resolve();
          }
        } catch (error) {
          fail(error instanceof Error ? error : new Error(String(error)));
        }
      });
      signal.addEventListener('abort', abort, { once: true });
      child.once('error', fail);
      // The close event follows stdout drainage. A fatal line can arrive after the exit event.
      child.once('close', (code, reason) => {
        lines.close();
        this.log?.end();
        fail(new DaemonExitError(code, reason, fatal));
      });
      if (signal.aborted) {
        abort();
      }
    });
  }

  stop(): Promise<void> {
    this.shutdown ??= this.stopChild();
    return this.shutdown;
  }

  private async stopChild(): Promise<void> {
    const child = this.process;
    if (child && child.pid !== undefined && child.exitCode === null && child.signalCode === null) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(() => {
          child.kill('SIGKILL');
          resolve();
        }, EXIT_BUDGET_MS);
        child.once('exit', () => {
          clearTimeout(timer);
          resolve();
        });
        child.stdin.end();
        child.kill('SIGTERM');
      });
    }
    this.process = undefined;
    this.log?.end();
  }

  override dispose(): void {
    this.process?.stdin.end();
    this.log?.end();
    super.dispose();
  }
}
