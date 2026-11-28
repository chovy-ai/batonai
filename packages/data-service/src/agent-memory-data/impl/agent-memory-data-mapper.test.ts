import { readFileSync } from 'node:fs';
import { ReadMemoryResponseSchema } from '@batonai/proto/daemon/v1/agent-memory';
import { fromJsonString } from '@bufbuild/protobuf';
import { expect, it } from 'vitest';
import { encodeTimestamp } from '../../common/agent-response';
import { AgentMemoryDataError } from '../agent-memory-data.interface';
import {
  mapMemoryData,
  memoryDocumentSchema,
  memoryIndexSchema,
  memoryListSchema,
  memoryTrashSchema,
} from './agent-memory-data-mapper';

it('preserves document text and the exact timestamp used as its version', () => {
  const json = readFileSync(
    new URL('../../../../../samples/agent/read-memory-response.json', import.meta.url),
    'utf8',
  );
  const { data } = fromJsonString(ReadMemoryResponseSchema, json);
  const { entry } = mapMemoryData(memoryDocumentSchema, data);
  expect(entry).toMatchObject({
    path: 'feedback/review.md',
    updatedAt: '2026-11-22T12:01:00.123456789Z',
    document: '---\ntitle: 评审\ndescription: 评审变更的偏好\n---\n检查行为变更。\n',
  });
  expect(encodeTimestamp(entry.updatedAt)).toEqual(data?.entry?.updatedAt);
  const summary = { ...data?.entry, document: '', size: 256n };
  expect(mapMemoryData(memoryListSchema, { entries: [summary] }).entries[0]?.size).toBe(256);
  expect(() => mapMemoryData(memoryListSchema, { entries: [{ ...summary, size: -1n }] })).toThrow(
    AgentMemoryDataError,
  );
  expect(mapMemoryData(memoryListSchema, { entries: [summary] }).entries[0]?.document).toBe('');
  expect(() => mapMemoryData(memoryDocumentSchema, { entry: summary })).toThrow(
    AgentMemoryDataError,
  );
  expect(mapMemoryData(memoryIndexSchema, { index: '', root: '/tmp/memory' }).root).toBe(
    '/tmp/memory',
  );
  expect(
    mapMemoryData(memoryTrashSchema, {
      entries: [
        {
          trashPath: '.trash/review.md',
          originalPath: entry.path,
          title: entry.title,
          deletedAt: data?.entry?.updatedAt,
        },
      ],
    }).entries[0]?.deletedAt,
  ).toBe(entry.updatedAt);
});
