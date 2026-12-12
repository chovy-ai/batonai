import type {
  ConversationSummary,
  FolderProject,
  IAgentConversationDataService,
  IConversationPresentationDataService,
} from '@batonai/data-service';
import type { IDaemonStreamService, IHostFileService } from '@batonai/infra';
import { describe, expect, it, vi } from 'vitest';
import { deriveConversationStatus } from './conversation-list-helpers';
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
  it('derives row status with waiting > running > unread > ready priority', () => {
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
  });

  it('groups, filters, and mutates conversations cleanly', async () => {
    const project = makeProject();
    const conversations = [
      makeSummary({ conversationId: 'c1', title: 'Pinned chat', pinned: true }),
      makeSummary({ conversationId: 'c2', title: 'Active chat', status: 'running' }),
      makeSummary({ conversationId: 'c3', title: 'Archived chat', archived: true }),
      makeSummary({ conversationId: 'child', title: 'Hidden child', parentSessionId: 'c2' }),
    ];

    const data = {
      listConversations: vi.fn().mockResolvedValue({
        listSeq: 10,
        projects: [project],
        conversations,
      }),
      subscribeConversations: vi.fn().mockReturnValue({ dispose: vi.fn() }),
      addFolderProject: vi
        .fn()
        .mockResolvedValue(makeProject({ id: 'p2', path: '/other', title: 'Other' })),
      updateConversation: vi.fn().mockResolvedValue(undefined),
      deleteConversation: vi.fn().mockResolvedValue(undefined),
      markCompletionRead: vi.fn().mockResolvedValue(undefined),
    } as unknown as IAgentConversationDataService;

    const hostFile = {
      chooseDirectory: vi.fn().mockResolvedValue('/other'),
    } as unknown as IHostFileService;

    const presentation = {
      readSidebarSections: vi.fn().mockReturnValue({}),
      saveSidebarSections: vi.fn(),
    } as unknown as IConversationPresentationDataService;

    const stream = {
      onDidChangeStatus: vi.fn().mockReturnValue({ dispose: vi.fn() }),
    } as unknown as IDaemonStreamService;

    const service = new ConversationListService(data, hostFile, presentation, stream);
    await service.refresh();

    expect(service.model.pinnedConversations.map((c) => c.conversationId)).toEqual(['c1']);
    expect(service.model.runningConversations.map((c) => c.conversationId)).toEqual(['c2']);
    expect(service.model.archivedConversations.map((c) => c.conversationId)).toEqual(['c3']);
    expect(service.model.projectGroups[0]?.conversations.map((c) => c.conversationId)).toEqual([
      'c2',
    ]);

    service.setSearchQuery('archived');
    expect(service.model.filteredConversations.map((c) => c.conversationId)).toEqual(['c3']);

    service.setSearchQuery('');
    const draft = service.createDraft('p1');
    expect(service.model.drafts).toHaveLength(1);
    expect(service.model.activeDraftId).toBe(draft.draftId);

    await service.rename('c2', 'Renamed chat');
    expect(data.updateConversation).toHaveBeenCalledWith('c2', { title: 'Renamed chat' });

    await service.archive('c2');
    expect(service.model.archivedConversations.some((c) => c.conversationId === 'c2')).toBe(true);

    const added = await service.addProject();
    expect(added?.id).toBe('p2');
    expect(service.model.projects).toHaveLength(2);

    service.dispose();
  });
});
