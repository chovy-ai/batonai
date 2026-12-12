import { IInstantiationService } from '@batonai/bedrock/di';
import {
  Disposable,
  type IDisposable,
  MutableDisposable,
  makeSafeDisposable,
} from '@batonai/bedrock/dispose';
import type { ConversationEvent, TurnNavigationQuery } from '@batonai/data-service';
import { type DaemonStreamStatus, IDaemonStreamService } from '@batonai/infra';
import { runInAction } from 'mobx';
import { conversationCoreMessages } from '../../common/i18n';
import type {
  ISessionSource,
  NavigationResult,
  SessionHandlers,
  SessionPush,
} from '../session-base.interface';
import { applyEvent, applyTurnContent, reconcilePending, writeSubmission } from './apply-event';
import { SessionCommandManager } from './session-command-manager';
import { SessionModel } from './session-model';

export class SessionManager extends Disposable {
  static readonly deps = [IDaemonStreamService, IInstantiationService] as const;
  readonly model: SessionModel;
  readonly commands: SessionCommandManager;
  private readonly connection = this._register(new MutableDisposable<IDisposable>());
  private signal?: AbortSignal;
  private buffered: SessionPush[] = [];
  private reading = false;
  private confirmed = false;
  private refreshPending = false;
  private refreshSnapshot = false;
  private syncing?: Promise<void>;
  private loaded = false;
  private older?: Promise<void>;
  private initialRead?: Promise<void>;
  private streamStatus: DaemonStreamStatus;

  constructor(
    readonly id: string,
    private readonly data: ISessionSource,
    private readonly handlers: SessionHandlers,
    stream: IDaemonStreamService,
    instantiation: IInstantiationService,
  ) {
    super();
    this.streamStatus = stream.status;
    this.model = new SessionModel(
      {
        send: !!data.sending,
        steer: !!data.sending?.steer,
        interrupt: !!data.interrupting,
        queue: !!data.queue,
        navigation: !!data.navigation,
      },
      data.feedback,
    );
    runInAction(() => {
      this.model.steerSupported = this.model.capabilities.steer && !data.supportsSteer;
    });
    this.commands = this._register(
      instantiation.createInstance(SessionCommandManager, this.model, data),
    );
    this._register(
      stream.onDidChangeStatus((status) => {
        this.streamStatus = status;
        if (!this.signal) {
          return;
        }
        if (status !== 'connected') {
          if (this.model.sync.status === 'live') {
            runInAction(() => {
              this.model.sync = { status: 'catching_up' };
            });
          }
          return;
        }
        if (this.model.sync.status === 'error') {
          this.retry();
        } else if (this.loaded && this.confirmed) {
          this.refresh(this.model.hasPendingInteractions);
        }
      }),
    );
  }

  start(): void {
    this.commands.restorePending();
    const controller = new AbortController();
    this.signal = controller.signal;
    this.confirmed = false;
    runInAction(() => {
      this.model.sync = { status: this.loaded ? 'catching_up' : 'loading' };
    });
    const sub = this.data.subscribe((push) => this.receive(push));
    this.connection.value = makeSafeDisposable(() => {
      controller.abort();
      sub.dispose();
    });
    this.initialRead = sub.ready.then((ready) => {
      if (!this.isCurrent(controller.signal)) {
        return;
      }
      if (!ready) {
        this.fail(new Error(conversationCoreMessages.t('subscribeConversationFailed')));
        return;
      }
      this.confirmed = true;
      if (this.canApply(controller.signal)) {
        // A restart can detach pending requests without advancing their event sequence.
        return this.beginSync(controller.signal, !this.loaded || this.model.hasPendingInteractions);
      }
    });
  }

  stop(): void {
    this.connection.clear();
    this.signal = undefined;
    this.confirmed = false;
    this.reading = false;
    this.refreshPending = false;
    this.refreshSnapshot = false;
    this.syncing = undefined;
    this.initialRead = undefined;
    this.buffered = [];
    this.older = undefined;
    runInAction(() => {
      this.model.loadingOlder = false;
    });
  }

  async ready(retry = false): Promise<boolean> {
    await this.initialRead;
    if (retry && this.model.sync.status === 'error') {
      this.retry();
      await this.initialRead;
    }
    await this.syncing;
    return this.model.sync.status === 'live';
  }

