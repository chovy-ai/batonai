import { IInstantiationService } from '@batonai/bedrock/di';
import { Disposable, type IDisposable, makeSafeDisposable } from '@batonai/bedrock/dispose';
import { IDaemonStreamService } from '@batonai/infra';
import { ConversationManager } from './conversation-manager';

interface Retained {
  readonly manager: ConversationManager;
  holds: number;
}

export class RetentionManager extends Disposable {
  static readonly deps = [IInstantiationService, IDaemonStreamService] as const;
  private readonly entries = new Map<string, Retained>();
  private readonly inactive = new Set<string>();

  constructor(
    private readonly instantiation: IInstantiationService,
    stream: IDaemonStreamService,
  ) {
    super();
    this._register(
      stream.onResync(async () => {
        for (const { holds, manager } of this.entries.values()) {
          if (holds > 0) {
            manager.refresh();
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
      const manager = this._register(this.instantiation.createInstance(ConversationManager, id));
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
        this.remove(oldest);
      }
    }
  }

  override dispose(): void {
    this.entries.clear();
    this.inactive.clear();
    super.dispose();
  }
}
