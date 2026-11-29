import {
  Disposable,
  type IDisposable,
  MutableDisposable,
  setDisposableTimeout,
} from '@batonai/bedrock/dispose';
import {
  type CompletionPosition,
  type ConversationListSnapshot,
  type ConversationSummary,
  IAgentConversationDataService,
  IConversationPresentationDataService,
  type ListPush,
} from '@batonai/data-service';
import { IDelegationBaseService } from '@batonai/delegation-base';
import { IDaemonStreamService } from '@batonai/infra';
import { runInAction } from 'mobx';
import { describeError } from '../../common/conversation-error';
import type { ConversationSection } from '../agent-conversation.interface';
import { ConversationListModel, isWorking } from './conversation-list-model';

export class ListManager extends Disposable {
  static readonly deps = [
    IAgentConversationDataService,
    IDaemonStreamService,
    IConversationPresentationDataService,
    IDelegationBaseService,
  ] as const;
  readonly model: ConversationListModel;
  private readonly retryTimer = this._register(new MutableDisposable<IDisposable>());
  private readonly lifetime = new AbortController();
  private readonly buffer: ListPush[] = [];
  private reading = false;
  private started = false;
  private confirmed = false;
  private failures = 0;
  private refreshPending = false;
  private readonly completionReads = new Map<string, number>();

  constructor(
    private readonly onDelete: (id: string) => void,
    private readonly onSnapshot: (snapshot: ConversationListSnapshot) => void,
    private readonly data: IAgentConversationDataService,
    private readonly stream: IDaemonStreamService,
    private readonly presentation: IConversationPresentationDataService,
    readonly delegation: IDelegationBaseService,
  ) {
    super();
    this.model = new ConversationListModel((id) =>
      delegation.summary({ kind: 'agentconversation', id }),
    );
  }

  start(): void {
    if (this.started) {
      return;
    }
    this.started = true;
    this.restoreHiddenProjects();
    this.restorePinnedProjects();
    this.restoreSectionExpansion();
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

  private restoreHiddenProjects(): void {
    try {
      const ids = this.presentation.readHiddenProjects();
      runInAction(() => {
        this.model.hiddenProjectIds = new Set(ids.filter((id) => id !== 'unassigned'));
      });
    } catch (error) {
      runInAction(() => {
        this.model.error = describeError(error);
      });
    }
  }

  private restorePinnedProjects(): void {
    try {
      const ids = this.presentation.readPinnedProjects();
      const deduped = [...new Set(ids.filter((id) => id && id !== 'unassigned'))];
      runInAction(() => {
        this.model.pinnedProjectIds = deduped;
      });
    } catch (error) {
      runInAction(() => {
        this.model.error = describeError(error);
      });
    }
  }

  private restoreSectionExpansion(): void {
    try {
      const expansion = this.presentation.readSidebarSections();
      runInAction(() => {
        this.model.sectionExpansion = expansion;
      });
    } catch (error) {
      runInAction(() => {
        this.model.error = describeError(error);
      });
    }
  }

  setSectionExpanded(kind: ConversationSection['kind'], open: boolean): void {
    const expansion = { ...this.model.sectionExpansion, [kind]: open };
    try {
      this.presentation.saveSidebarSections(expansion);
      runInAction(() => {
        this.model.sectionExpansion = expansion;
        this.model.error = undefined;
      });
    } catch (error) {
      runInAction(() => {
        this.model.error = describeError(error);
      });
    }
  }

  setProjectHidden(id: string, hidden: boolean): boolean {
    if (!this.model.projects.some((project) => project.id === id && !project.isDefault)) {
      return false;
    }
    const next = new Set(this.model.hiddenProjectIds);
    if (hidden) {
      next.add(id);
    } else {
      next.delete(id);
    }
    try {
      this.presentation.saveHiddenProjects([...next]);
      runInAction(() => {
        this.model.hiddenProjectIds = next;
        this.model.error = undefined;
      });
      return true;
    } catch (error) {
      runInAction(() => {
        this.model.error = describeError(error);
      });
      return false;
    }
  }

  setProjectPinned(id: string, pinned: boolean): boolean {
    if (!this.model.projects.some((project) => project.id === id && !project.isDefault)) {
      return false;
    }
    const current = this.model.pinnedProjectIds;
    const exists = current.includes(id);
    const next = pinned
      ? exists
        ? current
        : [...current, id]
      : current.filter((entry) => entry !== id);
    try {
      this.presentation.savePinnedProjects(next);
      runInAction(() => {
        this.model.pinnedProjectIds = next;
        this.model.error = undefined;
      });
      return true;
    } catch (error) {
      runInAction(() => {
        this.model.error = describeError(error);
      });
      return false;
    }
  }

  refresh(): void {
    if (!this.confirmed) {
      return;
    }
    if (this.reading) {
      this.refreshPending = true;
    } else {
      void this.read();
    }
  }

  receiveCreated(row: ConversationSummary): void {
    runInAction(() => {
      this.mergeSummary(row);
      this.model.listSeq = Math.max(this.model.listSeq, row.listSeq);
    });
  }

  async markCompletionRead(id: string, shown: CompletionPosition): Promise<void> {
    const summary = this.model.summaries.get(id);
    if (
      !summary?.completion ||
      shown.seq > summary.completion.seq ||
      shown.seq <= Math.max(summary.readCompletionSeq, this.completionReads.get(id) ?? 0)
    ) {
      return;
    }
    this.completionReads.set(id, shown.seq);
    try {
      await this.data.markCompletionRead(id, shown);
    } catch {
      if (!this.lifetime.signal.aborted && !this.model.deleted.has(id)) {
        this.refresh();
      }
    } finally {
      if (this.completionReads.get(id) === shown.seq) {
        this.completionReads.delete(id);
      }
    }
  }

  async addFolderProject(path: string) {
    const project = await this.data.addFolderProject(path);
    runInAction(() => {
      const projects = this.model.projects;
      if (!projects.some(({ id }) => id === project.id)) {
        this.model.projects = [
          ...projects.filter(({ isDefault }) => !isDefault),
          project,
          ...projects.filter(({ isDefault }) => isDefault),
        ];
      }
      this.model.error = undefined;
    });
    this.refresh();
    return project;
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
        this.model.projects = result.projects;
        this.model.status = 'ready';
        this.model.error = undefined;
      });
      this.onSnapshot(result);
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
    const id = row.conversationId;
    const current = this.model.summaries.get(id);
    const deleted = this.model.deleted.get(id);
    if (row.listSeq <= (current?.listSeq ?? -1) || row.listSeq <= (deleted ?? -1)) {
      return;
    }
    if (
      current &&
      !row.archived &&
      !isWorking(row) &&
      (isWorking(current) || current.archived || row.completion?.seq !== current.completion?.seq)
    ) {
      this.model.returnedAt.set(id, Date.parse(row.updatedAt));
    }
    this.model.summaries.set(id, row);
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
    this.model.returnedAt.delete(id);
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
