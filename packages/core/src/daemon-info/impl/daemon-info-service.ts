import { Disposable, makeSafeDisposable } from '@batonai/bedrock/dispose';
import { reaction, runInAction } from 'mobx';
import { IDaemonClientService } from '../../daemon-client/daemon-client.interface';
import { IDaemonStreamService } from '../../daemon-stream/daemon-stream.interface';
import type { IDaemonInfoModel, IDaemonInfoService } from '../daemon-info.interface';
import { DaemonInfoModel } from './daemon-info-model';

export class DaemonInfoService extends Disposable implements IDaemonInfoService {
  static readonly deps = [IDaemonClientService, IDaemonStreamService] as const;
  declare readonly _serviceBrand: undefined;
  private readonly state = new DaemonInfoModel();
  readonly model: IDaemonInfoModel = this.state;
  private readonly lifetime = new AbortController();
  private refreshId = 0;

  constructor(
    private readonly daemon: IDaemonClientService,
    stream: IDaemonStreamService,
  ) {
    super();
    this._register(makeSafeDisposable(() => this.lifetime.abort()));
    this._register(
      makeSafeDisposable(
        reaction(
          () => stream.model.connected,
          (connected) => {
            if (connected) {
              void this.load();
            }
          },
          { fireImmediately: true },
        ),
      ),
    );
    this._register(stream.onResync((signal) => this.load(signal)));
  }

  private async load(session?: AbortSignal): Promise<void> {
    const signal = session
      ? AbortSignal.any([this.lifetime.signal, session])
      : this.lifetime.signal;
    const id = ++this.refreshId;
    try {
      const info = await this.daemon.getInfo(signal);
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
          this.state.error = error instanceof Error ? error.message : String(error);
        });
      }
    }
  }
}
