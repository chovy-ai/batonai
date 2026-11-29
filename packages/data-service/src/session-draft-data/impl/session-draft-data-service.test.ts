import { expect, it, vi } from 'vitest';
import type { SessionComposerDraft } from '../session-draft-data.interface';
import { SessionDraftDataService } from './session-draft-data-service';

it('isolates session drafts and preserves prior input when saving fails', () => {
  const values = new Map<string, string>();
  const write = vi.fn((key: string, value: string) => {
    values.set(key, value);
  });
  const service = new SessionDraftDataService({
    _serviceBrand: undefined,
    read: (key) => values.get(key) ?? null,
    write,
    remove: (key) => {
      values.delete(key);
    },
  });
  const draft = { text: 'unfinished', files: [], paths: [] };
  service.save('agent-session:one', draft);
  service.save('delegation:one', { ...draft, text: 'child' });
  write.mockImplementationOnce(() => {
    throw new Error('storage full');
  });
  expect(() => service.save('agent-session:one', { ...draft, text: '' })).toThrow('storage full');
  expect(service.read('agent-session:one')).toEqual(draft);
  expect(service.read('delegation:one')?.text).toBe('child');
  service.remove('agent-session:one');
  expect(service.read('agent-session:one')).toBeUndefined();
  service.dispose();
});

it('retains mention identities across draft reload and nested queue edits', () => {
  const values = new Map<string, string>();
  const storage = {
    _serviceBrand: undefined,
    read: (key: string) => values.get(key) ?? null,
    write: (key: string, value: string) => {
      values.set(key, value);
    },
    remove: (key: string) => {
      values.delete(key);
    },
  };
  const original: SessionComposerDraft = {
    text: '@Reviewer check this',
    files: [],
    paths: [],
    mentions: [{ kind: 'agent', id: 'reviewer-id', name: 'Reviewer' }],
  };
  const draft: SessionComposerDraft = {
    ...original,
    queueEdit: {
      submissionId: 'queued',
      revision: 2,
      original,
      item: { ...original, files: [], paths: [] },
    },
  };
  const first = new SessionDraftDataService(storage);
  first.save('agent-session:chat', draft);
  first.dispose();
  const reopened = new SessionDraftDataService(storage);
  expect(reopened.read('agent-session:chat')).toEqual(draft);
  expect(() =>
    reopened.save('agent-session:chat', {
      ...draft,
      mentions: [{ kind: 'agent', id: 1, name: 'Reviewer' }],
    } as unknown as SessionComposerDraft),
  ).toThrow();
  expect(reopened.read('agent-session:chat')).toEqual(draft);
  reopened.dispose();
});
