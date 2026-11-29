import { IInstantiationService } from '@batonai/bedrock/di';
import { Disposable, type IDisposable, makeSafeDisposable } from '@batonai/bedrock/dispose';
import type { Provider } from '@batonai/data-service';
import type { SessionHandlers } from '@batonai/session-base';
import { reaction } from 'mobx';
import { ConversationManager } from './conversation-manager';

interface Retained {
  readonly manager: ConversationManager;
  holds: number;
  watch: IDisposable;
}

export class RetentionManager extends Disposable {
  static readonly deps = [IInstantiationService] as const;
  private readonly entries = new Map<string, Retained>();
  private readonly inactive = new Set<string>();

  constructor(
    private readonly onSnapshot: (provider: Provider) => void,
    private readonly handlers: (id: string) => SessionHandlers,
    private readonly instantiation: IInstantiationService,
  ) {
    super();
  }

  get(id: string): ConversationManager | undefined {
    return this.entries.get(id)?.manager;
  }

  open(id: string): IDisposable {
    let entry = this.entries.get(id);
    if (!entry) {
      const manager = this._register(
        this.instantiation.createInstance(
          ConversationManager,
          id,
          this.onSnapshot,
          this.handlers(id),
        ),
      );
      entry = {
        manager,
        holds: 0,
        watch: this._register(
          makeSafeDisposable(
            reaction(
              () =>
                [...(manager.session?.pending.values() ?? [])].some(
                  (pending) =>
                    pending.status === 'sending' && !pending.submissionId && !pending.messageId,
                ),
              () => this.trim(),
            ),
          ),
        ),
      };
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
      this._store.delete(entry.watch);
      this._store.delete(entry.manager);
    }
  }

  private release(id: string, entry: Retained): void {
    if (this.entries.get(id) !== entry || --entry.holds > 0) {
      return;
    }
    entry.manager.stop();
    this.inactive.add(id);
    this.trim();
  }

  private trim(): void {
    for (const id of this.inactive) {
      if (this.inactive.size <= 20) {
        break;
      }
      const pending = this.entries.get(id)?.manager.session?.pending;
      if (
        ![...(pending?.values() ?? [])].some(
          (message) => message.status === 'sending' && !message.submissionId && !message.messageId,
        )
      ) {
        this.remove(id);
      }
    }
  }

  override dispose(): void {
    this.entries.clear();
    this.inactive.clear();
    super.dispose();
  }
}
