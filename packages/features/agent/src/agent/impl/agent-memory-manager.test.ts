import { DaemonRequestError, StatusCode } from '@batonai/infra';
import { expect, it, vi } from 'vitest';
import { agent, createHarness, memory, version } from '../../test-support/agent-fixture.test';

it('loads memory and trash, keeps a conflicted edit, reloads or overwrites, and refreshes after delete, restore and clear', async () => {
  const h = createHarness();
  const { feature } = h;
  const id = agent.agentId;
  const selection = { kind: 'entry', path: memory.path } as const;
  const trashPath = '.trash/review.md';
  const document = memory.document.replace('Body', 'Local edit');
  const next = {
    ...memory,
    document: memory.document.replace('Body', 'Daemon edit'),
    updatedAt: '2026-11-22T10:00:01Z',
  };
  const conflict = new DaemonRequestError(StatusCode.memoryConflict, 'conflict', 'trace');
  try {
    await feature.refreshList('agents');
    const hold = h.holds.add(feature.openMemory(id));
    await vi.waitFor(() => expect(feature.memory(id)?.status).toBe('ready'));
    const model = feature.memory(id);
    expect(model?.index?.root).toBe('/tmp/memory');
    expect(model?.categories.get('feedback')).toEqual([memory]);
    await feature.selectMemory(id, selection);
    expect(model?.baseUpdatedAt).toBe(version);
    feature.setMemoryDocument(id, document);
    h.memoryData.writeMemoryDocument.mockRejectedValueOnce(conflict);
    await expect(feature.saveMemory(id)).rejects.toBe(conflict);
    expect(h.memoryData.writeMemoryDocument).toHaveBeenLastCalledWith(
      id,
      memory.path,
      document,
      version,
    );
    expect(model).toMatchObject({ conflict: true, dirty: true, document });
    expect(model?.selectionLoad.error?.message).toBe('这条记忆已被智能体更新');

    h.memoryData.readMemory.mockRejectedValueOnce(
      new DaemonRequestError(StatusCode.unavailable, 'unavailable'),
    );
    await feature.reloadMemory(id);
    expect(model).toMatchObject({ conflict: true, dirty: true, document });
    h.memoryData.readMemory.mockResolvedValue(next);
    await feature.reloadMemory(id);
    expect(model).toMatchObject({
      conflict: false,
      dirty: false,
      document: next.document,
      baseUpdatedAt: next.updatedAt,
    });
    feature.setMemoryDocument(id, document);
    h.memoryData.writeMemoryDocument.mockRejectedValueOnce(conflict);
    await expect(feature.saveMemory(id)).rejects.toBe(conflict);
    await feature.saveMemory(id, true);
    expect(h.memoryData.writeMemoryDocument).toHaveBeenLastCalledWith(
      id,
      memory.path,
      document,
      undefined,
    );
    expect(model).toMatchObject({ conflict: false, dirty: false, document });

    h.memoryData.listMemory.mockResolvedValueOnce([]);
    h.memoryData.listTrash.mockResolvedValueOnce([
      { trashPath, originalPath: memory.path, title: memory.title, deletedAt: version },
    ]);
    await feature.deleteMemory(id, memory.path);
    expect(model?.selected.kind).toBe('index');
    expect(model?.entries).toEqual([]);
    expect(model?.trash[0]?.trashPath).toBe(trashPath);
    await feature.selectMemory(id, { kind: 'trash', trashPath });
    expect(model?.document).toBe(memory.document);
    feature.setMemoryDocument(id, 'cannot edit trash');
    expect(model?.dirty).toBe(false);
    await feature.restoreMemory(id, trashPath);
    expect(h.memoryData.restoreMemory).toHaveBeenCalledWith(id, trashPath);
    expect(model?.selected).toEqual(selection);
    expect(model?.entries).toEqual([memory]);
    h.memoryData.listMemory.mockResolvedValueOnce([]);
    await feature.clearMemory(id);
    expect(h.memoryData.clearMemory).toHaveBeenCalledWith(id);
    expect(model?.entries).toEqual([]);

    h.holds.delete(hold);
    h.holds.add(feature.openMemory(id));
    await vi.waitFor(() => expect(feature.memory(id)?.entries).toEqual([memory]));
  } finally {
    h.dispose();
  }
});

it('ignores stale memory reads and search results after selecting different input', async () => {
  const h = createHarness();
  const { feature } = h;
  const id = agent.agentId;
  try {
    h.holds.add(feature.openMemory(id));
    let resolve: (value: typeof memory) => void = () => {};
    h.memoryData.readMemory.mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    const stale = feature.selectMemory(id, { kind: 'entry', path: memory.path });
    await feature.selectMemory(id, { kind: 'index' });
    resolve(memory);
    await stale;
    expect(feature.memory(id)?.document).toBe('');

    let hit: (value: { path: string; title: string; snippet: string }[]) => void = () => {};
    h.memoryData.searchMemory.mockImplementationOnce(
      () =>
        new Promise((done) => {
          hit = done;
        }),
    );
    const slow = feature.searchMemory(id, 'old');
    await feature.searchMemory(id, 'new');
    hit([{ path: memory.path, title: 'Old', snippet: 'old search' }]);
    await slow;
    expect(feature.memory(id)).toMatchObject({ query: 'new', hits: [] });
  } finally {
    h.dispose();
  }
});
