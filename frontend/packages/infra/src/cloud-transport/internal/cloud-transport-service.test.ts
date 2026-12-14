import { afterEach, expect, it, vi } from 'vitest';
import { StatusCode } from '../../daemon-transport/contract/status-codes.interface';
import { CloudRequestError } from '../contract/cloud-transport.interface';
import { CloudTransportService } from './cloud-transport-service';

afterEach(() => {
  vi.unstubAllGlobals();
});

function reply(body: string, status = 200) {
  return new Response(body, { status });
}

it('posts JSON to the configured server and resolves the reply data', async () => {
  const fetch = vi.fn(async () => reply('{"code":0,"msg":"ok","trace_id":"t","data":{"a":1}}'));
  vi.stubGlobal('fetch', fetch);
  const service = new CloudTransportService('https://cloud.example/');
  await expect(service.request('POST', '/v1/uploads', { name: 'a' })).resolves.toEqual({ a: 1 });
  expect(fetch).toHaveBeenCalledWith(
    'https://cloud.example/v1/uploads',
    expect.objectContaining({ method: 'POST', body: '{"name":"a"}' }),
  );
  service.dispose();
});

it('rejects business failures, invalid replies and a missing server', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => reply('{"code":301001,"msg":"bad sha256","trace_id":"trace"}', 400)),
  );
  const service = new CloudTransportService('https://cloud.example');
  await expect(service.request('GET', '/v1/resources/r')).rejects.toMatchObject({
    code: 301001,
    message: 'bad sha256',
    traceId: 'trace',
  });
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('<html>', { status: 502 })),
  );
  await expect(service.request('GET', '/v1/resources/r')).rejects.toMatchObject({
    code: StatusCode.unavailable,
  });
  const unconfigured = new CloudTransportService('');
  expect(unconfigured.configured).toBe(false);
  await expect(unconfigured.request('GET', '/x')).rejects.toBeInstanceOf(CloudRequestError);
  service.dispose();
  unconfigured.dispose();
});
