import { DaemonService, IssueStreamTicketResponseSchema } from '@batonai/proto/daemon/v1';
import { create, toBinary } from '@bufbuild/protobuf';
import { afterEach, expect, it, vi } from 'vitest';
import { DaemonTransportService } from './daemon-transport-service';

afterEach(() => vi.unstubAllGlobals());

it('obtains a stream ticket with the active endpoint and bearer header', async () => {
  const response = create(IssueStreamTicketResponseSchema, {
    code: 0,
    msg: 'ok',
    data: { ticket: 'ticket' },
  });
  const fetch = vi.fn<typeof globalThis.fetch>(
    async () =>
      new Response(Uint8Array.from(toBinary(IssueStreamTicketResponseSchema, response)).buffer, {
        headers: { 'content-type': 'application/proto' },
      }),
  );
  vi.stubGlobal('fetch', fetch);
  const transport = new DaemonTransportService(true, {
    _serviceBrand: undefined,
    resolve: async () => ({
      baseUrl: 'https://127.0.0.1:9000',
      wsUrl: 'wss://127.0.0.1:9000/stream',
      token: 'test-token',
    }),
  });
  try {
    await expect(transport.issueStreamTicket()).resolves.toBe('ticket');
    const [address, options] = fetch.mock.calls[0] ?? [];
    expect(address).toBe(`https://127.0.0.1:9000/${DaemonService.typeName}/IssueStreamTicket`);
    expect(new Headers(options?.headers).get('Authorization')).toBe('Bearer test-token');
  } finally {
    transport.dispose();
  }
});
