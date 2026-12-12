import { Disposable } from '@batonai/bedrock/dispose';
import {
  type ConversationSummary,
  type FolderProject,
  IAgentConversationDataService,
  IConversationPresentationDataService,
  type ListPush,
} from '@batonai/data-service';
import { IDaemonStreamService, IHostFileService } from '@batonai/infra';
import { runInAction } from 'mobx';
import type {
  ConversationDraftItem,
  ConversationItemStatus,
  IConversationListModel,
  IConversationListService,
} from '../conversation-list.interface';
import {
  DEFAULT_PROJECT_VISIBLE_LIMIT,
  deriveConversationStatus,
  normalizeFolderProject,
} from './conversation-list-helpers';
import { ConversationListModel } from './conversation-list-model';

export class ConversationListService extends Disposable implements IConversationListService {
  static readonly deps = [
    IAgentConversationDataService,
    IHostFileService,
    IConversationPresentationDataService,
    IDaemonStreamService,
  ] as const;
  declare readonly _serviceBrand: undefined;
  private readonly state = new ConversationListModel();
  readonly model: IConversationListModel = this.state;
  private lastListSeq = 0;

  constructor(
    private readonly conversationData: IAgentConversationDataService,
    private readonly hostFile: IHostFileService,
    private readonly presentation: IConversationPresentationDataService,
    private readonly daemonStream: IDaemonStreamService,
  ) {
    super();
    this.restoreSectionState();
  }

  start(): void {
    this._register(
      this.conversationData.subscribeConversations((push) => {
        this.handleListPush(push);
      }),
    );

    this._register(
      this.daemonStream.onDidChangeStatus((status) => {
        if (status === 'connected') {
          void this.refresh();
        }
      }),
    );

    void this.refresh();
  }

  async refresh(): Promise<void> {
    runInAction(() => {
      this.state.loading = true;
      this.state.error = undefined;
    });
    try {
      const snapshot = await this.conversationData.listConversations();
      this.lastListSeq = snapshot.listSeq;
      runInAction(() => {
        this.state.projects = snapshot.projects.map(normalizeFolderProject);
        this.state.conversations = [...snapshot.conversations];
        for (const project of snapshot.projects) {
          if (this.state.expandedSections[`project:${project.id}`] === undefined) {
            this.state.expandedSections[`project:${project.id}`] = true;
          }
        }
      });
    } catch (error) {
      runInAction(() => {
        this.state.error = error instanceof Error ? error.message : String(error);
      });
    } finally {
      runInAction(() => {
        this.state.loading = false;
      });
    }
  }

  selectProjectFilter(projectId?: string): void {
    runInAction(() => {
      this.state.selectedProjectId = projectId;
    });
  }

  setSearchQuery(query: string): void {
    runInAction(() => {
      this.state.searchQuery = query;
    });
  }

  setActiveSelection(selection: { conversationId?: string; draftId?: string }): void {
    runInAction(() => {
      this.state.activeConversationId = selection.conversationId;
      this.state.activeDraftId = selection.draftId;
    });
  }

  toggleSection(sectionId: string): void {
    const next = !(this.state.expandedSections[sectionId] ?? true);
    runInAction(() => {
      this.state.expandedSections = { ...this.state.expandedSections, [sectionId]: next };
    });
    if (sectionId === 'working' || sectionId === 'archived') {
      const saved = this.presentation.readSidebarSections();
      this.presentation.saveSidebarSections({ ...saved, [sectionId]: next });
    }
  }

  showMoreInProject(projectId: string): void {
    const current = this.state.projectLimits[projectId] ?? DEFAULT_PROJECT_VISIBLE_LIMIT;
    runInAction(() => {
      this.state.projectLimits = {
        ...this.state.projectLimits,
        [projectId]: current + DEFAULT_PROJECT_VISIBLE_LIMIT,
      };
    });
  }

  async addProject(): Promise<FolderProject | undefined> {
    const picked = await this.hostFile.chooseDirectory();
    if (!picked) {
      return undefined;
    }
    const rawProject = await this.conversationData.addFolderProject(picked);
    const project = normalizeFolderProject(rawProject);
    runInAction(() => {
      if (!this.state.projects.some((existing) => existing.id === project.id)) {
        this.state.projects = [...this.state.projects, project];
      }
      this.state.expandedSections = {
        ...this.state.expandedSections,
        [`project:${project.id}`]: true,
      };
    });
    return project;
  }

