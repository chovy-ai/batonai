import { IInstantiationService } from '@batonai/bedrock/di';
import { Disposable, makeSafeDisposable } from '@batonai/bedrock/dispose';
import { Emitter } from '@batonai/bedrock/event';
import type { DaemonEndpoint } from '../../../../renderer/desktop-bridge/contract/desktop-bridge.interface';
import type { DaemonCertificate } from '../../certificate/contract/certificate.interface';
import { IDesktopEnvironmentService } from '../../desktop-environment/contract/desktop-environment.interface';
import type { IDaemonProcessService } from '../contract/daemon-process.interface';
import { AttachManager } from './attach-manager';
import { ChildProcessManager } from './child-process-manager';
import type { ReadyDaemon } from './handshake';

export class DaemonProcessService extends Disposable implements IDaemonProcessService {
  static readonly deps = [IDesktopEnvironmentService, IInstantiationService] as const;
  declare readonly _serviceBrand: undefined;
  private ready?: ReadyDaemon;
  private starting = false;
  private startedChild = false;
  private readonly startup = new AbortController();
  private readonly exited = this._register(new Emitter<[Error]>());
  readonly onUnexpectedExit = this.exited.event;
  private readonly child: ChildProcessManager;
  private readonly attached: AttachManager;

  constructor(
    private readonly environment: IDesktopEnvironmentService,
    instantiation: IInstantiationService,
  ) {
    super();
    this._register(makeSafeDisposable(() => this.invalidate()));
    this.child = this._register(instantiation.createInstance(ChildProcessManager));
    this.attached = this._register(instantiation.createInstance(AttachManager));
    this._register(
      this.child.onUnexpectedExit((error) => {
        this.ready = undefined;
        this.exited.fire(error);
      }),
    );
  }

  async start(): Promise<void> {
    if (this.starting || this.startedChild || this.ready || this.startup.signal.aborted) {
      throw new Error('Daemon cannot start again');
    }
    this.starting = true;
    try {
      if (!this.environment.packaged) {
        const file = process.env.BATONAI_DAEMON_ENDPOINT;
        if (file) {
          this.acceptReady(await this.attached.attach(file, this.startup.signal));
          return;
        }
      }
      this.startedChild = true;
      try {
        await this.child.start(this.startup.signal, (ready) => this.acceptReady(ready));
      } catch (error) {
        this.invalidate();
        throw error;
      }
    } finally {
      this.starting = false;
    }
  }

  private acceptReady({ endpoint, certificate, version }: ReadyDaemon & { version: string }): void {
    this.startup.signal.throwIfAborted();
    if (version !== this.environment.appVersion) {
      const message = `Daemon version ${version} differs from BatonAI ${this.environment.appVersion}`;
      if (this.environment.packaged) {
        throw new Error(message);
      }
      process.stderr.write(`${message}\n`);
    }
    this.ready = { endpoint, certificate };
  }

  getDaemonEndpoint(): DaemonEndpoint {
    if (!this.ready) {
      throw new Error('Daemon is not ready');
    }
    return { ...this.ready.endpoint };
  }

  getCertificate(): DaemonCertificate {
    if (!this.ready) {
      throw new Error('Daemon is not ready');
    }
    return { ...this.ready.certificate };
  }

  stop(): Promise<void> {
    this.invalidate();
    return this.child.stop();
  }

  private invalidate(): void {
    this.startup.abort();
    this.ready = undefined;
  }
}
