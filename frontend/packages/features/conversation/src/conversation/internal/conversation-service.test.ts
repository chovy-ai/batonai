import type {
  IAgentConversationDataService,
  IConversationDraftDataService,
  IConversationPresentationDataService,
  IDelegationDataService,
  IProviderDataService,
  ISkillDataService,
} from '@batonai/data-service';
import type { ISessionBaseService } from '@batonai/session-base';
import { describe, expect, it, vi } from 'vitest';
import { ConversationService } from './conversation-service';

describe('ConversationService', () => {
  it('loads providers/models, updates settings & permission mode, and submits drafts', async () => {
    const conversationData = {
      getConversation: vi.fn().mockResolvedValue({
        conversation: {
          conversationId: 'c-new',
          listSeq: 1,
          provider: 'claude',
          title: 'First chat',
          cwd: '/repo',
          status: 'idle',
          archived: false,
          pinned: false,
          queueCount: 0,
          pendingInteractionCount: 0,
          lastMessagePreview: '',
          createdAt: '2026-12-12T00:00:00Z',
          updatedAt: '2026-12-12T00:00:00Z',
          readCompletionSeq: 0,
        },
        settings: {
          model: 'claude-sonnet-4',
          reasoningEffort: 'medium',
          serviceTier: 'standard',
          permissionMode: 'default',
        },
        turns: [],
        hasOlderTurns: false,
        queue: { revision: 1, paused: false, submissionIds: [] },
        submissions: [],
        lastSeq: 1,
      }),
      createConversation: vi.fn().mockResolvedValue({
        conversationId: 'c-new',
        listSeq: 1,
        provider: 'claude',
        title: 'First chat',
        cwd: '/repo',
        status: 'idle',
        archived: false,
        pinned: false,
        queueCount: 0,
        pendingInteractionCount: 0,
        lastMessagePreview: '',
        createdAt: '2026-12-12T00:00:00Z',
        updatedAt: '2026-12-12T00:00:00Z',
        readCompletionSeq: 0,
      }),
      submit: vi.fn().mockResolvedValue({
        submission: {
          submissionId: 's1',
          status: 'attached',
          item: { text: 'Hi', files: [], paths: [] },
          createdAt: '',
        },
        queue: { revision: 1, paused: false, submissionIds: [] },
      }),
      updateSettings: vi.fn().mockResolvedValue(undefined),
      saveProviderPermission: vi.fn().mockResolvedValue(undefined),
      listResources: vi.fn().mockResolvedValue({ entries: [] }),
      readUsage: vi.fn().mockResolvedValue({ windows: [], stale: false }),
      subscribeConversation: vi
        .fn()
        .mockReturnValue({ dispose: vi.fn(), ready: Promise.resolve(true) }),
    } as unknown as IAgentConversationDataService;

    const providerData = {
      listProviders: vi.fn().mockResolvedValue([
        { provider: 'claude', available: true, version: '1.0', command: 'claude' },
        { provider: 'codex', available: true, version: '1.0', command: 'codex' },
      ]),
      listModels: vi.fn().mockResolvedValue([
        {
          id: 'claude-sonnet-4',
          name: 'Claude Sonnet 4',
          description: 'Balanced',
          isDefault: true,
          reasoningEfforts: [
            { id: 'low', description: 'Low' },
            { id: 'medium', description: 'Medium' },
          ],
          defaultReasoningEffort: 'medium',
          serviceTiers: [{ id: 'standard', name: 'Standard', description: '' }],
        },
      ]),
    } as unknown as IProviderDataService;

    const draftData = {
      read: vi.fn().mockReturnValue({ pending: [] }),
      saveEditor: vi.fn(),
      remove: vi.fn(),
    } as unknown as IConversationDraftDataService;

    const presentation = {
      readModels: vi.fn().mockReturnValue({ byProvider: {} }),
      saveModels: vi.fn(),
    } as unknown as IConversationPresentationDataService;

    const delegationData = {
      subscribe: vi.fn().mockReturnValue({ dispose: vi.fn(), ready: Promise.resolve(true) }),
      getTasks: vi.fn().mockResolvedValue([]),
      answerApproval: vi.fn().mockResolvedValue(undefined),
      answerQuestion: vi.fn().mockResolvedValue(undefined),
    } as unknown as IDelegationDataService;

    const skillData = {
      listSkills: vi.fn().mockResolvedValue([]),
      listRuntimeSkills: vi.fn().mockResolvedValue([]),
    } as unknown as ISkillDataService;

    const sessionBase = {
      open: vi.fn().mockResolvedValue(undefined),
      destroy: vi.fn(),
      session: vi.fn().mockReturnValue(undefined),
    } as unknown as ISessionBaseService;

    const service = new ConversationService(
      conversationData,
      providerData,
      draftData,
      presentation,
      delegationData,
      skillData,
      sessionBase,
    );

    await service.openDraft('d1', { path: '/repo' });
    await service.loadProviders();
    expect(service.model.provider).toBe('claude');
    expect(service.model.settings.model).toBe('claude-sonnet-4');

    await service.setReasoningEffort('low');
    expect(service.model.settings.reasoningEffort).toBe('low');

    await service.setPermissionMode('auto');
    expect(conversationData.saveProviderPermission).toHaveBeenCalledWith(
      'claude',
      'auto',
      undefined,
    );

    const created = await service.submitDraft({ text: 'Hello BatonAI' });
    expect(created?.conversationId).toBe('c-new');
    expect(conversationData.createConversation).toHaveBeenCalledWith(
      expect.objectContaining({
        item: { text: 'Hello BatonAI', files: [], paths: [] },
      }),
    );
    expect(conversationData.submit).not.toHaveBeenCalled();
    expect(service.model.mode).toBe('conversation');

    service.dispose();
  });
});
