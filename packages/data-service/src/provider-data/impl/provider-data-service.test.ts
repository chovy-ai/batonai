import type { IDaemonTransportService } from '@batonai/infra';
import { ListProvidersDataSchema, ProviderService } from '@batonai/proto/daemon/v1/provider';
import { create } from '@bufbuild/protobuf';
import { expect, it, vi } from 'vitest';
import { ProviderDataService } from './provider-data-service';

it('maps the daemon launch command and omits the scripted test Provider', async () => {
  const listProviders = vi.fn(async () =>
    create(ListProvidersDataSchema, {
      providers: [
        { provider: 'codex', version: 'test', available: true, command: 'codex app-server' },
        { provider: 'scripted', available: true, command: 'scripted' },
      ],
    }),
  );
  const createClient = vi.fn(async () => ({ listProviders }));
  const transport: IDaemonTransportService = {
    _serviceBrand: undefined,
    createClient: createClient as unknown as IDaemonTransportService['createClient'],
    issueStreamTicket: async () => 'unused',
    start: async () => {},
    resourceUrl: () => '',
    readResource: async () => new Blob(),
    upload: async () => undefined,
  };
  const service = new ProviderDataService(transport);
  try {
    await expect(service.listProviders()).resolves.toMatchObject([
      { provider: 'codex', version: 'test', available: true, command: 'codex app-server' },
    ]);
    expect(createClient).toHaveBeenCalledWith(ProviderService);
  } finally {
    service.dispose();
  }
});
