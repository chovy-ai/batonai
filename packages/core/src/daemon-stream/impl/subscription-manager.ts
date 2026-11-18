import { Disposable, makeSafeDisposable } from '@batonai/bedrock/dispose';
import { Emitter } from '@batonai/bedrock/event';
import type { DaemonEvent } from '../daemon-stream.interface';

export class SubscriptionManager extends Disposable {
  static readonly deps = [] as const;
  private readonly topicChanged = this._register(new Emitter<[string, boolean]>());
  readonly onTopicChanged = this.topicChanged.event;
  private readonly subscriptions = new Map<string, Set<(event: DaemonEvent) => void>>();
  private readonly refreshers = new Set<(signal: AbortSignal) => Promise<void>>();

  topics(): string[] {
    return [...this.subscriptions.keys()];
  }

  subscribe(topic: string, receive: (event: DaemonEvent) => void) {
    const listener = (event: DaemonEvent) => receive(event);
    const existing = this.subscriptions.get(topic);
    const listeners = existing ?? new Set();
    listeners.add(listener);
    if (!existing) {
      this.subscriptions.set(topic, listeners);
      this.topicChanged.fire(topic, true);
    }
    return makeSafeDisposable(() => {
      if (!listeners.delete(listener) || listeners.size > 0) {
        return;
      }
      this.subscriptions.delete(topic);
      this.topicChanged.fire(topic, false);
    });
  }

  deliver(event: DaemonEvent): void {
    for (const receive of this.subscriptions.get(event.topic) ?? []) {
      receive(event);
    }
  }

  onResync(refresh: (signal: AbortSignal) => Promise<void>) {
    this.refreshers.add(refresh);
    return makeSafeDisposable(() => this.refreshers.delete(refresh));
  }

  async resync(signal: AbortSignal): Promise<void> {
    await Promise.all([...this.refreshers].map((refresh) => refresh(signal)));
  }

  override dispose(): void {
    this.subscriptions.clear();
    this.refreshers.clear();
    super.dispose();
  }
}
