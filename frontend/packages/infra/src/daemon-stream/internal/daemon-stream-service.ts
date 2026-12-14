import { IInstantiationService } from '@batonai/bedrock/di';
import { Disposable } from '@batonai/bedrock/dispose';
import { Emitter } from '@batonai/bedrock/event';
import type {
  DaemonEvent,
  DaemonStreamStatus,
  IDaemonStreamService,
} from '../contract/daemon-stream.interface';
import { ConnectionManager } from './connection-manager';
import { SubscriptionManager } from './subscription-manager';

export class DaemonStreamService extends Disposable implements IDaemonStreamService {
  static readonly deps = [IInstantiationService] as const;
  declare readonly _serviceBrand: undefined;
  private currentStatus: DaemonStreamStatus = 'connecting';
  private readonly statusChanged = this._register(new Emitter<[DaemonStreamStatus]>());
  readonly onDidChangeStatus = this.statusChanged.event;

  get status(): DaemonStreamStatus {
    return this.currentStatus;
  }
  private readonly subscriptions: SubscriptionManager;
  private readonly connection: ConnectionManager;

  constructor(binary: boolean, instantiation: IInstantiationService) {
    super();
    this.subscriptions = this._register(instantiation.createInstance(SubscriptionManager));
    this.connection = this._register(
      instantiation.createInstance(
        ConnectionManager,
        binary,
        (status) => {
          if (this.currentStatus !== status) {
            this.currentStatus = status;
            this.statusChanged.fire(status);
          }
        },
        this.subscriptions,
      ),
    );
  }

  start(): void {
    this.connection.start();
  }

  subscribe(topic: string, receive: (event: DaemonEvent) => void) {
    return this.subscriptions.subscribe(topic, receive);
  }

  onResync(refresh: (signal: AbortSignal) => Promise<void>) {
    return this.subscriptions.onResync(refresh);
  }
}
