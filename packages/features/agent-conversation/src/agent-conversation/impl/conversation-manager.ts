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
} from '@batonai/data-service';
import { IDaemonStreamService } from '@batonai/infra';
import { runInAction } from 'mobx';
import { describeError } from '../../common/conversation-error';
import { IComposerService } from '../../composer/composer.interface';
import { applyEvent, applyTurnContent, reconcilePending } from './apply-event';
import { ConversationCommandManager } from './conversation-command-manager';
import { ConversationModel } from './conversation-model';

export class ConversationManager extends Disposable {
  static readonly deps = [
    IAgentConversationDataService,
    IComposerService,
    IDaemonStreamService,
    IInstantiationService,
  ] as const;
  readonly model = new ConversationModel();
  readonly commands: ConversationCommandManager;
  private readonly connection = this._register(new MutableDisposable<IDisposable>());
  private signal?: AbortSignal;
  private buffered: ConversationPush[] = [];
  private reading = false;
  private confirmed = false;
  private refreshPending = false;
  private loaded = false;
  private older?: Promise<void>;
  private initialRead?: Promise<void>;

  constructor(
    readonly id: string,
    private readonly data: IAgentConversationDataService,
    private readonly composer: IComposerService,
    stream: IDaemonStreamService,
    instantiation: IInstantiationService,
  ) {
    super();
    this.commands = this._register(
      instantiation.createInstance(ConversationCommandManager, id, this.model),
    );
    this._register(
      stream.onDidChangeStatus((status) => {
        if (status === 'connected' && this.model.sync.status === 'error') {
          this.retry();
        }
      }),
    );
  }

  start(): void {
    const controller = new AbortController();
    this.signal = controller.signal;
    this.confirmed = false;
    const sub = this.data.subscribeConversation(this.id, (push) => this.receive(push));
    this.connection.value = makeSafeDisposable(() => {
      controller.abort();
      sub.dispose();
    });
    this.initialRead = sub.ready.then((ready) => {
      if (ready && this.isCurrent(controller.signal)) {
        this.confirmed = true;
        if (this.model.sync.status !== 'error') {
          return this.sync(controller.signal);
        }
      }
    });
  }

  stop(): void {
    this.connection.clear();
    this.signal = undefined;
    this.confirmed = false;
    this.reading = false;
    this.refreshPending = false;
    this.buffered = [];
    this.older = undefined;
  }

  ready(): Promise<void> {
    return this.initialRead ?? Promise.resolve();
  }

  refresh(): void {
    if (this.signal && this.confirmed) {
      if (this.reading) {
        this.refreshPending = true;
      } else {
        void this.sync(this.signal);
      }
    }
  }

  retry(): void {
    if (this.model.sync.status === 'error') {
      this.refresh();
    }
  }

  loadOlder(): Promise<void> {
    if (!this.signal || !this.model.hasOlderTurns) {
      return Promise.resolve();
    }
    const id = this.model.turnIds[0];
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

  private async sync(signal: AbortSignal): Promise<void> {
    this.reading = true;
    runInAction(() => {
      this.model.sync = { status: this.loaded ? 'catching_up' : 'loading' };
    });
    try {
      if (this.loaded) {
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
          this.refreshPending = false;
          this.refresh();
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
    runInAction(() => {
      for (const turn of snapshot.turns) {
        applyTurnContent(this.model, turn);
      }
      this.model.settings = snapshot.settings;
      if (snapshot.queue.revision >= this.model.queue.revision) {
        this.model.queue = snapshot.queue;
        for (const submission of snapshot.submissions) {
          this.model.submissions.set(submission.submissionId, submission);
        }
      }
      this.model.hasOlderTurns = snapshot.hasOlderTurns;
      this.model.seq = snapshot.lastSeq;
      this.composer.init(this.id, snapshot.settings);
      this.composer.receiveSettings(this.id, snapshot.settings);
      this.commands.updateInterruptState();
      reconcilePending(this.model);
    });
    this.loaded = true;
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

function contiguous(events: readonly ConversationEvent[], from: number, to: number): boolean {
  return (
    events.length === to - from + 1 && events.every((event, index) => event.seq === from + index)
  );
}
