import { Disposable, makeSafeDisposable } from '@batonai/bedrock/dispose';
import { Emitter } from '@batonai/bedrock/event';
import type { DaemonEvent, IDaemonSubscription } from '../contract/daemon-stream.interface';

interface Listener {
  receive(event: DaemonEvent): void;
  settle(ready: boolean): void;
}

interface Topic {
  confirmed: boolean;
  listeners: Set<Listener>;
}

export class SubscriptionManager extends Disposable {
  static readonly deps = [] as const;
  private readonly topicChanged = this._register(new Emitter<[string, boolean]>());
  readonly onTopicChanged = this.topicChanged.event;
  private readonly subscriptions = new Map<string, Topic>();
  private readonly awaiting = new Map<string, Topic[]>();
  private readonly refreshers = new Set<(signal: AbortSignal) => Promise<void>>();

  topics(): string[] {
    return [...this.subscriptions.keys()];
  }

  subscribe(topic: string, receive: (event: DaemonEvent) => void): IDaemonSubscription {
    const existing = this.subscriptions.get(topic);
    const state = existing ?? { confirmed: false, listeners: new Set<Listener>() };
    let settle!: Listener['settle'];
    const ready = new Promise<boolean>((resolve) => {
      settle = resolve;
    });
    const listener = { receive, settle };
    state.listeners.add(listener);
    if (!existing) {
      this.subscriptions.set(topic, state);
      this.topicChanged.fire(topic, true);
    }
    if (state.confirmed) {
      settle(true);
    }
    const release = makeSafeDisposable(() => {
      settle(false);
      if (state.listeners.delete(listener) && state.listeners.size === 0) {
        this.subscriptions.delete(topic);
        this.topicChanged.fire(topic, false);
      }
    });
    return { ready, dispose: () => release.dispose() };
  }

  sent(topics: string[]): void {
    for (const topic of topics) {
      const state = this.subscriptions.get(topic);
      if (!state) {
        continue;
      }
      const pending = this.awaiting.get(topic) ?? [];
      pending.push(state);
      this.awaiting.set(topic, pending);
    }
  }

  confirm(topics: string[]): void {
    for (const topic of topics) {
      const pending = this.awaiting.get(topic);
      const state = pending?.shift();
      if (!pending?.length) {
        this.awaiting.delete(topic);
      }
      if (state && state === this.subscriptions.get(topic)) {
        state.confirmed = true;
        for (const listener of state.listeners) {
          listener.settle(true);
        }
      }
    }
  }

  disconnected(): void {
    this.awaiting.clear();
    for (const state of this.subscriptions.values()) {
      state.confirmed = false;
    }
  }

  deliver(event: DaemonEvent): void {
    for (const listener of this.subscriptions.get(event.topic)?.listeners ?? []) {
      listener.receive(event);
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
    for (const state of this.subscriptions.values()) {
      for (const listener of state.listeners) {
        listener.settle(false);
      }
      state.listeners.clear();
    }
    this.subscriptions.clear();
    this.awaiting.clear();
    this.refreshers.clear();
    super.dispose();
  }
}
