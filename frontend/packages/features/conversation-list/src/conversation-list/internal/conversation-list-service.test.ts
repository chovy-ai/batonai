import type {
  ConversationSummary,
  FolderProject,
  IAgentConversationDataService,
  IConversationDraftDataService,
  IConversationPresentationDataService,
} from '@batonai/data-service';
import type { IDaemonStreamService, IHostFileService } from '@batonai/infra';
import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_PROJECT_VISIBLE_LIMIT,
  deriveConversationStatus,
  deriveFolderStatusDot,
} from './conversation-list-helpers';
import { ConversationListService } from './conversation-list-service';

function makeSummary(overrides: Partial<ConversationSummary> = {}): ConversationSummary {
  return {
    conversationId: 'c1',
    listSeq: 1,
    provider: 'claude',
    title: 'Initial title',
    cwd: '/repo',
    status: 'idle',
    archived: false,
    pinned: false,
    queueCount: 0,
    pendingInteractionCount: 0,
    lastMessagePreview: 'Last reply',
    createdAt: '2026-12-12T00:00:00Z',
    updatedAt: '2026-12-12T01:00:00Z',
    readCompletionSeq: 0,
    projectId: 'p1',
    ...overrides,
  };
}

function makeProject(overrides: Partial<FolderProject> = {}): FolderProject {
  return {
    id: 'p1',
    path: '/repo',
    title: 'BatonAI',
    isDefault: true,
    ...overrides,
  };
}

