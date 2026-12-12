import { Disposable } from '@batonai/bedrock/dispose';
import type { IAgentMemoryDataService, MemoryEntry, MemoryTrashEntry } from '@batonai/data-service';
import { configMemory, timestamp } from './agent-config-data';

export function configMemoryAdapter(empty = false, beforeRead?: () => void) {
  const firstMemory = configMemory[0];
  if (!firstMemory) {
    throw new Error('Memory fixture is empty');
  }
  const entries = new Map((empty ? [] : configMemory).map((entry) => [entry.path, entry]));
  const trashEntries = new Map<string, MemoryEntry>(
    empty
      ? []
      : [
          [
            'old-review.md',
            { ...firstMemory, path: 'feedback/old-review.md', title: '旧审查偏好' },
          ],
        ],
  );
  const trash = new Map<string, MemoryTrashEntry>(
    empty
      ? []
      : [
          [
            'old-review.md',
            {
              trashPath: 'old-review.md',
              originalPath: 'feedback/old-review.md',
              title: '旧审查偏好',
              deletedAt: timestamp,
            },
          ],
        ],
  );
  const requireEntry = (path: string) => {
    const entry = entries.get(path);
    if (!entry) {
      throw new Error('Memory not found');
    }
    return entry;
  };
  class ConfigMemoryDataService extends Disposable implements IAgentMemoryDataService {
    static readonly deps = [] as const;
    declare readonly _serviceBrand: undefined;
    getMemoryIndex: IAgentMemoryDataService['getMemoryIndex'] = async () => {
      return {
        index:
          '# Memory\n\n' +
          [...entries.values()].map((entry) => `- [${entry.title}](${entry.path})`).join('\n'),
        root: '/Users/chovy/.batonai/agents/agt_9f2a8c1d4b/memory',
      };
    };
    listMemory: IAgentMemoryDataService['listMemory'] = async () => {
      return [...entries.values()].map((entry) => ({ ...entry, body: '', document: '' }));
    };
    readMemory: IAgentMemoryDataService['readMemory'] = async (_, path) => {
      beforeRead?.();
      return requireEntry(path);
    };
    searchMemory: IAgentMemoryDataService['searchMemory'] = async (_, query) => {
      return [...entries.values()]
        .filter((entry) => `${entry.title} ${entry.body}`.includes(query))
        .map(({ path, title, description }) => ({ path, title, snippet: description }));
    };
    writeMemory: IAgentMemoryDataService['writeMemory'] = async (_, input) => {
      const entry = { ...requireEntry(input.path), ...input };
      entries.set(entry.path, entry);
      return entry;
    };
    writeMemoryDocument: IAgentMemoryDataService['writeMemoryDocument'] = async (
      _,
      path,
      document,
    ) => {
      const entry = {
        ...requireEntry(path),
        document,
        size: new TextEncoder().encode(document).length,
        updatedAt: '2026-11-28T10:00:00Z',
      };
      entries.set(path, entry);
      return entry;
    };
    deleteMemory: IAgentMemoryDataService['deleteMemory'] = async (_, path) => {
      const entry = requireEntry(path);
      trashEntries.set(path, entry);
      trash.set(path, {
        trashPath: path,
        originalPath: path,
        title: entry.title,
        deletedAt: timestamp,
      });
      entries.delete(path);
    };
    listTrash: IAgentMemoryDataService['listTrash'] = async () => {
      return [...trash.values()];
    };
    readTrash: IAgentMemoryDataService['readTrash'] = async (_, path) => {
      const entry = trashEntries.get(path);
      if (!entry) {
        throw new Error('Trash not found');
      }
      return entry;
    };
    restoreMemory: IAgentMemoryDataService['restoreMemory'] = async (_, path) => {
      const entry = trashEntries.get(path);
      if (!entry) {
        throw new Error('Trash not found');
      }
      entries.set(entry.path, entry);
      trashEntries.delete(path);
      trash.delete(path);
      return entry;
    };
    clearMemory: IAgentMemoryDataService['clearMemory'] = async (id) => {
      for (const path of entries.keys()) {
        await this.deleteMemory(id, path);
      }
    };
  }
  return ConfigMemoryDataService;
}
