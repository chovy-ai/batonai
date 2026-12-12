import type { MemoryEntry } from '@batonai/data-service';
import { StatusCode } from '@batonai/infra';
import { runInAction } from 'mobx';
import { expect, it } from 'vitest';
import { AgentMemoryModel } from './agent-memory-model';

it('derives recent previews and sums stored file sizes when list entries omit their documents', () => {
  const model = new AgentMemoryModel();
  const entry = (path: string, size: number, updatedAt: string): MemoryEntry => ({
    path,
    document: '',
    size,
    updatedAt,
    title: path,
    description: '',
    body: '',
    source: '',
    createdAt: updatedAt,
  });
  const old = entry('feedback/old.md', 6, '2026-11-26T10:00:00Z');
  const recent = entry('project/new.md', 3, '2026-11-28T10:00:00Z');
  runInAction(() => {
    model.entries = [old, recent];
  });
  expect(model.recentEntries).toEqual([recent, old]);
  expect(model.entries).toEqual([old, recent]);
  expect(model.totalBytes).toBe(9);
  expect(model.categories.get('feedback')).toEqual([old]);
});

it('distinguishes rejected document content from a transport failure', () => {
  const model = new AgentMemoryModel();
  runInAction(() => {
    model.selectionLoad.error = { code: StatusCode.invalidMemory, message: 'invalid document' };
  });
  expect(model.invalidDocument).toBe(true);
  runInAction(() => {
    model.selectionLoad.error = { code: StatusCode.unavailable, message: 'offline' };
  });
  expect(model.invalidDocument).toBe(false);
});