describe('ConversationListService', () => {
  it('derives row status and folder dot priority cleanly', () => {
    expect(
      deriveConversationStatus(makeSummary({ pendingInteractionCount: 1, status: 'running' })),
    ).toBe('waiting');
    expect(deriveConversationStatus(makeSummary({ status: 'running' }))).toBe('running');
    expect(
      deriveConversationStatus(
        makeSummary({ completion: { turnId: 't1', seq: 5 }, readCompletionSeq: 2 }),
      ),
    ).toBe('unread');
    expect(
      deriveConversationStatus(
        makeSummary({ completion: { turnId: 't1', seq: 5 }, readCompletionSeq: 5 }),
      ),
    ).toBe('ready');

    expect(
      deriveFolderStatusDot([
        makeSummary({ conversationId: 'a', status: 'running' }),
        makeSummary({
          conversationId: 'b',
          completion: { turnId: 't1', seq: 2 },
          readCompletionSeq: 1,
        }),
      ]),
    ).toBe('unread');
    expect(
      deriveFolderStatusDot([
        makeSummary({ conversationId: 'a', status: 'running' }),
        makeSummary({ conversationId: 'b', pendingInteractionCount: 1 }),
      ]),
    ).toBe('waiting');
  });

  it('supports disjoint grouping, multi-project filter, search with archived, pin/hide, pagination, and undo', async () => {
    const p1 = makeProject({ id: 'p1', title: 'BatonAI' });
    const p2 = makeProject({ id: 'p2', path: '/design', title: 'Design', isDefault: false });
    const conversations = [
      makeSummary({ conversationId: 'c1', title: 'Pinned chat', pinned: true, projectId: 'p1' }),
      makeSummary({
        conversationId: 'c2',
        title: 'Active chat',
        status: 'running',
        projectId: 'p1',
      }),
      makeSummary({
        conversationId: 'c3',
        title: 'Archived chat',
        archived: true,
        projectId: 'p1',
        lastMessagePreview: 'old result',
      }),
      makeSummary({ conversationId: 'c4', title: 'Design chat', projectId: 'p2' }),
      makeSummary({ conversationId: 'child', title: 'Hidden child', parentSessionId: 'c2' }),
    ];

    const data = {
      listConversations: vi.fn().mockResolvedValue({
        listSeq: 10,
        projects: [p1, p2],
        conversations,
      }),
      subscribeConversations: vi.fn().mockReturnValue({ dispose: vi.fn() }),
      addFolderProject: vi
        .fn()
        .mockResolvedValue(makeProject({ id: 'p3', path: '/other', title: 'Other' })),
      updateConversation: vi.fn().mockResolvedValue(undefined),
      deleteConversation: vi.fn().mockResolvedValue(undefined),
      markCompletionRead: vi.fn().mockResolvedValue(undefined),
      forkConversation: vi.fn().mockResolvedValue(makeSummary({ conversationId: 'c-fork' })),
    } as unknown as IAgentConversationDataService;

    const hostFile = {
      chooseDirectory: vi.fn().mockResolvedValue('/other'),
      openDirectoryInEditor: vi.fn().mockResolvedValue(undefined),
      getPathForFile: vi.fn().mockReturnValue('/dropped'),
    } as unknown as IHostFileService;

    const presentation = {
      readSidebarSections: vi.fn().mockReturnValue({}),
      saveSidebarSections: vi.fn(),
      readPinnedProjects: vi.fn().mockReturnValue([]),
      savePinnedProjects: vi.fn(),
      readHiddenProjects: vi.fn().mockReturnValue([]),
      saveHiddenProjects: vi.fn(),
    } as unknown as IConversationPresentationDataService;

    const stream = {
      onDidChangeStatus: vi.fn().mockReturnValue({ dispose: vi.fn() }),
    } as unknown as IDaemonStreamService;

    const draftData = {
      read: vi.fn().mockReturnValue({
        editor: { text: 'Draft first line\nsecond', files: [], paths: [], dirty: {} },
        pending: [],
      }),
      remove: vi.fn(),
    } as unknown as IConversationDraftDataService;

    const service = new ConversationListService(data, hostFile, presentation, stream, draftData);
    await service.refresh();

    // Disjoint sections: pinned has c1, project group p1 has c2 (not c1, not c3), archived has c3
    expect(service.model.pinnedConversations.map((c) => c.conversationId)).toEqual(['c1']);
    expect(service.model.projectGroups[0]?.conversations.map((c) => c.conversationId)).toEqual([
      'c2',
    ]);
    expect(service.model.projectGroups[0]?.statusDot).toBe('running');
    expect(service.model.archivedConversations.map((c) => c.conversationId)).toEqual(['c3']);
    expect(DEFAULT_PROJECT_VISIBLE_LIMIT).toBe(6);

    // Flat search includes archived items with match metadata
    service.setSearchQuery('old result');
    expect(service.model.searchResults).toHaveLength(1);
    expect(service.model.searchResults[0]?.conversation.conversationId).toBe('c3');
    expect(service.model.searchResults[0]?.matchField).toBe('preview');

    // Multi-project selection
    service.setSearchQuery('');
    service.selectProjectFilter('p1', false);
    expect(service.model.selectedProjectIds).toEqual(['p1']);
    service.selectProjectFilter('p2', true);
    expect(service.model.selectedProjectIds).toEqual(['p1', 'p2']);
    service.clearProjectFilter();
    expect(service.model.selectedProjectIds).toEqual([]);

    // Pin & hide project persistence
    service.togglePinProject('p2');
    expect(presentation.savePinnedProjects).toHaveBeenCalledWith(['p2']);
    expect(service.model.visibleProjects[0]?.id).toBe('p2');
    service.hideProject('p2');
    expect(presentation.saveHiddenProjects).toHaveBeenCalledWith(['p2']);
    expect(service.model.visibleProjects.some((p) => p.id === 'p2')).toBe(false);

    // Draft preview reading & removal use draft:${draftId} storage key
    const draft = service.createDraft('p1');
    expect(draft.previewText).toBe('Draft first line');
    expect(draftData.read).toHaveBeenCalledWith(`draft:${draft.draftId}`);
    service.removeDraft(draft.draftId);
    expect(draftData.remove).toHaveBeenCalledWith(`draft:${draft.draftId}`);

    // Archive sets undo notice and undoLastArchive restores
    await service.archive('c2');
    expect(service.model.undoNotice?.conversationId).toBe('c2');
    expect(service.model.archivedConversations.some((c) => c.conversationId === 'c2')).toBe(true);
    await service.undoLastArchive();
    expect(service.model.undoNotice).toBeUndefined();
    expect(service.model.archivedConversations.some((c) => c.conversationId === 'c2')).toBe(false);

    const added = await service.addProject();
    expect(added?.id).toBe('p3');
    service.dispose();
  });

  it('merges versioned list pushes, paginates recent segment, and runs server search', async () => {
    let receivePush:
      | ((
          push: Parameters<
            Parameters<IAgentConversationDataService['subscribeConversations']>[0]
          >[0],
        ) => void)
      | undefined;
    const data = {
      listConversations: vi.fn().mockResolvedValue({
        listSeq: 0,
        projects: [],
        conversations: [
          makeSummary({ conversationId: 'c1', listSeq: 2, title: 'First', projectId: undefined }),
        ],
        nextCursors: { recent: 'cursor-2' },
      }),
      listConversationsSegment: vi.fn().mockResolvedValue({
        conversations: [
          makeSummary({ conversationId: 'c2', listSeq: 1, title: 'Second', projectId: undefined }),
        ],
        nextCursor: undefined,
      }),
      searchConversations: vi.fn().mockResolvedValue({
        conversations: [
          makeSummary({
            conversationId: 'c9',
            listSeq: 4,
            title: 'Server Hit',
            projectId: undefined,
          }),
        ],
      }),
      subscribeConversations: vi.fn().mockImplementation((cb) => {
        receivePush = cb;
        return { dispose: vi.fn() };
      }),
    } as unknown as IAgentConversationDataService;

    const hostFile = {
      chooseDirectory: vi.fn(),
      openDirectoryInEditor: vi.fn(),
      getPathForFile: vi.fn(),
    } as unknown as IHostFileService;

    const presentation = {
      readSidebarSections: vi.fn().mockReturnValue({}),
      saveSidebarSections: vi.fn(),
      readPinnedProjects: vi.fn().mockReturnValue([]),
      savePinnedProjects: vi.fn(),
      readHiddenProjects: vi.fn().mockReturnValue([]),
      saveHiddenProjects: vi.fn(),
    } as unknown as IConversationPresentationDataService;

    const stream = {
      onDidChangeStatus: vi.fn().mockReturnValue({ dispose: vi.fn() }),
    } as unknown as IDaemonStreamService;

    const service = new ConversationListService(data, hostFile, presentation, stream);
    service.start();
    await service.refresh();

    expect(service.model.recentConversations.map((c) => c.conversationId)).toEqual(['c1']);
    expect(service.model.hasMoreRecent).toBe(true);

    // Push with listSeq=0 envelope still merges per-conversation version >= existing.
    receivePush?.({
      type: 'conversation.summaries',
      listSeq: 0,
      conversations: [
        makeSummary({ conversationId: 'c1', listSeq: 3, title: 'Updated', projectId: undefined }),
      ],
    });
    expect(service.model.recentConversations[0]?.title).toBe('Updated');

    // Stale version is ignored.
    receivePush?.({
      type: 'conversation.summaries',
      listSeq: 0,
      conversations: [
        makeSummary({ conversationId: 'c1', listSeq: 1, title: 'Stale', projectId: undefined }),
      ],
    });
    expect(service.model.recentConversations[0]?.title).toBe('Updated');

    // Segmented recent pagination loads c2 and clears cursor.
    await service.showMoreRecent();
    expect(service.model.recentConversations.map((c) => c.conversationId)).toContain('c2');
    expect(service.model.hasMoreRecent).toBe(false);

    // Server search merges remote match.
    service.setSearchQuery('Server Hit');
    await Promise.resolve();
    await Promise.resolve();
    expect(service.model.searchResults.some((r) => r.conversation.conversationId === 'c9')).toBe(
      true,
    );

    service.dispose();
  });
});