  createDraft(projectId?: string): ConversationDraftItem {
    const project = projectId
      ? this.state.projects.find((item) => item.id === projectId)
      : (this.state.projects.find((item) => item.isDefault) ?? this.state.projects[0]);
    const draft: ConversationDraftItem = {
      draftId: crypto.randomUUID(),
      projectId: project?.id,
      title: '',
      cwd: project?.path ?? '',
      createdAt: new Date().toISOString(),
    };
    runInAction(() => {
      this.state.drafts = [draft, ...this.state.drafts];
      this.state.activeConversationId = undefined;
      this.state.activeDraftId = draft.draftId;
    });
    return draft;
  }

  removeDraft(draftId: string): void {
    runInAction(() => {
      this.state.drafts = this.state.drafts.filter((draft) => draft.draftId !== draftId);
      if (this.state.activeDraftId === draftId) {
        this.state.activeDraftId = undefined;
      }
    });
  }

  async rename(conversationId: string, title: string): Promise<void> {
    const trimmed = title.trim();
    if (!trimmed) {
      return;
    }
    this.patchLocal(conversationId, { title: trimmed });
    await this.conversationData.updateConversation(conversationId, { title: trimmed });
  }

  async archive(conversationId: string): Promise<void> {
    this.patchLocal(conversationId, { archived: true });
    await this.conversationData.updateConversation(conversationId, { archived: true });
  }

  async restore(conversationId: string): Promise<void> {
    this.patchLocal(conversationId, { archived: false });
    await this.conversationData.updateConversation(conversationId, { archived: false });
  }

  async pin(conversationId: string, pinned: boolean): Promise<void> {
    this.patchLocal(conversationId, { pinned });
    await this.conversationData.updateConversation(conversationId, { pinned });
  }

  async remove(conversationId: string): Promise<void> {
    runInAction(() => {
      this.state.conversations = this.state.conversations.filter(
        (item) => item.conversationId !== conversationId,
      );
    });
    await this.conversationData.deleteConversation(conversationId);
  }

  async markCompletionRead(conversationId: string): Promise<void> {
    const target = this.state.conversations.find((item) => item.conversationId === conversationId);
    if (!target?.completion || target.completion.seq <= target.readCompletionSeq) {
      return;
    }
    this.patchLocal(conversationId, { readCompletionSeq: target.completion.seq });
    await this.conversationData.markCompletionRead(conversationId, target.completion);
  }

  statusOf(summary: ConversationSummary): ConversationItemStatus {
    return deriveConversationStatus(summary);
  }

  private patchLocal(
    conversationId: string,
    patch: Partial<
      Pick<ConversationSummary, 'title' | 'archived' | 'pinned' | 'readCompletionSeq'>
    >,
  ): void {
    runInAction(() => {
      this.state.conversations = this.state.conversations.map((item) =>
        item.conversationId === conversationId ? { ...item, ...patch } : item,
      );
    });
  }

  private restoreSectionState(): void {
    try {
      const saved = this.presentation.readSidebarSections();
      runInAction(() => {
        if (saved.working !== undefined) {
          this.state.expandedSections.working = saved.working;
        }
        if (saved.archived !== undefined) {
          this.state.expandedSections.archived = saved.archived;
        }
      });
    } catch {
      // Ignore storage read errors and use defaults.
    }
  }

  private handleListPush(push: ListPush): void {
    if (push.type === 'invalid' || push.listSeq <= this.lastListSeq) {
      return;
    }
    this.lastListSeq = push.listSeq;
    runInAction(() => {
      if (push.type === 'conversation.summaries') {
        const map = new Map(this.state.conversations.map((item) => [item.conversationId, item]));
        for (const update of push.conversations) {
          map.set(update.conversationId, update);
        }
        this.state.conversations = [...map.values()];
      } else if (push.type === 'conversation.deleted') {
        this.state.conversations = this.state.conversations.filter(
          (item) => item.conversationId !== push.conversationId,
        );
      }
    });
  }
}
