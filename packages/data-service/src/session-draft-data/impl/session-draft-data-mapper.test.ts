import { expect, it } from 'vitest';
import { mapSessionDraftData } from './session-draft-data-mapper';
import { SessionDraftDataService } from './session-draft-data-service';

it('preserves caller extensions and the complete original queue draft', () => {
  const original = { text: 'draft', files: [], paths: [], extra: { references: ['session'] } };
  const value = {
    ...original,
    text: 'edit',
    queueEdit: {
      submissionId: 'queued',
      revision: 2,
      original,
      item: {
        text: 'before',
        files: [],
        paths: [],
        mentions: [{ kind: 'agent', id: 'reviewer', name: 'Reviewer' }],
      },
    },
  };
  expect(mapSessionDraftData(value)).toEqual(value);
  expect(() => mapSessionDraftData({ ...value, files: [{ fileId: 'broken' }] })).toThrow();
});

it('stages a legacy editor and keeps newer input when acknowledging its send', () => {
  const key = 'agent-session:fixture';
  const editor = { text: 'original', files: [], paths: [] };
  const storage = new Map([[`session-input:v1:${key}`, JSON.stringify(editor)]]);
  const drafts = new SessionDraftDataService({
    _serviceBrand: undefined,
    read: (id) => storage.get(id) ?? null,
    write: (id, value) => storage.set(id, value),
    remove: (id) => storage.delete(id),
  });
  try {
    expect(drafts.read(key)).toEqual(editor);
    const pending = [{ requestId: 'request', item: editor, submitOnly: true }];
    drafts.writeOutbox(key, pending, true);
    expect(drafts.read(key)).toBeUndefined();
    expect(drafts.readOutbox(key)).toEqual(pending);
    const nextDraft = { ...editor, text: 'newer input' };
    drafts.save(key, nextDraft);
    expect(drafts.readOutbox(key)).toEqual(pending);
    drafts.writeOutbox(key, []);
    expect(drafts.read(key)).toEqual(nextDraft);
  } finally {
    drafts.dispose();
  }
});
