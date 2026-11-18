import { IInstantiationService } from '@batonai/bedrock/di';
import { Disposable } from '@batonai/bedrock/dispose';
import type {
  DaemonEvent,
  IDaemonStreamModel,
  IDaemonStreamService,
} from '../daemon-stream.interface';
import { ConnectionManager } from './connection-manager';
import { DaemonStreamModel } from './daemon-stream-model';
import { SubscriptionManager } from './subscription-manager';

export class DaemonStreamService extends Disposable implements IDaemonStreamService {
  static readonly deps = [IInstantiationService] as const;
  declare readonly _serviceBrand: undefined;
  private readonly state = new DaemonStreamModel();
  readonly model: IDaemonStreamModel = this.state;
  private readonly subscriptions: SubscriptionManager;
  private readonly connection: ConnectionManager;

  constructor(binary: boolean, instantiation: IInstantiationService) {
    super();
    this.subscriptions = this._register(instantiation.createInstance(SubscriptionManager));
    this.connection = this._register(
      instantiation.createInstance(ConnectionManager, binary, this.state, this.subscriptions),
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
