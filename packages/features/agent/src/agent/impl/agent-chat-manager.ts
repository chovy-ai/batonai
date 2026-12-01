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
  type SubmitItem,
} from '@batonai/data-service';
import { IDelegationBaseService } from '@batonai/delegation-base';
import { IDaemonStreamService, IHostFileService } from '@batonai/infra';
import { ISessionBaseService } from '@batonai/session-base';
import { observable, runInAction } from 'mobx';
import { AgentChatListModel, AgentNewChatModel } from './agent-chat-model';
import { agentSessionSource } from './agent-session-source';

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
  private readonly deleted = new Map<string, number>();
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
          this.deleted.set(push.agentSessionId, push.listSeq);
          runInAction(() => this.lists.get(push.agentId)?.sessions.delete(push.agentSessionId));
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
    holds.add(this.sessions.open(key, { source: agentSessionSource(agentId, id, this.data) }));
    holds.add(this.openComposer(key));
    return holds;
  }
  openNew(agentId: string): IDisposable {
    this.draft(agentId);
    return this.openComposer(`agent-chat-new:${agentId}`);
  }
  private openComposer(key: string): IDisposable {
    const hold = this.sessions.initComposer(key, { store: this.storage });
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
  draftPreview(agentId: string, sessionId?: string): string | undefined {
    const key = sessionId ? `agent-session:${sessionId}` : `agent-chat-new:${agentId}`;
    const composer = this.composerHolds.has(key) ? this.sessions.composer(key) : undefined;
    if (composer && !composer.queueEdit) {
      return (
        composer.text.trim() ||
        (composer.quote || composer.attachments.size || composer.paths.size ? '' : undefined)
      );
    }
    try {
      const saved = this.storage.read(key);
      const draft = saved?.queueEdit?.original ?? saved;
      return (
        draft?.text.trim() ||
        (draft && (draft.quote || draft.files.length || draft.paths.length) ? '' : undefined)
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
    try {
      const cwd = await this.host.chooseDirectory();
      if (cwd) {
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
  async startChat(agentId: string, cwd: string, item?: SubmitItem): Promise<string | undefined> {
    const draft = this.draft(agentId),
      key = `agent-chat-new:${agentId}`;
    if (draft.creating || !cwd.trim() || (!item && !this.sessions.canSendComposer(key))) {
      return undefined;
    }
    runInAction(() => {
      draft.creating = true;
      draft.error = undefined;
    });
    try {
      const session = await this.data.createSession(agentId, cwd);
      this.receive(session);
      const hold = this.open(agentId, session.agentSessionId);
      try {
        const accept = (content: SubmitItem) => {
          if (!this.sessions.send(`agent-session:${session.agentSessionId}`, content)) {
            throw new Error('Message could not be sent');
          }
        };
        if (item) {
          accept(item);
        } else if (!this.sessions.stageComposer(key, accept)) {
          throw new Error('Message could not be staged');
        }
      } finally {
        hold.dispose();
      }
      return session.agentSessionId;
    } catch (error) {
      runInAction(() => {
        draft.error = message(error);
      });
      return undefined;
    } finally {
      runInAction(() => {
        draft.creating = false;
      });
    }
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
  ): Promise<void> {
    try {
      this.receive(await this.data.updateSession(agentId, id, patch));
    } catch (error) {
      runInAction(() => {
        this.list(agentId).error = message(error);
      });
    }
  }
  async remove(agentId: string, id: string): Promise<void> {
    try {
      await this.data.deleteSession(agentId, id);
      this.deleted.set(id, Number.POSITIVE_INFINITY);
      runInAction(() => this.list(agentId).sessions.delete(id));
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
