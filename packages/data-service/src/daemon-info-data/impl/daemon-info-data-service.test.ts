import type { IDaemonTransportService } from '@batonai/infra';
import { DaemonService, GetInfoResponseSchema } from '@batonai/proto/daemon/v1';
import { create } from '@bufbuild/protobuf';
import { expect, it, vi } from 'vitest';
import { DaemonInfoDataService } from './daemon-info-data-service';

it('uses the injected transport and sends the deadline and abort signal', async () => {
  const getInfo = vi.fn(async () =>
    create(GetInfoResponseSchema, {
      msg: 'ok',
      data: { info: { startedAt: { seconds: 1n }, pid: 42n } },
    }),
  );
  const createClient = vi.fn(async () => ({ getInfo }));
  const transport: IDaemonTransportService = {
    _serviceBrand: undefined,
    createClient: createClient as IDaemonTransportService['createClient'],
    issueStreamTicket: async () => 'unused',
  };
  const data = new DaemonInfoDataService(transport);
  const { signal } = new AbortController();
  try {
    await expect(data.getInfo(signal)).resolves.toMatchObject({ pid: 42 });
    expect(createClient).toHaveBeenCalledWith(DaemonService);
    expect(getInfo).toHaveBeenCalledWith({}, { signal, timeoutMs: 5000 });
    const failure = new Error('Daemon unavailable');
    getInfo.mockRejectedValueOnce(failure);
    await expect(data.getInfo(signal)).rejects.toMatchObject({
      kind: 'request-failed',
      message: 'Daemon unavailable',
      cause: failure,
    });
  } finally {
    data.dispose();
  }
});
