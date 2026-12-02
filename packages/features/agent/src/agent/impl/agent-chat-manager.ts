import {
  Disposable,
  DisposableStore,
  type IDisposable,
  makeSafeDisposable,
} from '@batonai/bedrock/dispose';
import {
  type AgentSession,
  IAgentSessionDataService,
  ISessionDraftDataService,
  type SessionComposerDraft,
  type SubmitItem,
} from '@batonai/data-service';
import { IDelegationBaseService } from '@batonai/delegation-base';
import { IDaemonStreamService, IHostFileService, StatusCode } from '@batonai/infra';
import {
  ISessionBaseService,
  type SessionDraftPreview,
  sessionDraftPreview,
} from '@batonai/session-base';
import { observable, runInAction } from 'mobx';
import { type AgentChatCreation, AgentChatListModel, AgentNewChatModel } from './agent-chat-model';
import { agentSessionSource, isDefinitiveSessionRejection } from './agent-session-source';
import { agentCoreMessages } from './i18n';

function message(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}
export class AgentChatManager extends Disposable {
  static readonly deps = [
    IAgentSessionDataService,
    ISessionDraftDataService,
    ISessionBaseService,
    IDelegationBaseService,
    IDaemonStreamService,
    IHostFileService,
  ] as const;
  private readonly lists = new Map<string, AgentChatListModel>();
  private readonly drafts = new Map<string, AgentNewChatModel>();
  private readonly composerHolds = observable.map<string, number>();
  private readonly holds = new Map<string, number>();
  private readonly versions = new Map<string, number>();
  private readonly controller = new AbortController();
  private started = false;
  private ready: Promise<boolean> = Promise.resolve(false);
  private readonly deleted = observable.map<string, number>();
  constructor(
    private readonly data: IAgentSessionDataService,
    private readonly storage: ISessionDraftDataService,
    private readonly sessions: ISessionBaseService,
    readonly delegations: IDelegationBaseService,
    private readonly stream: IDaemonStreamService,
    private readonly host: IHostFileService,
  ) {
    super();
    this._register(
      delegations.registerOwner('agent', {
        source: (owner) => {
          if (!owner.agentId) {
            throw new Error('Agent ID is required');
          }
          return agentSessionSource(owner.agentId, owner.id, data);
        },
        drafts: storage,
      }),
    );
  }
  list(agentId: string) {
    let model = this.lists.get(agentId);
    if (!model) {
      model = new AgentChatListModel();
      this.lists.set(agentId, model);
    }
    return model;
  }
  draft(agentId: string) {
    let model = this.drafts.get(agentId);
    if (!model) {
      model = new AgentNewChatModel();
      this.drafts.set(agentId, model);
    }
    return model;
  }
  session(id: string) {
    return this.sessions.session(`agent-session:${id}`);
  }
  isMissing(id: string): boolean {
    const sync = this.session(id)?.sync;
    return (
      this.deleted.has(id) ||
      (sync?.status === 'error' && sync.error.code === StatusCode.agentSessionNotFound)
    );
  }
  retry(id: string): void {
    this.sessions.retry(`agent-session:${id}`);
  }
  openList(agentId: string): IDisposable {
    this.start();
    this.holds.set(agentId, (this.holds.get(agentId) ?? 0) + 1);
    void this.ready.then((ready) => {
      if (ready && this.holds.has(agentId)) {
        void this.load(agentId);
      }
    });
    return makeSafeDisposable(() => {
      const n = (this.holds.get(agentId) ?? 1) - 1;
      if (n) {
        this.holds.set(agentId, n);
      } else {
        this.holds.delete(agentId);
      }
    });
  }
  private start(): void {
    if (this.started) {
      return;
    }
    this.started = true;
    const subscription = this._register(
      this.data.subscribeSessions((push) => {
        if (push.type === 'invalid') {
          for (const id of this.holds.keys()) {
            void this.load(id);
          }
          return;
        }
        if (push.type === 'agent_session.deleted') {
          runInAction(() => {
            this.deleted.set(push.agentSessionId, push.listSeq);
            this.lists.get(push.agentId)?.sessions.delete(push.agentSessionId);
          });
          this.sessions.destroy(`agent-session:${push.agentSessionId}`);
          return;
        }
        for (const row of push.sessions) {
          this.receive(row);
        }
      }),
    );
    this.ready = subscription.ready;
    this._register(
      this.stream.onResync(async () => {
        await Promise.all([...this.holds.keys()].map((id) => this.load(id)));
      }),
    );
  }
  private receive(row: AgentSession): void {
    const model = this.lists.get(row.agentId);
    if (!model) {
      return;
    }
    if ((this.deleted.get(row.agentSessionId) ?? -1) >= row.listSeq) {
      return;
    }
    const existing = model.sessions.get(row.agentSessionId);
    if (existing && existing.listSeq > row.listSeq) {
      return;
    }
    runInAction(() => {
      if (row.source === 'chat') {
        model.sessions.set(row.agentSessionId, row);
      } else {
        model.sessions.delete(row.agentSessionId);
      }
    });
  }
  async load(agentId: string): Promise<void> {
    const model = this.list(agentId),
      version = (this.versions.get(agentId) ?? 0) + 1;
    this.versions.set(agentId, version);
    runInAction(() => {
      model.status = 'loading';
      model.error = undefined;
    });
    try {
      const [active, archived] = await Promise.all([
        this.data.listSessions(agentId, false, undefined, this.controller.signal),
        this.data.listSessions(agentId, true, undefined, this.controller.signal),
      ]);
      if (this.versions.get(agentId) !== version || this.controller.signal.aborted) {
        return;
      }
      runInAction(() => {
        for (const snapshot of [active, archived]) {
          for (const row of snapshot.sessions) {
            this.receive(row);
          }
        }
        const present = new Set(
          [...active.sessions, ...archived.sessions].map((row) => row.agentSessionId),
        );
        const watermark = Math.min(active.listSeq, archived.listSeq);
        for (const row of model.sessions.values()) {
          if (!present.has(row.agentSessionId) && row.listSeq <= watermark) {
            model.sessions.delete(row.agentSessionId);
          }
        }
        model.status = 'ready';
      });
    } catch (error) {
      if (!this.controller.signal.aborted && this.versions.get(agentId) === version) {
        runInAction(() => {
          model.status = 'error';
          model.error = message(error);
        });
      }
    }
  }
  open(agentId: string, id: string): IDisposable {
    this.start();
    const holds = new DisposableStore();
    holds.add(this.openList(agentId));
    const key = `agent-session:${id}`;
    holds.add(
      this.sessions.open(key, {
        source: agentSessionSource(agentId, id, this.data, this.storage),
        handlers: { snapshotApplied: ({ session }) => this.receive(session) },
      }),
    );
    holds.add(this.openComposer(key));
    return holds;
  }
  openNew(agentId: string): IDisposable {
    const draft = this.draft(agentId);
    return this.openComposer(`agent-chat-new:${agentId}`, draft);
  }
  private openComposer(key: string, draft?: AgentNewChatModel): IDisposable {
    const hold = this.sessions.initComposer(key, {
      store: this.storage,
      captureExtra: draft && (() => draft.creation),
      restoreExtra:
        draft &&
        ((extra) => {
          if (
            extra &&
            typeof extra === 'object' &&
            'cwd' in extra &&
            typeof extra.cwd === 'string' &&
            'requestId' in extra &&
            typeof extra.requestId === 'string'
          ) {
            draft.creation = {
              cwd: extra.cwd,
              requestId: extra.requestId,
              sessionId:
                'sessionId' in extra && typeof extra.sessionId === 'string'
                  ? extra.sessionId
                  : undefined,
            };
            draft.cwd = extra.cwd;
          }
        }),
    });
    runInAction(() => this.composerHolds.set(key, (this.composerHolds.get(key) ?? 0) + 1));
    return makeSafeDisposable(() => {
      runInAction(() => {
        const count = this.composerHolds.get(key) ?? 1;
        if (count === 1) {
          this.composerHolds.delete(key);
        } else {
          this.composerHolds.set(key, count - 1);
        }
      });
      hold.dispose();
    });
  }
  draftPreview(agentId: string, sessionId?: string): SessionDraftPreview | undefined {
    const key = sessionId ? `agent-session:${sessionId}` : `agent-chat-new:${agentId}`;
    const composer = this.composerHolds.has(key) ? this.sessions.composer(key) : undefined;
    if (composer && !composer.queueEdit) {
      return sessionDraftPreview(
        composer.text,
        composer.quote,
        composer.attachments.size + composer.paths.size,
      );
    }
    try {
      const saved = this.storage.read(key);
      const draft = saved?.queueEdit?.original ?? saved;
      return (
        draft &&
        sessionDraftPreview(draft.text, draft.quote, draft.files.length + draft.paths.length)
      );
    } catch (cause) {
      globalThis.reportError(new Error('Unable to read agent chat draft preview', { cause }));
      return undefined;
    }
  }
  setQuote(sessionId: string, text: string): void {
    this.sessions.setComposerQuote(`agent-session:${sessionId}`, text);
  }
  async chooseDirectory(agentId: string): Promise<void> {
    const model = this.draft(agentId);
    if (model.creating || model.creation) {
      return;
    }
    try {
      const cwd = await this.host.chooseDirectory();
      if (cwd && !model.creating && !model.creation) {
        runInAction(() => {
          model.cwd = cwd;
        });
      }
    } catch (error) {
      runInAction(() => {
        model.error = message(error);
      });
    }
  }
  async startChat(
    agentId: string,
    cwd: string,
    item?: SubmitItem,
    createAgain = false,
  ): Promise<string | undefined> {
    const draft = this.draft(agentId),
      key = `agent-chat-new:${agentId}`;
    const inputHold = this.openNew(agentId);
    const directory = draft.creation?.cwd ?? cwd;
    if (
      draft.creating ||
      draft.creationUncertain !== createAgain ||
      !directory.trim() ||
      (!item && !this.sessions.canSendComposer(key))
    ) {
      inputHold.dispose();
      return undefined;
    }
    runInAction(() => {
      draft.creating = true;
      draft.error = undefined;
    });
    try {
      const creation = draft.creation?.sessionId
        ? { ...draft.creation, sessionId: draft.creation.sessionId }
        : await this.createChatSession(agentId, key, draft, directory);
      const { sessionId } = creation;
      const sessionKey = `agent-session:${sessionId}`;
      const hold = this.open(agentId, sessionId);
      try {
        if (!(await this.sessions.ready(sessionKey, true))) {
          throw new Error(agentCoreMessages.t('chatCreatedSyncFailed'));
        }
        const accept = (content: SubmitItem) => {
          if (!this.sessions.send(sessionKey, content, 'send', creation.requestId)) {
            throw new Error(agentCoreMessages.t('chatStageFailed'));
          }
        };
        if (item) {
          accept(item);
        } else if (!this.sessions.stageComposer(key, accept)) {
          throw new Error(agentCoreMessages.t('chatStageFailed'));
        }
      } finally {
        hold.dispose();
      }
      runInAction(() => {
        draft.creation = undefined;
      });
      return sessionId;
    } catch (error) {
      runInAction(() => {
        draft.error = message(error);
      });
      return undefined;
    } finally {
      runInAction(() => {
        draft.creating = false;
      });
      inputHold.dispose();
    }
  }
  private async createChatSession(
    agentId: string,
    key: string,
    draft: AgentNewChatModel,
    cwd: string,
  ): Promise<AgentChatCreation & { sessionId: string }> {
    const creation = { cwd, requestId: crypto.randomUUID() };
    const input: SessionComposerDraft = this.sessions.captureComposer(key);
    this.storage.save(key, { ...input, extra: creation });
    runInAction(() => {
      draft.creation = creation;
    });
    let session: AgentSession;
    try {
      session = await this.data.createSession(agentId, cwd);
    } catch (error) {
      if (isDefinitiveSessionRejection(error)) {
        runInAction(() => {
          draft.creation = undefined;
        });
      } else {
        void this.load(agentId);
      }
      throw error;
    }
    this.receive(session);
    const confirmed = { ...creation, sessionId: session.agentSessionId };
    runInAction(() => {
      draft.creation = confirmed;
    });
    return confirmed;
  }
  setArchived(agentId: string, archived: boolean): void {
    runInAction(() => {
      this.list(agentId).archived = archived;
    });
  }
  async change(
    agentId: string,
    id: string,
    patch: { title?: string; archived?: boolean },
  ): Promise<string | undefined> {
    try {
      this.receive(await this.data.updateSession(agentId, id, patch));
      return undefined;
    } catch (error) {
      const reason = message(error);
      runInAction(() => {
        this.list(agentId).error = reason;
      });
      return reason;
    }
  }
  async remove(agentId: string, id: string): Promise<void> {
    try {
      await this.data.deleteSession(agentId, id);
      runInAction(() => {
        this.deleted.set(id, Number.POSITIVE_INFINITY);
        this.list(agentId).sessions.delete(id);
      });
      this.sessions.destroy(`agent-session:${id}`);
      this.storage.remove(`agent-session:${id}`);
    } catch (error) {
      runInAction(() => {
        this.list(agentId).error = message(error);
      });
    }
  }
  override dispose(): void {
    this.controller.abort();
    super.dispose();
  }
}
