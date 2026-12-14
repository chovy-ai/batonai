import {
  GetMemoryIndexDataSchema,
  ListMemoryDataSchema,
  ListTrashDataSchema,
  MemoryEntrySchema,
  SearchMemoryDataSchema,
} from '@batonai/proto/daemon/v1/agent-memory';
import { create } from '@bufbuild/protobuf';
import { timestampFromDate } from '@bufbuild/protobuf/wkt';
import { describe, expect, it } from 'vitest';
import { MemoryDataError } from '../contract/memory-data.interface';
import {
  mapMemoryEntryData,
  mapMemoryIndexData,
  mapMemoryListData,
  mapMemorySearchData,
  mapMemoryTrashListData,
} from './memory-data-mapper';

const ts = timestampFromDate(new Date('2026-12-13T10:00:00.000Z'));

describe('memory-data-mapper', () => {
  it('maps memory index, entries, search hits, and trash entries', () => {
    const index = mapMemoryIndexData(
      create(GetMemoryIndexDataSchema, { index: '# Memory\n', root: '/tmp/router/memory' }),
    );
    expect(index).toEqual({ index: '# Memory\n', root: '/tmp/router/memory' });

    const entryWire = create(MemoryEntrySchema, {
      path: 'prefs/style.md',
      title: 'Style',
      description: 'Code style notes',
      body: 'Prefer concise functions.',
      source: 'user',
      createdAt: ts,
      updatedAt: ts,
      document:
        '---\ntitle: Style\ndescription: Code style notes\n---\n\nPrefer concise functions.\n',
      size: 96n,
    });
    const list = mapMemoryListData(create(ListMemoryDataSchema, { entries: [entryWire] }));
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      path: 'prefs/style.md',
      title: 'Style',
      size: 96,
      updatedAt: '2026-12-13T10:00:00.000Z',
    });

    const hits = mapMemorySearchData(
      create(SearchMemoryDataSchema, {
        hits: [{ path: 'prefs/style.md', title: 'Style', snippet: 'concise functions' }],
      }),
    );
    expect(hits).toEqual([
      { path: 'prefs/style.md', title: 'Style', snippet: 'concise functions' },
    ]);

    const trash = mapMemoryTrashListData(
      create(ListTrashDataSchema, {
        entries: [
          {
            trashPath: '.trash/20261213-style.md',
            originalPath: 'prefs/style.md',
            title: 'Style',
            deletedAt: ts,
          },
        ],
      }),
    );
    expect(trash).toEqual([
      {
        trashPath: '.trash/20261213-style.md',
        originalPath: 'prefs/style.md',
        title: 'Style',
        deletedAt: '2026-12-13T10:00:00.000Z',
      },
    ]);
  });

  it('rejects missing payloads with MemoryDataError', () => {
    expect(() => mapMemoryIndexData(undefined)).toThrow(MemoryDataError);
    expect(() => mapMemoryListData(undefined)).toThrow(MemoryDataError);
    expect(() => mapMemoryEntryData(undefined)).toThrow(MemoryDataError);
    expect(() => mapMemorySearchData(undefined)).toThrow(MemoryDataError);
    expect(() => mapMemoryTrashListData(undefined)).toThrow(MemoryDataError);
  });
});
