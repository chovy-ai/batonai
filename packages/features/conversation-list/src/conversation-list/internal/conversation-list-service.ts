import { Disposable } from '@batonai/bedrock/dispose';
import {
  type ConversationSummary,
  type FolderProject,
  IAgentConversationDataService,
  IConversationDraftDataService,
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
  SidebarConversationSortOrder,
  SidebarProjectSortOrder,
} from '../contract/conversation-list.interface';
import {
  ARCHIVED_PAGE_SIZE,
  DEFAULT_PROJECT_VISIBLE_LIMIT,
  deriveConversationStatus,
  normalizeFolderProject,
} from './conversation-list-helpers';
import { ConversationListModel } from './conversation-list-model';

const UNDO_ARCHIVE_TIMEOUT_MS = 5_000;

export class ConversationListService extends Disposable implements IConversationListService {
  static readonly deps = [
    IAgentConversationDataService,
    IHostFileService,
    IConversationPresentationDataService,
    IDaemonStreamService,
    IConversationDraftDataService,
  ] as const;
  declare readonly _serviceBrand: undefined;
  private readonly state = new ConversationListModel();
  readonly model: IConversationListModel = this.state;
  private searchGeneration = 0;
  private undoTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly conversationData: IAgentConversationDataService,
    private readonly hostFile: IHostFileService,
    private readonly presentation: IConversationPresentationDataService,
    private readonly daemonStream: IDaemonStreamService,
    private readonly draftData?: IConversationDraftDataService,
  ) {
    super();
    this.restorePresentationState();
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
      runInAction(() => {
        this.state.projects = snapshot.projects.map(normalizeFolderProject);
        this.state.conversations = [...snapshot.conversations];
        this.state.recentNextCursor = snapshot.nextCursors?.recent;
        this.state.archivedNextCursor = snapshot.nextCursors?.archived;
        for (const project of snapshot.projects) {
          if (this.state.expandedSections[`project:${project.id}`] === undefined) {
            this.state.expandedSections[`project:${project.id}`] = true;
          }
        }
      });
      this.refreshDraftPreviews();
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

  selectProjectFilter(projectId?: string, multi = false): void {
    runInAction(() => {
      if (!projectId) {
        this.state.selectedProjectIds = [];
        return;
      }
      if (!multi) {
        this.state.selectedProjectIds = [projectId];
        return;
      }
      if (this.state.selectedProjectIds.includes(projectId)) {
        this.state.selectedProjectIds = this.state.selectedProjectIds.filter(
          (id) => id !== projectId,
        );
      } else {
        this.state.selectedProjectIds = [...this.state.selectedProjectIds, projectId];
      }
    });
  }

  clearProjectFilter(): void {
    runInAction(() => {
      this.state.selectedProjectIds = [];
    });
  }

  togglePinProject(projectId: string): void {
    const exists = this.state.pinnedProjectIds.includes(projectId);
    const next = exists
      ? this.state.pinnedProjectIds.filter((id) => id !== projectId)
      : [...this.state.pinnedProjectIds, projectId];
    runInAction(() => {
      this.state.pinnedProjectIds = next;
    });
    try {
      this.presentation.savePinnedProjects(next);
    } catch {
      // Ignore storage errors.
    }
  }

  hideProject(projectId: string): void {
    if (this.state.hiddenProjectIds.includes(projectId)) {
      return;
    }
    const next = [...this.state.hiddenProjectIds, projectId];
    runInAction(() => {
      this.state.hiddenProjectIds = next;
      this.state.selectedProjectIds = this.state.selectedProjectIds.filter(
        (id) => id !== projectId,
      );
    });
    try {
      this.presentation.saveHiddenProjects(next);
    } catch {
      // Ignore storage errors.
    }
  }

  setSearchQuery(query: string): void {
    const gen = ++this.searchGeneration;
    runInAction(() => {
      this.state.searchQuery = query;
      if (!query.trim()) {
        this.state.serverSearchResults = [];
      }
    });
    const trimmed = query.trim();
    if (!trimmed || typeof this.conversationData.searchConversations !== 'function') {
      return;
    }
    void this.conversationData
      .searchConversations(trimmed)
      .then((page) => {
        if (gen !== this.searchGeneration) {
          return;
        }
        runInAction(() => {
          this.state.serverSearchResults = [...page.conversations];
        });
      })
      .catch(() => {
        // Local search results remain visible if remote search fails.
      });
  }

  setSortPreferences(sort: {
    projectSortOrder?: SidebarProjectSortOrder;
    conversationSortOrder?: SidebarConversationSortOrder;
  }): void {
    runInAction(() => {
      if (sort.projectSortOrder) {
        this.state.projectSortOrder = sort.projectSortOrder;
      }
      if (sort.conversationSortOrder) {
        this.state.conversationSortOrder = sort.conversationSortOrder;
      }
    });
  }

  setActiveSelection(selection: { conversationId?: string; draftId?: string }): void {
    runInAction(() => {
      this.state.activeConversationId = selection.conversationId;
      this.state.activeDraftId = selection.draftId;
    });
    this.refreshDraftPreviews();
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

  showLessInProject(projectId: string): void {
    runInAction(() => {
      this.state.projectLimits = {
        ...this.state.projectLimits,
        [projectId]: DEFAULT_PROJECT_VISIBLE_LIMIT,
      };
    });
  }

  async showMoreRecent(): Promise<void> {
    const cursor = this.state.recentNextCursor;
    if (!cursor || typeof this.conversationData.listConversationsSegment !== 'function') {
      return;
    }
    const page = await this.conversationData.listConversationsSegment('recent', { cursor });
    runInAction(() => {
      this.mergeSummaries(page.conversations);
      this.state.recentNextCursor = page.nextCursor;
    });
  }

  async showMoreArchived(): Promise<void> {
    runInAction(() => {
      this.state.archivedVisibleLimit += ARCHIVED_PAGE_SIZE;
    });
    const cursor = this.state.archivedNextCursor;
    if (!cursor || typeof this.conversationData.listConversationsSegment !== 'function') {
      return;
    }
    const page = await this.conversationData.listConversationsSegment('archived', { cursor });
    runInAction(() => {
      this.mergeSummaries(page.conversations);
      this.state.archivedNextCursor = page.nextCursor;
    });
  }

  async addProject(): Promise<FolderProject | undefined> {
    const picked = await this.hostFile.chooseDirectory();
    if (!picked) {
      return undefined;
    }
    return this.addProjectByPath(picked);
  }

  async addProjectByPath(path: string): Promise<FolderProject | undefined> {
    const trimmed = path.trim();
    if (!trimmed) {
      return undefined;
    }
    const rawProject = await this.conversationData.addFolderProject(trimmed);
    const project = normalizeFolderProject(rawProject);
    runInAction(() => {
      if (!this.state.projects.some((existing) => existing.id === project.id)) {
        this.state.projects = [...this.state.projects, project];
      }
      if (this.state.hiddenProjectIds.includes(project.id)) {
        this.state.hiddenProjectIds = this.state.hiddenProjectIds.filter((id) => id !== project.id);
        try {
          this.presentation.saveHiddenProjects(this.state.hiddenProjectIds);
        } catch {
          // Ignore storage errors.
        }
      }
      this.state.expandedSections = {
        ...this.state.expandedSections,
        [`project:${project.id}`]: true,
      };
    });
    return project;
  }

  resolveDroppedFilePath(file: File): string | undefined {
    return this.hostFile.getPathForFile(file);
  }

  openProjectInEditor(path: string): Promise<void> {
    return this.hostFile.openDirectoryInEditor(path);
  }

  createDraft(projectId?: string): ConversationDraftItem {
    const targetProjectId = projectId ?? this.state.selectedProjectIds[0];
    const project = targetProjectId
      ? this.state.projects.find((item) => item.id === targetProjectId)
      : (this.state.visibleProjects.find((item) => item.isDefault) ??
        this.state.visibleProjects[0]);
    const draftId = crypto.randomUUID();
    const preview = this.readDraftPreview(draftId);
    const draft: ConversationDraftItem = {
      draftId,
      projectId: project?.id,
      title: '',
      cwd: project?.path ?? '',
      createdAt: new Date().toISOString(),
      previewText: preview.text,
      attachmentCount: preview.fileCount,
    };
    runInAction(() => {
      this.state.drafts = [draft, ...this.state.drafts];
      this.state.activeConversationId = undefined;
      this.state.activeDraftId = draft.draftId;
    });
    return draft;
  }

  refreshDraftPreviews(): void {
    if (!this.draftData || this.state.drafts.length === 0) {
      return;
    }
    runInAction(() => {
      this.state.drafts = this.state.drafts.map((draft) => {
        const preview = this.readDraftPreview(draft.draftId);
        if (preview.text === draft.previewText && preview.fileCount === draft.attachmentCount) {
          return draft;
        }
        return {
          ...draft,
          previewText: preview.text,
          attachmentCount: preview.fileCount,
        };
      });
    });
  }

  removeDraft(draftId: string): void {
    try {
      this.draftData?.remove(`draft:${draftId}`);
    } catch {
      // Ignore draft cleanup errors.
    }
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
    const target = this.state.conversations.find((item) => item.conversationId === conversationId);
    this.patchLocal(conversationId, { archived: true });
    this.showUndoNotice(conversationId, target?.title ?? '');
    await this.conversationData.updateConversation(conversationId, { archived: true });
  }

  async restore(conversationId: string): Promise<void> {
    this.patchLocal(conversationId, { archived: false });
    if (this.state.undoNotice?.conversationId === conversationId) {
      this.dismissUndoNotice();
    }
    await this.conversationData.updateConversation(conversationId, { archived: false });
  }

  async undoLastArchive(): Promise<void> {
    const notice = this.state.undoNotice;
    if (!notice) {
      return;
    }
    this.dismissUndoNotice();
    await this.restore(notice.conversationId);
  }

  dismissUndoNotice(): void {
    if (this.undoTimer !== null) {
      clearTimeout(this.undoTimer);
      this.undoTimer = null;
    }
    runInAction(() => {
      this.state.undoNotice = undefined;
    });
  }

  async pin(conversationId: string, pinned: boolean): Promise<void> {
    this.patchLocal(conversationId, { pinned });
    await this.conversationData.updateConversation(conversationId, { pinned });
  }

  async fork(conversationId: string): Promise<ConversationSummary> {
    const forked = await this.conversationData.forkConversation({
      sourceConversationId: conversationId,
      clientRequestId: crypto.randomUUID(),
    });
    runInAction(() => {
      if (!this.state.conversations.some((item) => item.conversationId === forked.conversationId)) {
        this.state.conversations = [forked, ...this.state.conversations];
      }
    });
    return forked;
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

  override dispose(): void {
    this.dismissUndoNotice();
    super.dispose();
  }

  private showUndoNotice(conversationId: string, title: string): void {
    if (this.undoTimer !== null) {
      clearTimeout(this.undoTimer);
    }
    runInAction(() => {
      this.state.undoNotice = {
        id: crypto.randomUUID(),
        conversationId,
        title,
      };
    });
    this.undoTimer = setTimeout(() => {
      this.undoTimer = null;
      runInAction(() => {
        this.state.undoNotice = undefined;
      });
    }, UNDO_ARCHIVE_TIMEOUT_MS);
  }

  private readDraftPreview(draftId: string): { text?: string; fileCount: number } {
    if (!this.draftData) {
      return { fileCount: 0 };
    }
    try {
      const record = this.draftData.read(`draft:${draftId}`);
      const rawText = record.editor?.text ?? '';
      const firstLine = rawText
        .split('\n')
        .map((line) => line.trim())
        .find((line) => line.length > 0);
      const fileCount = (record.editor?.files.length ?? 0) + (record.editor?.paths.length ?? 0);
      return { text: firstLine, fileCount };
    } catch {
      return { fileCount: 0 };
    }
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

  private restorePresentationState(): void {
    try {
      const saved = this.presentation.readSidebarSections();
      const pinnedProjects = this.presentation.readPinnedProjects?.() ?? [];
      const hiddenProjects = this.presentation.readHiddenProjects?.() ?? [];
      runInAction(() => {
        if (saved.working !== undefined) {
          this.state.expandedSections.working = saved.working;
        }
        if (saved.archived !== undefined) {
          this.state.expandedSections.archived = saved.archived;
        }
        this.state.pinnedProjectIds = [...pinnedProjects];
        this.state.hiddenProjectIds = [...hiddenProjects];
      });
    } catch {
      // Ignore storage read errors and use defaults.
    }
  }

  private mergeSummaries(updates: readonly ConversationSummary[]): void {
    const map = new Map(this.state.conversations.map((item) => [item.conversationId, item]));
    for (const update of updates) {
      const existing = map.get(update.conversationId);
      if (!existing || update.listSeq >= existing.listSeq) {
        map.set(update.conversationId, update);
      }
    }
    this.state.conversations = [...map.values()];
  }

  private handleListPush(push: ListPush): void {
    if (push.type === 'invalid') {
      return;
    }
    runInAction(() => {
      if (push.type === 'conversation.summaries') {
        this.mergeSummaries(push.conversations);
      } else if (push.type === 'conversation.deleted') {
        this.state.conversations = this.state.conversations.filter(
          (item) => item.conversationId !== push.conversationId,
        );
      }
    });
  }
}
