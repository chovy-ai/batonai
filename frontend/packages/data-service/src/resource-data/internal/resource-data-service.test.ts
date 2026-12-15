import type { CloudPutOptions, ICloudTransportService } from '@batonai/infra';
import { expect, it, vi } from 'vitest';
import { ResourceDataError } from '../contract/resource-data.interface';
import { resourceFields } from './resource-data-mapper';
import { ResourceDataService } from './resource-data-service';

type Route = (body: unknown) => unknown;

function cloud(routes: Record<string, Route>) {
  const puts: { url: string; size: number }[] = [];
  const calls: { path: string; body: unknown }[] = [];
  const transport: ICloudTransportService = {
    _serviceBrand: undefined,
    configured: true,
    authenticated: false,
    serverUrl: 'https://cloud.example',
    authToken: '',
    request: vi.fn(async (method: string, path: string, body?: unknown) => {
      calls.push({ path: `${method} ${path}`, body });
      const route = routes[`${method} ${path}`];
      if (!route) {
        throw new Error(`unexpected ${method} ${path}`);
      }
      return route(body);
    }),
    put: vi.fn(async (url: string, blob: Blob, options: CloudPutOptions) => {
      puts.push({ url, size: blob.size });
      options.onProgress?.(1);
    }),
  };
  return { service: new ResourceDataService(transport), puts, calls };
}

/** Cloud replies are snake_case JSON, written as text to keep their wire keys. */
const json = (text: string): unknown => JSON.parse(text);
const resource = (id: string) =>
  `{"id":"${id}","size":"5","sha256":"x","access_url":"https://cos/${id}"}`;

it('returns stored content without uploading it again', async () => {
  const { service, puts, calls } = cloud({
    'POST /v1/uploads': () => json(`{"instant":true,"resource":${resource('res_1')}}`),
  });
  const attachment = await service.upload(new Blob(['hello']), {
    name: 'a.txt',
    mimeType: 'text/plain',
  });
  expect(attachment).toEqual({
    resourceId: 'res_1',
    name: 'a.txt',
    mimeType: 'text/plain',
    size: 5,
  });
  expect(puts).toEqual([]);
  expect(calls[0]?.body).toEqual(
    json(
      '{"namespace":"agent","name":"a.txt","mime_type":"text/plain","size":"5","sha256":"2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824","visibility":"private"}',
    ),
  );
});

it('puts a small file directly and completes the upload', async () => {
  const { service, puts } = cloud({
    'POST /v1/uploads': () => ({
      upload: { id: 'up_1', multipart: false },
      put: { url: 'https://cos/put', headers: { 'Content-Type': 'text/plain' } },
    }),
    'POST /v1/uploads/up_1/complete': () => json(`{"resource":${resource('res_2')}}`),
  });
  const progress: number[] = [];
  const attachment = await service.upload(new Blob(['hello']), {
    name: 'a.txt',
    mimeType: 'text/plain',
    onProgress: (value) => progress.push(value),
  });
  expect(attachment.resourceId).toBe('res_2');
  expect(puts).toEqual([{ url: 'https://cos/put', size: 5 }]);
  expect(progress.at(-1)).toBe(1);
});

it('resumes a multipart upload with only the missing parts', async () => {
  const { service, puts, calls } = cloud({
    'POST /v1/uploads': () =>
      json(
        '{"upload":{"id":"up_2","multipart":true,"part_size":"4","total_parts":3},"resumed":true}',
      ),
    'GET /v1/uploads/up_2': () => json('{"uploaded_parts":[{"part_number":1,"size":"4"}]}'),
    'POST /v1/uploads/up_2/parts': (body) => {
      const parts = (body as Record<string, number[]>)[resourceFields.partNumbers] ?? [];
      return json(
        `{"parts":[${parts.map((part) => `{"part_number":${part},"put":{"url":"https://cos/part/${part}"}}`).join(',')}]}`,
      );
    },
    'POST /v1/uploads/up_2/complete': () => json(`{"resource":${resource('res_3')}}`),
  });
  const attachment = await service.upload(new Blob(['0123456789']), {
    name: 'big.bin',
    mimeType: 'application/octet-stream',
  });
  expect(attachment).toMatchObject({ resourceId: 'res_3', size: 10 });
  expect(puts).toEqual([
    { url: 'https://cos/part/2', size: 4 },
    { url: 'https://cos/part/3', size: 2 },
  ]);
  expect(calls.find((call) => call.path.endsWith('/parts'))?.body).toEqual(
    json('{"part_numbers":[2,3]}'),
  );
});

it('signs download URLs and rejects unreadable replies', async () => {
  const { service } = cloud({
    'POST /v1/resources/batch-get': () => json(`{"resources":[${resource('res_1')}]}`),
    'POST /v1/uploads': () => ({ upload: { id: 7 } }),
  });
  const urls = await service.accessUrls(['res_1', 'res_gone', 'res_1']);
  expect([...urls]).toEqual([['res_1', 'https://cos/res_1']]);
  expect(await service.accessUrls([])).toEqual(new Map());
  await expect(
    service.upload(new Blob(['x']), { name: 'x', mimeType: 'text/plain' }),
  ).rejects.toBeInstanceOf(ResourceDataError);
});
