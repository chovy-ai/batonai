import { getService, InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import {
  IAgentConversationDataService,
  IConversationDraftDataService,
  IConversationPresentationDataService,
  IDelegationDataService,
  IProviderDataService,
  ISkillDataService,
} from '@batonai/data-service';
import { describe, expect, it, vi } from 'vitest';
import { type ComposerTarget, IComposerService } from '../../composer';
import { IConversationListService } from '../../conversation-list';
import { ISessionService } from '../../session';
import { IConversationService } from '../contract/conversation.interface';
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
          speed: 'standard',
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
          input: { text: 'Hi', attachments: [] },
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
          speeds: [{ id: 'standard', name: 'Standard', description: '' }],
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
    } as unknown as ISessionService;

    const composers = {
      open: vi.fn(),
      destroy: vi.fn(),
    } as unknown as IComposerService;

    const list = {
      removeDraft: vi.fn(),
      setActiveSelection: vi.fn(),
    } as unknown as IConversationListService;
    const container = new InstantiationService(
      new ServiceRegistry()
        .registerInstance(IAgentConversationDataService, conversationData)
        .registerInstance(IProviderDataService, providerData)
        .registerInstance(IConversationDraftDataService, draftData)
        .registerInstance(IConversationPresentationDataService, presentation)
        .registerInstance(IDelegationDataService, delegationData)
        .registerInstance(ISkillDataService, skillData)
        .registerInstance(IConversationListService, list)
        .registerInstance(ISessionService, sessionBase)
        .registerInstance(IComposerService, composers)
        .register(IConversationService, ConversationService),
    );
    const service = getService(container, IConversationService);
    service.start();

    await service.openDraft('d1', { path: '/repo' });
    expect(composers.open).toHaveBeenCalledWith('draft:d1', expect.anything());
    expect(sessionBase.open).not.toHaveBeenCalled();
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
        input: { text: 'Hello BatonAI', attachments: [] },
      }),
    );
    expect(conversationData.submit).not.toHaveBeenCalled();
    expect(service.model.mode).toBe('conversation');
    expect(composers.destroy).toHaveBeenCalledWith('draft:d1');
    expect(list.removeDraft).toHaveBeenCalledWith('d1');
    expect(list.setActiveSelection).toHaveBeenCalledWith({ conversationId: 'c-new' });
    expect(sessionBase.open).toHaveBeenCalledWith('conversation:c-new', expect.anything());

    // The draft composer's target creates the conversation from what the composer sends.
    const target = vi.mocked(composers.open).mock.calls[0]?.[1] as ComposerTarget;
    await target.send({
      input: { text: 'From composer', attachments: [] },
      citations: [],
      displayText: 'From composer',
    });
    expect(conversationData.createConversation).toHaveBeenLastCalledWith(
      expect.objectContaining({ input: { text: 'From composer', attachments: [] } }),
    );

    container.dispose();
  });

  it('keeps an available provider on openDraft when saved lastProvider is unavailable', async () => {
    const conversationData = {
      listResources: vi.fn().mockResolvedValue({ entries: [] }),
    } as unknown as IAgentConversationDataService;

    const providerData = {
      listProviders: vi.fn().mockResolvedValue([
        { provider: 'claude', available: false, version: '', command: 'claude' },
        { provider: 'codex', available: false, version: '', command: 'codex' },
        { provider: 'antigravity', available: true, version: '1.0', command: 'agy' },
      ]),
      listModels: vi.fn().mockResolvedValue([
        {
          id: '',
          name: 'Antigravity Default',
          description: 'Default',
          isDefault: true,
          reasoningEfforts: [],
          defaultReasoningEffort: 'medium',
          speeds: [],
        },
      ]),
    } as unknown as IProviderDataService;

    const draftData = {
      read: vi.fn().mockReturnValue({ pending: [] }),
      saveEditor: vi.fn(),
      remove: vi.fn(),
    } as unknown as IConversationDraftDataService;

    const presentation = {
      readModels: vi.fn().mockReturnValue({
        lastProvider: 'codex',
        byProvider: { codex: { model: 'gpt-5', reasoningEffort: 'low', speed: '' } },
      }),
      saveModels: vi.fn(),
    } as unknown as IConversationPresentationDataService;

    const delegationData = {
      subscribe: vi.fn().mockReturnValue({ dispose: vi.fn(), ready: Promise.resolve(true) }),
      getTasks: vi.fn().mockResolvedValue([]),
    } as unknown as IDelegationDataService;

    const skillData = {
      listSkills: vi.fn().mockResolvedValue([]),
      listRuntimeSkills: vi.fn().mockResolvedValue([]),
    } as unknown as ISkillDataService;

    const sessionBase = {
      open: vi.fn().mockResolvedValue(undefined),
      destroy: vi.fn(),
      session: vi.fn().mockReturnValue(undefined),
    } as unknown as ISessionService;

    const composers = {
      open: vi.fn(),
      destroy: vi.fn(),
    } as unknown as IComposerService;

    const list = {
      removeDraft: vi.fn(),
      setActiveSelection: vi.fn(),
    } as unknown as IConversationListService;
    const container = new InstantiationService(
      new ServiceRegistry()
        .registerInstance(IAgentConversationDataService, conversationData)
        .registerInstance(IProviderDataService, providerData)
        .registerInstance(IConversationDraftDataService, draftData)
        .registerInstance(IConversationPresentationDataService, presentation)
        .registerInstance(IDelegationDataService, delegationData)
        .registerInstance(ISkillDataService, skillData)
        .registerInstance(IConversationListService, list)
        .registerInstance(ISessionService, sessionBase)
        .registerInstance(IComposerService, composers)
        .register(IConversationService, ConversationService),
    );
    const service = getService(container, IConversationService);
    service.start();
    await service.loadProviders();
    expect(service.model.provider).toBe('antigravity');

    await service.openDraft('d2');
    expect(service.model.provider).toBe('antigravity');

    container.dispose();
  });
});
