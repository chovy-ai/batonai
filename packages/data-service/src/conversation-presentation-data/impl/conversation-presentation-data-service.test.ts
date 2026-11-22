import { getService, InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { IAppStorageService } from '@batonai/infra';
import { expect, it } from 'vitest';
import { IConversationPresentationDataService } from '../conversation-presentation-data.interface';
import { ConversationPresentationDataService } from './conversation-presentation-data-service';

it('creates and disposes the conversation-presentation-data service', () => {
  const container = new InstantiationService(
    new ServiceRegistry()
      .registerInstance(IAppStorageService, {
        _serviceBrand: undefined,
        read: () => null,
        write() {},
        remove() {},
      })
      .register(IConversationPresentationDataService, ConversationPresentationDataService),
  );
  try {
    const service = getService(container, IConversationPresentationDataService);
    expect(service).toBeDefined();
  } finally {
    container.dispose();
  }
});
