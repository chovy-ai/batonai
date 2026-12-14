import { getService, InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { expect, it } from 'vitest';
import { IAppStorageService } from '../contract/app-storage.interface';
import { AppStorageService } from './app-storage-service';

it('creates and disposes the app-storage service', () => {
  const container = new InstantiationService(
    new ServiceRegistry().register(IAppStorageService, AppStorageService),
  );
  try {
    const service = getService(container, IAppStorageService);
    expect(service).toBeDefined();
  } finally {
    container.dispose();
  }
});
