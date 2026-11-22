import { DaemonRequestError, type IDaemonTransportService, StatusCode } from '@batonai/infra';
import { DaemonService, GetInfoDataSchema } from '@batonai/proto/daemon/v1';
import { create } from '@bufbuild/protobuf';
import { expect, it, vi } from 'vitest';
import { DaemonInfoDataService } from './daemon-info-data-service';

it('uses the injected transport and sends the deadline and abort signal', async () => {
  const getInfo = vi.fn(async () =>
    create(GetInfoDataSchema, {
      info: { startedAt: { seconds: 1n }, pid: 42n },
    }),
  );
  const createClient = vi.fn(async () => ({ getInfo }));
  const transport: IDaemonTransportService = {
    _serviceBrand: undefined,
    createClient: createClient as unknown as IDaemonTransportService['createClient'],
    issueStreamTicket: async () => 'unused',
    start: async () => {},
    resourceUrl: () => '',
    readResource: async () => new Blob(),
    upload: async () => undefined,
  };
  const data = new DaemonInfoDataService(transport);
  const { signal } = new AbortController();
  try {
    await expect(data.getInfo(signal)).resolves.toMatchObject({ pid: 42 });
    expect(createClient).toHaveBeenCalledWith(DaemonService);
    expect(getInfo).toHaveBeenCalledWith({}, { signal, timeoutMs: 5000 });
    const failure = new DaemonRequestError(StatusCode.unavailable, 'Daemon unavailable', 'trace');
    getInfo.mockRejectedValueOnce(failure);
    await expect(data.getInfo(signal)).rejects.toBe(failure);
  } finally {
    data.dispose();
  }
});
