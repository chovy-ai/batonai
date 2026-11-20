import { Disposable, makeSafeDisposable } from '@batonai/bedrock/dispose';
import { IDaemonInfoDataService } from '@batonai/data-service';
import { DaemonRequestError, type DaemonStreamStatus, IDaemonStreamService } from '@batonai/infra';
import { runInAction } from 'mobx';
import type { IDaemonStatusModel, IDaemonStatusService } from '../daemon-status.interface';
import { DaemonStatusModel } from './daemon-status-model';

export class DaemonStatusService extends Disposable implements IDaemonStatusService {
  static readonly deps = [IDaemonInfoDataService, IDaemonStreamService] as const;
  declare readonly _serviceBrand: undefined;
  private readonly state = new DaemonStatusModel();
  readonly model: IDaemonStatusModel = this.state;
  private readonly lifetime = new AbortController();
  private started = false;
  private refreshId = 0;

  constructor(
    private readonly metadata: IDaemonInfoDataService,
    private readonly stream: IDaemonStreamService,
  ) {
    super();
    this._register(makeSafeDisposable(() => this.lifetime.abort()));
  }

  start(): void {
    if (this.started || this.lifetime.signal.aborted) {
      return;
    }
    this.started = true;
    this._register(this.stream.onResync((signal) => this.refresh(signal)));
    this._register(this.stream.onDidChangeStatus((status) => this.updateStatus(status)));
    this.updateStatus(this.stream.status);
  }

  private updateStatus(status: DaemonStreamStatus): void {
    runInAction(() => {
      this.state.status = status;
    });
    if (status === 'connected') {
      void this.refresh();
    }
  }

  private async refresh(session?: AbortSignal): Promise<void> {
    const signal = session
      ? AbortSignal.any([this.lifetime.signal, session])
      : this.lifetime.signal;
    const id = ++this.refreshId;
    try {
      const info = await this.metadata.getInfo(signal);
      if (signal.aborted || id !== this.refreshId) {
        return;
      }
      runInAction(() => {
        this.state.info = info;
        this.state.error = undefined;
      });
    } catch (error) {
      if (signal.aborted) {
        return;
      }
      if (session) {
        throw error;
      }
      if (id === this.refreshId) {
        runInAction(() => {
          this.state.error = describeError(error);
        });
      }
    }
  }
}

function describeError(error: unknown): NonNullable<IDaemonStatusModel['error']> {
  const message = error instanceof Error ? error.message : String(error);
  if (!(error instanceof DaemonRequestError)) {
    return { message };
  }
  const trace = error.traceId ? `，trace ${error.traceId}` : '';
  return { message, diagnostic: `${message}（code ${error.code}${trace}）` };
}
