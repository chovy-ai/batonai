import { DaemonService, IssueStreamTicketResponseSchema } from '@batonai/proto/daemon/v1';
import { create, toBinary } from '@bufbuild/protobuf';
import { Code, createClient } from '@connectrpc/connect';
import { createConnectTransport } from '@connectrpc/connect-web';
import { afterEach, expect, it, onTestFinished, vi } from 'vitest';
import { DaemonRequestError } from '../contract/daemon-transport.interface';
import { DaemonTransportService } from './daemon-transport-service';

const baseUrl = 'https://127.0.0.1:9000';

function transport(binary = false): DaemonTransportService {
  const service = new DaemonTransportService(binary, {
    _serviceBrand: undefined,
    resolve: async () => ({ baseUrl, wsUrl: 'wss://127.0.0.1:9000/stream', token: 'test-token' }),
  });
  onTestFinished(() => service.dispose());
  return service;
}

function jsonResponse(body: string): Response {
  return new Response(body, { headers: { 'content-type': 'application/json' } });
}

afterEach(() => vi.unstubAllGlobals());

it('obtains a binary stream ticket with the active endpoint and bearer header', async () => {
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
  const service = transport(true);
  await expect(service.issueStreamTicket()).resolves.toBe('ticket');
  const [address, options] = fetch.mock.calls[0] ?? [];
  expect(address).toBe(`${baseUrl}/${DaemonService.typeName}/IssueStreamTicket`);
  expect(new Headers(options?.headers).get('Authorization')).toBe('Bearer test-token');
});

it('unwraps the payload and decodes proto JSON field names', async () => {
  vi.stubGlobal('fetch', async () =>
    jsonResponse(`{
      "code": 0,
      "msg": "ok",
      "trace_id": "trace",
      "data": { "info": { "version": "test", "pid": "7", "started_at": "2026-11-20T00:00:00Z" } }
    }`),
  );
  const service = transport();
  const client = await service.createClient(DaemonService);
  await expect(client.getInfo({})).resolves.toMatchObject({
    info: { pid: 7n, version: 'test', startedAt: { nanos: 0 } },
  });
});

it('turns business failures into DaemonRequestError with the original message and trace', async () => {
  vi.stubGlobal('fetch', async () =>
    jsonResponse('{"code":200001,"msg":"database busy","trace_id":"business-trace","data":null}'),
  );
  const service = transport();
  const client = await service.createClient(DaemonService);
  const call = client.getInfo({});
  await expect(call).rejects.toBeInstanceOf(DaemonRequestError);
  await expect(call).rejects.toMatchObject({
    code: 200001,
    message: 'database busy',
    traceId: 'business-trace',
  });
});

it.each([
  [401, 100003],
  [403, 100004],
  [404, 100005],
  [503, 100008],
])('maps HTTP %i to business status %i', async (status, code) => {
  vi.stubGlobal('fetch', async () => new Response(null, { status }));
  const service = transport();
  const client = await service.createClient(DaemonService);
  await expect(client.getInfo({})).rejects.toMatchObject({
    name: 'DaemonRequestError',
    code,
    traceId: '',
  });
});

it('maps a Connect protocol error and preserves the response trace header', async () => {
  vi.stubGlobal('fetch', async () =>
    Response.json(
      { code: 'internal', message: 'request panic' },
      { status: 500, headers: { 'X-Trace-Id': 'protocol-trace' } },
    ),
  );
  const service = transport();
  const client = await service.createClient(DaemonService);
  await expect(client.getInfo({})).rejects.toMatchObject({
    code: 100001,
    message: 'request panic',
    traceId: 'protocol-trace',
  });
});

it('maps fetch TypeError to unavailable after checking the raw Connect failure', async () => {
  const failure = new TypeError('Failed to fetch');
  const fetch = vi.fn<typeof globalThis.fetch>().mockRejectedValue(failure);
  vi.stubGlobal('fetch', fetch);
  const raw = createClient(DaemonService, createConnectTransport({ baseUrl }));
  await expect(raw.getInfo({})).rejects.toMatchObject({ code: Code.Unknown, cause: failure });

  const service = transport();
  const client = await service.createClient(DaemonService);
  await expect(client.getInfo({})).rejects.toMatchObject({
    code: 100008,
    message: 'Failed to fetch',
    traceId: '',
  });
});

it('maps an aborted call and deadline separately from a network failure', async () => {
  vi.stubGlobal('fetch', async (_input: unknown, options?: RequestInit) => {
    options?.signal?.throwIfAborted();
    return new Promise<Response>((_resolve, reject) => {
      options?.signal?.addEventListener('abort', () => reject(new TypeError('aborted fetch')), {
        once: true,
      });
    });
  });
  const service = transport();
  const client = await service.createClient(DaemonService);
  const controller = new AbortController();
  const pending = client.getInfo({}, { signal: controller.signal });
  controller.abort();
  await expect(pending).rejects.toMatchObject({ code: 100007 });
  await expect(client.getInfo({}, { timeoutMs: 5 })).rejects.toMatchObject({ code: 100006 });
});