  refresh(authoritative = false): void {
    if (!this.signal || !this.confirmed) {
      return;
    }
    if (this.reading) {
      this.refreshPending = true;
      this.refreshSnapshot ||= authoritative;
    } else {
      void this.beginSync(this.signal, authoritative);
    }
  }

  retry(): void {
    if (this.model.sync.status !== 'error' || !this.signal) {
      return;
    }
    if (this.confirmed) {
      this.refresh(true);
    } else {
      this.stop();
      this.start();
    }
  }

  private beginSync(signal: AbortSignal, authoritative: boolean): Promise<void> {
    this.syncing = this.sync(signal, authoritative);
    return this.syncing;
  }

  loadOlder(): Promise<void> {
    if (!this.signal || !this.model.hasOlderTurns) {
      return Promise.resolve();
    }
    const id = this.model.recentTurnIds[0];
    const index = id ? this.model.turns.get(id)?.turn.index : undefined;
    if (index === undefined) {
      return Promise.resolve();
    }
    this.older ??= this.readOlder(index, this.signal);
    return this.older;
  }

  private async readOlder(before: number, signal: AbortSignal): Promise<void> {
    runInAction(() => {
      this.model.loadingOlder = true;
    });
    try {
      const page = await this.data.listTurns(before, 10, signal);
      if (this.isCurrent(signal)) {
        runInAction(() => {
          for (const turn of page.turns) {
            applyTurnContent(this.model, turn);
          }
          this.model.hasOlderTurns = page.hasOlderTurns;
          this.model.recentTurnStart = page.turns[0]?.turn.index ?? this.model.recentTurnStart;
          this.model.olderError = undefined;
          this.commands.updateInterruptState();
          reconcilePending(this.model);
          this.commands.reconcileOutbox();
        });
      }
    } catch (error) {
      if (this.isCurrent(signal)) {
        runInAction(() => {
          this.model.olderError = this.data.describeError(error);
        });
      }
    } finally {
      if (this.isCurrent(signal)) {
        this.older = undefined;
        runInAction(() => {
          this.model.loadingOlder = false;
        });
      }
    }
  }

  async readTurnNavigation(query: TurnNavigationQuery): Promise<NavigationResult | undefined> {
    const signal = this.signal;
    if (!signal || !this.data.navigation) {
      return undefined;
    }
    try {
      const { turns, ...page } = await this.data.navigation.getTurnNavigation(query, signal);
      if (!this.isCurrent(signal)) {
        return undefined;
      }
      runInAction(() => {
        for (const entry of page.entries) {
          this.model.navigationEntries.set(entry.index, entry);
        }
        for (const turn of turns) {
          applyTurnContent(this.model, turn);
        }
        this.commands.updateInterruptState();
        reconcilePending(this.model);
        this.commands.reconcileOutbox();
      });
      return { page };
    } catch (error) {
      return this.isCurrent(signal) ? { error: this.data.describeError(error) } : undefined;
    }
  }

  private receive(push: SessionPush): void {
    if (!this.signal || this.model.sync.status === 'error') {
      return;
    }
    if ('error' in push) {
      this.fail(push.error);
      return;
    }
    if (!this.confirmed || this.reading) {
      this.buffered.push(push);
    } else if (!this.applyPush(push)) {
      this.buffered.push(push);
      this.refresh();
    }
  }

  private async sync(signal: AbortSignal, authoritative: boolean): Promise<void> {
    this.reading = true;
    runInAction(() => {
      this.model.sync = { status: this.loaded ? 'catching_up' : 'loading' };
    });
    try {
      if (this.loaded && !authoritative) {
        await this.catchUp(signal);
      } else {
        await this.snapshot(signal);
      }
      await this.drain(signal);
      if (this.canApply(signal) && this.streamStatus === 'connected') {
        runInAction(() => {
          this.model.sync = { status: 'live' };
        });
      }
    } catch (error) {
      if (this.isCurrent(signal)) {
        this.fail(error);
      }
    } finally {
      if (this.isCurrent(signal)) {
        this.reading = false;
        if (this.refreshPending && (this.refreshSnapshot || this.model.sync.status !== 'error')) {
          const snapshot = this.refreshSnapshot;
          this.refreshPending = false;
          this.refreshSnapshot = false;
          this.refresh(snapshot);
        }
      }
    }
  }

