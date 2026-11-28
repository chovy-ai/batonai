import type { FileRef } from '@batonai/data-service';
import { expect, it, vi } from 'vitest';
import { FakeFileDataService, flushMicrotasks } from '../../test-support/task-board-fixture.test';
import { IssueCreateFilesManager } from './issue-create-files-manager';

it('retains successful context when another upload fails and permits a retry', async () => {
  const data = new FakeFileDataService();
  const upload = vi.spyOn(data, 'upload').mockRejectedValueOnce(new Error('Upload failed'));
  const manager = new IssueCreateFilesManager(data);
  const file = new File(['context'], 'context.md');
  manager.add([file, new File(['code'], 'main.go', { type: 'text/plain' })]);
  expect(manager.model.pendingCount).toBe(2);
  await flushMicrotasks();
  expect(manager.model.pendingCount).toBe(0);
  expect(manager.model.files.map((item) => item.name)).toEqual(['main.go']);
  expect(manager.model.error?.message).toBe('Upload failed');
  expect(upload.mock.calls[0]?.[1].mimeType).toBe('application/octet-stream');
  manager.add([file]);
  await flushMicrotasks();
  expect(manager.model.error).toBeUndefined();
  expect(manager.model.files.map((item) => item.name)).toEqual(['main.go', 'context.md']);
  const first = manager.model.files[0];
  if (!first) {
    throw new Error('Expected an uploaded file');
  }
  manager.remove(first.fileId);
  expect(manager.model.files.map((item) => item.name)).toEqual(['context.md']);
  manager.dispose();
});

it.each(['clear', 'dispose'] as const)(
  '%s aborts uploads and ignores a late server response',
  async (action) => {
    const data = new FakeFileDataService();
    let finish: (file: FileRef) => void = () => {};
    const upload = vi.spyOn(data, 'upload').mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const manager = new IssueCreateFilesManager(data);
    manager.add([new File(['image'], 'image.png', { type: 'image/png' })]);
    const signal = upload.mock.calls[0]?.[1].signal;
    manager[action]();
    expect(signal?.aborted).toBe(true);
    finish({ fileId: 'late', name: 'image.png', mimeType: 'image/png', size: 5 });
    await flushMicrotasks();
    expect(manager.model.files).toEqual([]);
    expect(manager.model.pendingCount).toBe(0);
    expect(manager.model.error).toBeUndefined();
    if (action === 'clear') {
      manager.dispose();
    }
  },
);
