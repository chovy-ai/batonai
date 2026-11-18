import { type ChildProcessWithoutNullStreams, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createWriteStream, mkdirSync, type WriteStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { request } from 'node:https';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { Emitter } from '@batonai/bedrock/event';
import type { DaemonConfig } from '@batonai/core';
import { type DaemonCertificate, ICertificateService } from './certificate.interface';
import type { IDaemonProcessService } from './daemon-process.interface';
import { IDesktopEnvironment } from './environment.interface';

interface ReadyDaemon {
  config: DaemonConfig;
  certificate: DaemonCertificate;
}

function connection(baseUrl: string, token: string): DaemonConfig {
  return { baseUrl, token, wsUrl: `wss://${new URL(baseUrl).host}/stream` };
}

function attachedURL(value: string): string {
  const url = new URL(value);
  if (
    !/^https:\/\/127\.0\.0\.1:\d+\/?$/.test(value) ||
    url.protocol !== 'https:' ||
    url.hostname !== '127.0.0.1'
  )
    throw new Error('BATONAI_DAEMON_URL must be an HTTPS loopback address with a port');
  return url.origin;
}

export class DaemonProcessService implements IDaemonProcessService {
  declare readonly _serviceBrand: undefined;
  static readonly deps = [IDesktopEnvironment, ICertificateService] as const;
  private process?: ChildProcessWithoutNullStreams;
  private ready?: ReadyDaemon;
  private log?: WriteStream;
  private stopping = false;
  private shutdown?: Promise<void>;
  private readonly startup = new AbortController();
  private readonly exited = new Emitter<[Error]>();
  readonly onUnexpectedExit = this.exited.event;

  constructor(
    private readonly environment: IDesktopEnvironment,
    private readonly certificates: ICertificateService,
  ) {}

  async start(): Promise<void> {
    if (this.process || this.ready || this.stopping) throw new Error('Daemon cannot start again');
    if (!this.environment.packaged) {
      const {
        BATONAI_DAEMON_URL: url,
        BATONAI_DAEMON_TOKEN: token,
        BATONAI_DAEMON_TLS_DIR: dir,
      } = process.env;
      if (url || dir) {
        if (!url || !token || !dir)
          throw new Error('Attach mode requires daemon URL, token and TLS directory');
        await this.attach(url, token, dir);
        return;
      }
    }
    await this.spawnDaemon();
  }

  private async attach(url: string, token: string, dir: string): Promise<void> {
    const config = connection(attachedURL(url), token);
    const certPem = await readFile(join(dir, 'cert.pem'), 'utf8');
    const certificate = { certPem, certSha256: this.certificates.fingerprint(certPem) };
    const version = await this.getAttachedVersion(config, certificate);
    this.startup.signal.throwIfAborted();
    this.checkVersion(version);
    this.ready = { config, certificate };
  }

  private getAttachedVersion(
    config: DaemonConfig,
    certificate: DaemonCertificate,
  ): Promise<string> {
    return new Promise((resolve, reject) => {
      const req = request(
        `${config.baseUrl}/batonai.daemon.v1.DaemonService/GetInfo`,
        {
          ...this.certificates.tlsOptions(certificate),
          method: 'POST',
          signal: AbortSignal.any([this.startup.signal, AbortSignal.timeout(5000)]),
          headers: {
            Authorization: `Bearer ${config.token}`,
            'Content-Type': 'application/json',
            'Connect-Protocol-Version': '1',
          },
        },
        (response) => {
          if (response.statusCode !== 200) {
            response.resume();
            reject(new Error(`Attached daemon GetInfo returned HTTP ${response.statusCode}`));
            return;
          }
          response.setEncoding('utf8');
          let body = '';
          response.on('data', (chunk: string) => {
            body += chunk;
            if (body.length > 65_536)
              req.destroy(new Error('Attached daemon response is too large'));
          });
          response.once('error', reject);
          response.once('end', () => {
            try {
              const info: unknown = JSON.parse(body);
              if (
                typeof info !== 'object' ||
                !info ||
                !('version' in info) ||
                typeof info.version !== 'string'
              )
                throw new Error('Invalid metadata from attached daemon');
              resolve(info.version);
            } catch (error) {
              reject(error);
            }
          });
        },
      );
      req.once('error', reject);
      req.end('{}');
    });
  }

  private async spawnDaemon(): Promise<void> {
    const token = randomBytes(32).toString('hex');
    mkdirSync(dirname(this.environment.logPath), { recursive: true });
    this.log = createWriteStream(this.environment.logPath, { flags: 'a', mode: 0o600 });
    this.log.on('error', () => this.process?.stdin.end());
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
    child.stderr.pipe(this.log);
    const lines = createInterface({ input: child.stdout });
    let ready = false;
    try {
      await new Promise<void>((resolve, reject) => {
        const fail = (error: Error) => {
          if (!ready) reject(error);
          else if (!this.stopping) this.exited.fire(error);
        };
        const timeout = setTimeout(
          () => reject(new Error('Daemon startup timed out after 10 seconds')),
          10_000,
        );
        const clear = () => clearTimeout(timeout);
        child.once('error', (error) => {
          clear();
          fail(error);
        });
        child.once('exit', (code, signal) => {
          clear();
          this.ready = undefined;
          lines.close();
          this.log?.end();
          fail(new Error(`Daemon exited (code=${code}, signal=${signal})`));
        });
        lines.on('line', (line) => {
          if (ready) return;
          try {
            this.startup.signal.throwIfAborted();
            this.ready = this.parseReady(line, child.pid, token);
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
      lines.close();
      await this.stop();
      throw error;
    }
  }

  private parseReady(line: string, pid: number | undefined, token: string): ReadyDaemon {
    const message: unknown = JSON.parse(line);
    if (
      typeof message !== 'object' ||
      !message ||
      !('event' in message) ||
      message.event !== 'ready' ||
      !('port' in message) ||
      typeof message.port !== 'number' ||
      !Number.isInteger(message.port) ||
      message.port < 1 ||
      message.port > 65535 ||
      !('pid' in message) ||
      message.pid !== pid ||
      !('version' in message) ||
      typeof message.version !== 'string' ||
      !message.version ||
      !('certSha256' in message) ||
      typeof message.certSha256 !== 'string' ||
      !('certPem' in message) ||
      typeof message.certPem !== 'string' ||
      this.certificates.fingerprint(message.certPem) !== message.certSha256
    )
      throw new Error('Invalid daemon ready handshake');
    this.checkVersion(message.version);
    return {
      config: connection(`https://127.0.0.1:${message.port}`, token),
      certificate: { certPem: message.certPem, certSha256: message.certSha256 },
    };
  }

  private checkVersion(version: string): void {
    if (version === this.environment.appVersion) return;
    const message = `Daemon version ${version} differs from BatonAI ${this.environment.appVersion}`;
    if (this.environment.packaged) throw new Error(message);
    console.warn(message);
  }

  getConfig(): DaemonConfig {
    if (!this.ready) throw new Error('Daemon is not ready');
    return { ...this.ready.config };
  }

  getCertificate(): DaemonCertificate {
    if (!this.ready) throw new Error('Daemon is not ready');
    return { ...this.ready.certificate };
  }

  stop(): Promise<void> {
    if (this.shutdown) return this.shutdown;
    this.stopping = true;
    this.startup.abort();
    this.ready = undefined;
    this.shutdown = this.stopChild();
    return this.shutdown;
  }

  private async stopChild(): Promise<void> {
    const child = this.process;
    if (child && child.pid !== undefined && child.exitCode === null && child.signalCode === null) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(() => {
          child.kill('SIGKILL');
          resolve();
        }, 5000);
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

  dispose(): void {
    this.stopping = true;
    this.startup.abort();
    this.process?.stdin.end();
    this.exited.dispose();
  }
}
