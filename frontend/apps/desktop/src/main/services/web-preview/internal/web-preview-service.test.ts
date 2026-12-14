import { getService, InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { expect, it } from 'vitest';
import { IWebPreviewService } from '../contract/web-preview.interface';
import { WebPreviewService } from './web-preview-service';

it('creates and disposes the web-preview service', () => {
  const container = new InstantiationService(
    new ServiceRegistry().register(IWebPreviewService, WebPreviewService),
  );
  try {
    const service = getService(container, IWebPreviewService);
    expect(service).toBeDefined();
  } finally {
    container.dispose();
  }
});
