import { IInstantiationService } from '@batonai/bedrock/di';
import { Disposable, type IDisposable, makeSafeDisposable } from '@batonai/bedrock/dispose';
import type { Provider } from '@batonai/data-service';
import { IDaemonStreamService } from '@batonai/infra';
import { runInAction } from 'mobx';
import { ConversationManager } from './conversation-manager';
import type { PendingMessageModel } from './pending-message-model';

interface Retained {
  readonly manager: ConversationManager;
  holds: number;
}

export class RetentionManager extends Disposable {
  static readonly deps = [IInstantiationService, IDaemonStreamService] as const;
  private readonly entries = new Map<string, Retained>();
  private readonly pending = new Map<string, ReadonlyMap<string, PendingMessageModel>>();
  private readonly inactive = new Set<string>();

  constructor(
    private readonly onSnapshot: (provider: Provider) => void,
    private readonly instantiation: IInstantiationService,
    stream: IDaemonStreamService,
  ) {
    super();
    this._register(
      stream.onResync(async () => {
        for (const { holds, manager } of this.entries.values()) {
          if (holds > 0) {
            manager.refresh(true);
          }
        }
      }),
    );
  }

  get(id: string): ConversationManager | undefined {
    return this.entries.get(id)?.manager;
  }

  open(id: string): IDisposable {
    let entry = this.entries.get(id);
    if (!entry) {
      const manager = this._register(
        this.instantiation.createInstance(ConversationManager, id, this.onSnapshot),
      );
      const pending = this.pending.get(id);
      if (pending) {
        runInAction(() => {
          for (const [key, message] of pending) {
            manager.model.pending.set(key, message);
          }
        });
        this.pending.delete(id);
      }
      entry = { manager, holds: 0 };
      this.entries.set(id, entry);
    }
    this.inactive.delete(id);
    if (entry.holds++ === 0) {
      entry.manager.start();
    }
    return makeSafeDisposable(() => this.release(id, entry));
  }

  remove(id: string): void {
    this.pending.delete(id);
    const entry = this.entries.get(id);
    if (entry) {
      this.entries.delete(id);
      this.inactive.delete(id);
      this._store.delete(entry.manager);
    }
  }

  private release(id: string, entry: Retained): void {
    if (this.entries.get(id) !== entry || --entry.holds > 0) {
      return;
    }
    entry.manager.stop();
    this.inactive.add(id);
    if (this.inactive.size > 20) {
      const oldest = this.inactive.values().next().value;
      if (oldest !== undefined) {
        const pending = this.entries.get(oldest)?.manager.model.pending;
        this.remove(oldest);
        if (pending?.size) {
          this.pending.set(oldest, new Map(pending));
        }
      }
    }
  }

  override dispose(): void {
    this.entries.clear();
    this.pending.clear();
    this.inactive.clear();
    super.dispose();
  }
}
