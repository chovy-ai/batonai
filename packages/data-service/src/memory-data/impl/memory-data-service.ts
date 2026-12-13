import { Disposable } from '@batonai/bedrock/dispose';
import { IDaemonTransportService } from '@batonai/infra';
import { MemoryService } from '@batonai/proto/daemon/v1/memory';
import type {
  IMemoryDataService,
  MemoryOwnerKind,
  MemorySettings,
  MemoryStoreTarget,
} from '../memory-data.interface';
import {
  listDreamingRunsSchema,
  listMemoryFilesSchema,
  listMemoryStoresSchema,
  mapMemoryData,
  memorySettingsEnvelopeSchema,
  readMemoryFileSchema,
  runDreamingSchema,
} from './memory-data-mapper';

export class MemoryDataService extends Disposable implements IMemoryDataService {
  static readonly deps = [IDaemonTransportService] as const;
  declare readonly _serviceBrand: undefined;

  constructor(private readonly transport: IDaemonTransportService) {
    super();
  }

  async listStores(signal?: AbortSignal) {
    const client = await this.transport.createClient(MemoryService);
    return mapMemoryData(listMemoryStoresSchema, await client.listMemoryStores({}, { signal }))
      .stores;
  }

  async listFiles(ownerKind: MemoryOwnerKind, ownerId: string, signal?: AbortSignal) {
    const client = await this.transport.createClient(MemoryService);
    return mapMemoryData(
      listMemoryFilesSchema,
      await client.listMemoryFiles({ ownerKind, ownerId }, { signal }),
    );
  }

  async readFile(ownerKind: MemoryOwnerKind, ownerId: string, path: string, signal?: AbortSignal) {
    const client = await this.transport.createClient(MemoryService);
    return mapMemoryData(
      readMemoryFileSchema,
      await client.readMemoryFile({ ownerKind, ownerId, path }, { signal }),
    ).file;
  }

  async getSettings(signal?: AbortSignal) {
    const client = await this.transport.createClient(MemoryService);
    return mapMemoryData(
      memorySettingsEnvelopeSchema,
      await client.getMemorySettings({}, { signal }),
    ).settings;
  }

  async updateSettings(settings: MemorySettings) {
    const client = await this.transport.createClient(MemoryService);
    return mapMemoryData(
      memorySettingsEnvelopeSchema,
      await client.updateMemorySettings({ settings }),
    ).settings;
  }

  async listDreamingRuns(ownerKind: MemoryOwnerKind, ownerId: string, signal?: AbortSignal) {
    const client = await this.transport.createClient(MemoryService);
    return mapMemoryData(
      listDreamingRunsSchema,
      await client.listDreamingRuns({ ownerKind, ownerId }, { signal }),
    );
  }

  async runDreaming(target?: MemoryStoreTarget) {
    const client = await this.transport.createClient(MemoryService);
    return mapMemoryData(
      runDreamingSchema,
      await client.runDreaming({
        ownerKind: target?.ownerKind ?? '',
        ownerId: target?.ownerId ?? '',
      }),
    ).queuedStores;
  }
}
