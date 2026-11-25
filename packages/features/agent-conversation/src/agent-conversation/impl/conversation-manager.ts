import { IInstantiationService } from '@batonai/bedrock/di';
import {
  Disposable,
  type IDisposable,
  MutableDisposable,
  makeSafeDisposable,
} from '@batonai/bedrock/dispose';
import {
  type ConversationEvent,
  type ConversationPush,
  IAgentConversationDataService,
  type Provider,
  type TurnNavigationQuery,
} from '@batonai/data-service';
import { IDaemonStreamService } from '@batonai/infra';
import { runInAction } from 'mobx';
import { describeError } from '../../common/conversation-error';
import { conversationCoreMessages } from '../../common/i18n';
import { defaultSettings } from '../../common/settings';
import { IComposerService } from '../../composer/composer.interface';
import type { NavigationResult } from '../agent-conversation.interface';
import { applyEvent, applyTurnContent, reconcilePending, writeSubmission } from './apply-event';
import { ConversationCommandManager } from './conversation-command-manager';
import { ConversationModel } from './conversation-model';
import { ConversationResourcesManager } from './conversation-resources-manager';
import { ConversationWorkspaceManager } from './conversation-workspace-manager';

export class ConversationManager extends Disposable {
  static readonly deps = [
    IAgentConversationDataService,
    IComposerService,
    IDaemonStreamService,
    IInstantiationService,
  ] as const;
  readonly model = new ConversationModel();
  readonly commands: ConversationCommandManager;
  readonly workspace: ConversationWorkspaceManager;
  readonly resources: ConversationResourcesManager;
  private readonly connection = this._register(new MutableDisposable<IDisposable>());
  private signal?: AbortSignal;
  private buffered: ConversationPush[] = [];
  private reading = false;
  private confirmed = false;
  private refreshPending = false;
  private refreshSnapshot = false;
  private syncing?: Promise<void>;
  private loaded = false;
  private older?: Promise<void>;
  private initialRead?: Promise<void>;

  constructor(
    readonly id: string,
    private readonly onSnapshot: (provider: Provider) => void,
    private readonly data: IAgentConversationDataService,
    private readonly composer: IComposerService,
    stream: IDaemonStreamService,
    instantiation: IInstantiationService,
  ) {
    super();
    this.commands = this._register(
      instantiation.createInstance(ConversationCommandManager, id, this.model),
    );
    this.workspace = this._register(instantiation.createInstance(ConversationWorkspaceManager, id));
    this.resources = this._register(instantiation.createInstance(ConversationResourcesManager, id));
    this._register(
      stream.onDidChangeStatus((status) => {
        if (status !== 'connected') {
          return;
        }
        if (this.loaded && this.confirmed) {
          this.refresh(true);
        } else {
          this.retry();
        }
      }),
    );
  }

  start(): void {
    this.composer.init(this.id, defaultSettings);
    this.commands.restorePending();
    const controller = new AbortController();
    this.signal = controller.signal;
    this.confirmed = false;
    runInAction(() => {
      this.model.sync = { status: this.loaded ? 'catching_up' : 'loading' };
    });
    const sub = this.data.subscribeConversation(this.id, (push) => this.receive(push));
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
        return this.beginSync(controller.signal, true);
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
    try {
      const page = await this.data.listTurns(this.id, before, 10, signal);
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
        });
      }
    } catch (error) {
      if (this.isCurrent(signal)) {
        runInAction(() => {
          this.model.olderError = describeError(error);
        });
      }
    } finally {
      if (this.isCurrent(signal)) {
        this.older = undefined;
      }
    }
  }

  async readTurnNavigation(query: TurnNavigationQuery): Promise<NavigationResult | undefined> {
    const signal = this.signal;
    if (!signal) {
      return undefined;
    }
    try {
      const { turns, ...page } = await this.data.getTurnNavigation(this.id, query, signal);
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
      });
      return { page };
    } catch (error) {
      return this.isCurrent(signal) ? { error: describeError(error) } : undefined;
    }
  }

  private receive(push: ConversationPush): void {
    if (!this.signal || this.model.sync.status === 'error') {
      return;
    }
    if (push.type === 'invalid' || push.conversationId !== this.id) {
      this.fail(
        push.type === 'invalid' ? push.error : new Error('Unexpected conversation topic payload'),
      );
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
      if (this.isCurrent(signal) && this.model.sync.status !== 'error') {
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
        if (this.refreshPending && this.model.sync.status !== 'error') {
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
        if (push.type === 'conversation.events' && push.toSeq > this.model.seq) {
          throw new Error('Conversation replay did not reach the advertised sequence');
        }
      }
    }
  }

  private async snapshot(signal: AbortSignal): Promise<void> {
    const snapshot = await this.data.getConversation(this.id, 10, signal);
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
      [...pending].map((index) => this.data.listTurns(this.id, index + 1, 1, signal)),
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
      this.model.summary = snapshot.conversation;
      this.model.settings = snapshot.settings;
      if (snapshot.queue.revision >= this.model.queue.revision) {
        this.model.queue = snapshot.queue;
        for (const submission of snapshot.submissions) {
          writeSubmission(this.model, submission);
        }
      }
      if (!this.loaded) {
        this.model.hasOlderTurns = snapshot.hasOlderTurns;
        this.model.recentTurnStart = snapshot.turns[0]?.turn.index ?? 0;
      }
      this.model.seq = snapshot.lastSeq;
      this.composer.init(this.id, snapshot.settings);
      this.composer.receiveSettings(this.id, snapshot.settings);
      this.commands.updateInterruptState();
      reconcilePending(this.model);
    });
    this.loaded = true;
    this.onSnapshot(snapshot.conversation.provider);
  }

  private async catchUp(signal: AbortSignal): Promise<void> {
    while (this.canApply(signal)) {
      const page = await this.data.listEvents(this.id, this.model.seq, 500, signal);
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

  private applyPush(push: ConversationPush): boolean {
    if (push.type === 'invalid') {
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
      const settings = this.model.settings;
      for (const event of events) {
        applyEvent(this.model, event);
      }
      this.model.seq = seq;
      if (this.model.settings !== settings) {
        this.composer.receiveSettings(this.id, this.model.settings);
      }
      this.commands.updateInterruptState();
      reconcilePending(this.model);
    });
    if (events.some(changesResources)) {
      this.resources.refreshIfOpened();
    }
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
      this.model.sync = { status: 'error', error: describeError(error) };
    });
  }

  override dispose(): void {
    this.stop();
    this.composer.release(this.id);
    super.dispose();
  }
}

function changesResources(event: ConversationEvent): boolean {
  if (event.type === 'message.created') {
    return event.payload.files.length > 0;
  }
  if (event.type === 'item.completed') {
    return Boolean(event.payload.fileId || event.payload.changes?.length);
  }
  return false;
}

function contiguous(events: readonly ConversationEvent[], from: number, to: number): boolean {
  return (
    events.length === to - from + 1 && events.every((event, index) => event.seq === from + index)
  );
}
