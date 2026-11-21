import {
  Disposable,
  type IDisposable,
  MutableDisposable,
  setDisposableTimeout,
} from '@batonai/bedrock/dispose';
import {
  type ConversationSummary,
  IAgentConversationDataService,
  type ListPush,
} from '@batonai/data-service';
import { IDaemonStreamService } from '@batonai/infra';
import { runInAction } from 'mobx';
import { describeError } from '../../common/conversation-error';
import { ConversationListModel } from './conversation-list-model';

export class ListManager extends Disposable {
  static readonly deps = [IAgentConversationDataService, IDaemonStreamService] as const;
  readonly model = new ConversationListModel();
  private readonly retryTimer = this._register(new MutableDisposable<IDisposable>());
  private readonly lifetime = new AbortController();
  private readonly buffer: ListPush[] = [];
  private reading = false;
  private started = false;
  private confirmed = false;
  private failures = 0;
  private refreshPending = false;

  constructor(
    private readonly onDelete: (id: string) => void,
    private readonly data: IAgentConversationDataService,
    private readonly stream: IDaemonStreamService,
  ) {
    super();
  }

  start(): void {
    if (this.started) {
      return;
    }
    this.started = true;
    const subscription = this._register(
      this.data.subscribeConversations((push) => this.receive(push)),
    );
    this._register(this.stream.onResync(async () => this.refresh()));
    void subscription.ready.then((ready) => {
      if (ready && !this.lifetime.signal.aborted) {
        this.confirmed = true;
        void this.read();
      }
    });
  }

  private refresh(): void {
    if (!this.confirmed) {
      return;
    }
    if (this.reading) {
      this.refreshPending = true;
    } else {
      void this.read();
    }
  }

  private async read(): Promise<void> {
    this.reading = true;
    this.retryTimer.clear();
    try {
      const result = await this.data.listConversations(undefined, this.lifetime.signal);
      if (this.lifetime.signal.aborted) {
        return;
      }
      const removed: string[] = [];
      runInAction(() => {
        const active = new Set(result.conversations.map((row) => row.conversationId));
        for (const [id, row] of this.model.summaries) {
          if (
            !active.has(id) &&
            row.listSeq <= result.listSeq &&
            this.markDeleted(id, result.listSeq)
          ) {
            removed.push(id);
          }
        }
        for (const row of result.conversations) {
          this.mergeSummary(row);
        }
        this.model.listSeq = Math.max(this.model.listSeq, result.listSeq);
        this.model.status = 'ready';
        this.model.error = undefined;
      });
      this.failures = 0;
      for (const id of removed) {
        this.onDelete(id);
      }
      for (const push of this.buffer.splice(0)) {
        this.apply(push);
      }
    } catch (error) {
      if (!this.lifetime.signal.aborted) {
        this.fail(error);
      }
    } finally {
      this.reading = false;
      if (this.refreshPending && !this.lifetime.signal.aborted) {
        this.refreshPending = false;
        void this.read();
      }
    }
  }

  private receive(push: ListPush): void {
    if (this.reading || this.model.status === 'loading') {
      this.buffer.push(push);
    } else {
      this.apply(push);
    }
  }

  private apply(push: ListPush): void {
    if (push.type === 'invalid') {
      this.fail(push.error);
      return;
    }
    const removed = runInAction(() => {
      this.model.listSeq = Math.max(this.model.listSeq, push.listSeq);
      if (push.type === 'conversation.deleted') {
        return this.markDeleted(push.conversationId, push.listSeq);
      }
      for (const row of push.conversations) {
        this.mergeSummary(row);
      }
      return false;
    });
    if (removed && push.type === 'conversation.deleted') {
      this.onDelete(push.conversationId);
    }
  }

  private mergeSummary(row: ConversationSummary): void {
    const current = this.model.summaries.get(row.conversationId);
    const deleted = this.model.deleted.get(row.conversationId);
    if (row.listSeq > (current?.listSeq ?? -1) && row.listSeq > (deleted ?? -1)) {
      this.model.summaries.set(row.conversationId, row);
    }
  }

  private markDeleted(id: string, seq: number): boolean {
    if (
      seq <= (this.model.deleted.get(id) ?? -1) ||
      seq < (this.model.summaries.get(id)?.listSeq ?? -1)
    ) {
      return false;
    }
    this.model.deleted.set(id, seq);
    this.model.summaries.delete(id);
    return true;
  }

  private fail(error: unknown): void {
    runInAction(() => {
      this.model.status = 'error';
      this.model.error = describeError(error);
    });
    const delay = Math.min(30_000, 1000 * 2 ** Math.min(this.failures++, 5));
    this.retryTimer.value = setDisposableTimeout(() => void this.read(), delay);
  }

  override dispose(): void {
    this.lifetime.abort();
    this.buffer.length = 0;
    super.dispose();
  }
}
