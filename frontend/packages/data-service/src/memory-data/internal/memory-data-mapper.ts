import type {
  GetMemoryIndexData,
  ListMemoryData,
  ListTrashData,
  SearchMemoryData,
  MemoryEntry as WireMemoryEntry,
  MemoryHit as WireMemoryHit,
  MemoryTrashEntry as WireMemoryTrashEntry,
} from '@batonai/proto/daemon/v1/agent-memory';
import { type Timestamp, timestampDate, timestampFromDate } from '@bufbuild/protobuf/wkt';
import { sequence } from '../../common/daemon-response';
import {
  MemoryDataError,
  type MemoryEntry,
  type MemoryHit,
  type MemoryIndex,
  type MemoryTrashEntry,
} from '../contract/memory-data.interface';

function optionalTimestamp(value: Timestamp | undefined): string | undefined {
  return value ? timestampDate(value).toISOString() : undefined;
}

export function encodeOptionalTimestamp(iso: string | undefined): Timestamp | undefined {
  if (!iso) {
    return undefined;
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return undefined;
  }
  return timestampFromDate(date);
}

export function mapMemoryEntry(wire: WireMemoryEntry | undefined): MemoryEntry {
  if (!wire?.path) {
    throw new MemoryDataError();
  }
  return {
    path: wire.path,
    title: wire.title,
    description: wire.description,
    body: wire.body,
    source: wire.source,
    createdAt: optionalTimestamp(wire.createdAt),
    updatedAt: optionalTimestamp(wire.updatedAt),
    document: wire.document,
    size: sequence(wire.size),
  };
}

export function mapMemoryIndexData(wire: GetMemoryIndexData | undefined): MemoryIndex {
  if (!wire) {
    throw new MemoryDataError();
  }
  return {
    index: wire.index,
    root: wire.root,
  };
}

export function mapMemoryListData(wire: ListMemoryData | undefined): MemoryEntry[] {
  if (!wire) {
    throw new MemoryDataError();
  }
  return wire.entries.map(mapMemoryEntry);
}

export function mapMemoryEntryData(
  wire: { readonly entry?: WireMemoryEntry } | undefined,
): MemoryEntry {
  if (!wire?.entry) {
    throw new MemoryDataError();
  }
  return mapMemoryEntry(wire.entry);
}

export function mapMemorySearchData(wire: SearchMemoryData | undefined): MemoryHit[] {
  if (!wire) {
    throw new MemoryDataError();
  }
  return wire.hits.map((hit: WireMemoryHit) => ({
    path: hit.path,
    title: hit.title,
    snippet: hit.snippet,
  }));
}

export function mapMemoryTrashListData(wire: ListTrashData | undefined): MemoryTrashEntry[] {
  if (!wire) {
    throw new MemoryDataError();
  }
  return wire.entries.map((entry: WireMemoryTrashEntry) => ({
    trashPath: entry.trashPath,
    originalPath: entry.originalPath,
    title: entry.title,
    deletedAt: optionalTimestamp(entry.deletedAt),
  }));
}
