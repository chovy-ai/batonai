import { getService, InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { IAppStorageService } from '@batonai/infra';
import { expect, it } from 'vitest';
import { IConversationPresentationDataService } from '../contract/conversation-presentation-data.interface';
import { ConversationPresentationDataService } from './conversation-presentation-data-service';

it('creates and disposes the conversation-presentation-data service', () => {
  const values = new Map<string, string>();
  const container = new InstantiationService(
    new ServiceRegistry()
      .registerInstance(IAppStorageService, {
        _serviceBrand: undefined,
        read: (key) => values.get(key) ?? null,
        write: (key, value) => {
          values.set(key, value);
        },
        remove: (key) => {
          values.delete(key);
        },
      })
      .register(IConversationPresentationDataService, ConversationPresentationDataService),
  );
  try {
    const service = getService(container, IConversationPresentationDataService);
    expect(service.readSidebarSections()).toEqual({});
    service.saveSidebarSections({ completed: false, archived: true });
    expect(service.readSidebarSections()).toEqual({ completed: false, archived: true });
    expect(service.readPinnedProjects()).toEqual([]);
    service.savePinnedProjects(['project-b', 'project-a']);
    expect(service.readPinnedProjects()).toEqual(['project-b', 'project-a']);
    expect(service.readFavoriteModels()).toEqual([]);
    service.saveFavoriteModels([
      { provider: 'claude', modelId: 'claude-sonnet-4' },
      { provider: 'codex', modelId: 'gpt-5' },
    ]);
    expect(service.readFavoriteModels()).toEqual([
      { provider: 'claude', modelId: 'claude-sonnet-4' },
      { provider: 'codex', modelId: 'gpt-5' },
    ]);

    // Wrong-shape storage is rejected by Zod validation.
    values.set('conversation-pinned-projects:v1', JSON.stringify({ ids: ['a'] }));
    expect(() => service.readPinnedProjects()).toThrow();
  } finally {
    container.dispose();
  }
});
