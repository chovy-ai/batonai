import { getService, InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { expect, it } from 'vitest';
import { ISessionBaseService } from '../session-base.interface';
import { SessionBaseService } from './session-base-service';

it('creates and disposes the session-base service', () => {
  const container = new InstantiationService(
    new ServiceRegistry().register(ISessionBaseService, SessionBaseService),
  );
  try {
    const service = getService(container, ISessionBaseService);
    expect(service).toBeDefined();
    expect(service.model.ready).toBe(false);
  } finally {
    container.dispose();
  }
});
