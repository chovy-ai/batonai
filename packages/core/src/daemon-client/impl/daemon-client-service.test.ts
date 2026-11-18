import { InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { GetInfoResponseSchema } from '@batonai/proto/daemon/v1';
import { create, toBinary } from '@bufbuild/protobuf';
import { afterEach, expect, it, vi } from 'vitest';
import { IDaemonClientService, IDesktopBridgeService } from '../../index';
import { registerCoreServices } from '../../register';

afterEach(() => vi.unstubAllGlobals());
it('calls the generated Connect endpoint with bearer authentication and adapts the response', async () => {
  const encoded = toBinary(
    GetInfoResponseSchema,
    create(GetInfoResponseSchema, {
      version: 'test-version',
      pid: 42n,
      startedAt: { seconds: 1794960000n, nanos: 0 },
    }),
  );
  const fetch = vi.fn<typeof globalThis.fetch>(
    async () =>
      new Response(Uint8Array.from(encoded).buffer, {
        headers: { 'content-type': 'application/proto' },
      }),
  );
  vi.stubGlobal('fetch', fetch);
  const container = new InstantiationService(
    registerCoreServices(
      new ServiceRegistry().registerInstance(IDesktopBridgeService, {
        _serviceBrand: undefined,
        getDaemonConfig: async () => ({
          baseUrl: 'http://127.0.0.1:9000',
          wsUrl: 'wss://127.0.0.1:9000/stream',
          token: 'test-token',
        }),
        onNativeNavigation: () => () => {},
      }),
    ),
  );
  const client = container.invokeFunction((a) => a.get(IDaemonClientService));
  const info = await client.getInfo();
  expect(info.pid).toBe(42);
  expect(info.version).toBe('test-version');
  expect(info.startedAt.toISOString()).toBe('2026-11-18T00:00:00.000Z');
  const [address, options] = fetch.mock.calls[0] ?? [];
  expect(address).toBe('http://127.0.0.1:9000/batonai.daemon.v1.DaemonService/GetInfo');
  expect(new Headers(options?.headers).get('Authorization')).toBe('Bearer test-token');
  container.dispose();
});