  private async drain(signal: AbortSignal): Promise<void> {
    while (this.isCurrent(signal) && this.buffered.length > 0) {
      const push = this.buffered.shift();
      if (push && !this.applyPush(push)) {
        await this.catchUp(signal);
        if (!('error' in push) && push.toSeq > this.model.seq) {
          throw new Error('Conversation replay did not reach the advertised sequence');
        }
      }
    }
  }

  private async snapshot(signal: AbortSignal): Promise<void> {
    const snapshot = await this.data.load(10, signal);
    if (!this.canApply(signal)) {
      return;
    }
    if (snapshot.lastSeq < this.model.seq) {
      throw new Error(conversationCoreMessages.t('snapshotOlderThanEvents'));
    }
    const refreshed = new Set(snapshot.turns.map(({ turn }) => turn.turnId));
    const pending = new Set<number>();
    if (this.loaded) {
      for (const { interaction } of this.model.interactions.values()) {
        if (interaction.status !== 'pending' || refreshed.has(interaction.turnId)) {
          continue;
        }
        const index = this.model.turns.get(interaction.turnId)?.turn.index;
        if (index !== undefined) {
          pending.add(index);
        }
      }
    }
    const older = await Promise.all(
      [...pending].map((index) => this.data.listTurns(index + 1, 1, signal)),
    );
    if (!this.canApply(signal)) {
      return;
    }
    runInAction(() => {
      for (const page of older) {
        for (const turn of page.turns) {
          applyTurnContent(this.model, turn);
        }
      }
      for (const turn of snapshot.turns) {
        applyTurnContent(this.model, turn);
      }
      if (snapshot.queue && snapshot.queue.revision >= this.model.queue.revision) {
        this.model.queue = snapshot.queue;
        for (const submission of snapshot.submissions ?? []) {
          writeSubmission(this.model, submission);
        }
      }
      if (!this.loaded) {
        this.model.hasOlderTurns = snapshot.hasOlderTurns;
        this.model.recentTurnStart = snapshot.turns[0]?.turn.index ?? 0;
      }
      this.model.steerSupported =
        this.model.capabilities.steer && (this.data.supportsSteer?.(snapshot) ?? true);
      this.model.seq = snapshot.lastSeq;
      this.commands.updateInterruptState();
      reconcilePending(this.model);
      this.commands.reconcileOutbox();
      this.handlers.snapshotApplied?.(snapshot);
    });
    this.loaded = true;
  }

  private async catchUp(signal: AbortSignal): Promise<void> {
    while (this.canApply(signal)) {
      const page = await this.data.listEvents(this.model.seq, 500, signal);
      if (!this.canApply(signal) || page.lastSeq <= this.model.seq) {
        return;
      }
      const last = page.events.at(-1)?.seq;
      if (
        last === undefined ||
        !contiguous(page.events, this.model.seq + 1, last) ||
        last > page.lastSeq
      ) {
        throw new Error('Conversation event page has a sequence gap');
      }
      this.apply(page.events, last);
      if (last === page.lastSeq) {
        return;
      }
    }
  }

  private applyPush(push: SessionPush): boolean {
    if ('error' in push) {
      this.fail(push.error);
      return true;
    }
    if (push.toSeq <= this.model.seq) {
      return true;
    }
    const from = this.model.seq + 1;
    if (!push.events || push.fromSeq !== from || !contiguous(push.events, from, push.toSeq)) {
      return false;
    }
    this.apply(push.events, push.toSeq);
    return true;
  }

  private apply(events: readonly ConversationEvent[], seq: number): void {
    runInAction(() => {
      for (const event of events) {
        applyEvent(this.model, event);
      }
      this.model.seq = seq;
      this.commands.updateInterruptState();
      reconcilePending(this.model);
      this.commands.reconcileOutbox();
      this.handlers.eventsApplied?.(events);
    });
  }

  private isCurrent(signal: AbortSignal): boolean {
    return !signal.aborted && this.signal === signal;
  }

  private canApply(signal: AbortSignal): boolean {
    return this.isCurrent(signal) && this.model.sync.status !== 'error';
  }

  private fail(error: unknown): void {
    this.buffered = [];
    runInAction(() => {
      this.model.sync = { status: 'error', error: this.data.describeError(error) };
    });
  }

  override dispose(): void {
    this.stop();
    super.dispose();
  }
}

function contiguous(events: readonly ConversationEvent[], from: number, to: number): boolean {
  return (
    events.length === to - from + 1 && events.every((event, index) => event.seq === from + index)
  );
}
