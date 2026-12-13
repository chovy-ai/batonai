import {
  ListDreamingRunsDataSchema,
  ListMemoryFilesDataSchema,
  ListMemoryStoresDataSchema,
  ReadMemoryFileDataSchema,
  RunDreamingDataSchema,
  UpdateMemorySettingsDataSchema,
} from '@batonai/proto/daemon/v1/memory';
import { create } from '@bufbuild/protobuf';
import { TimestampSchema } from '@bufbuild/protobuf/wkt';
import { describe, expect, it } from 'vitest';
import { MemoryDataError } from '../memory-data.interface';
import {
  listDreamingRunsSchema,
  listMemoryFilesSchema,
  listMemoryStoresSchema,
  mapMemoryData,
  memorySettingsEnvelopeSchema,
  readMemoryFileSchema,
  runDreamingSchema,
} from './memory-data-mapper';

const ts = create(TimestampSchema, { seconds: 1_760_000_000n, nanos: 0 });

describe('memory-data-mapper', () => {
  it('maps memory stores, files, file contents, settings and dreaming runs', () => {
    const stores = mapMemoryData(
      listMemoryStoresSchema,
      create(ListMemoryStoresDataSchema, {
        stores: [
          {
            ownerKind: 'user',
            ownerId: 'local',
            root: '/data/users/local/memory',
            fileCount: 3,
            totalBytes: 1024n,
            pendingNotes: 1,
            pendingMarks: 2,
            lastDreamingAt: ts,
            lastDreamingStatus: 'completed',
            lastDreamingError: '',
          },
        ],
      }),
    );
    expect(stores.stores).toHaveLength(1);
    expect(stores.stores[0]).toMatchObject({
      ownerKind: 'user',
      ownerId: 'local',
      fileCount: 3,
      totalBytes: 1024,
      pendingNotes: 1,
      pendingMarks: 2,
      lastDreamingStatus: 'completed',
    });

    const files = mapMemoryData(
      listMemoryFilesSchema,
      create(ListMemoryFilesDataSchema, {
        root: '/data/user/memory',
        files: [{ path: 'MEMORY.md', size: 120n, updatedAt: ts }],
      }),
    );
    expect(files.files[0]).toMatchObject({ path: 'MEMORY.md', size: 120 });

    const content = mapMemoryData(
      readMemoryFileSchema,
      create(ReadMemoryFileDataSchema, {
        file: {
          path: 'MEMORY.md',
          content: '# Memory',
          size: 8n,
          updatedAt: ts,
          binary: false,
        },
      }),
    );
    expect(content.file).toMatchObject({ path: 'MEMORY.md', content: '# Memory', binary: false });

    const settings = mapMemoryData(
      memorySettingsEnvelopeSchema,
      create(UpdateMemorySettingsDataSchema, {
        settings: {
          dreamingProvider: 'claude',
          dreamingModel: 'claude-opus-4-6',
          dreamingReasoningEffort: 'high',
          dreamingHour: 3,
        },
      }),
    );
    expect(settings.settings.dreamingHour).toBe(3);

    const history = mapMemoryData(
      listDreamingRunsSchema,
      create(ListDreamingRunsDataSchema, {
        lastCutoffAt: ts,
        runs: [
          {
            id: 'run-1',
            startedAt: ts,
            endedAt: ts,
            status: 'completed',
            notesProcessed: 2,
            marksProcessed: 1,
            sessionsExported: 3,
            provider: 'claude',
            model: 'claude-opus-4-6',
            error: '',
          },
        ],
      }),
    );
    expect(history.runs[0]?.id).toBe('run-1');

    const queued = mapMemoryData(
      runDreamingSchema,
      create(RunDreamingDataSchema, { queuedStores: 2 }),
    );
    expect(queued.queuedStores).toBe(2);
  });

  it('rejects invalid owner kinds or out-of-range dreaming hours with MemoryDataError', () => {
    expect(() =>
      mapMemoryData(listMemoryStoresSchema, {
        stores: [{ ownerKind: 'invalid', ownerId: 'x', root: '/x' }],
      }),
    ).toThrow(MemoryDataError);

    expect(() =>
      mapMemoryData(memorySettingsEnvelopeSchema, {
        settings: {
          dreamingProvider: '',
          dreamingModel: '',
          dreamingReasoningEffort: '',
          dreamingHour: 24,
        },
      }),
    ).toThrow(MemoryDataError);
  });
});
