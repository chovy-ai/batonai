import { expect, it } from 'vitest';
import { mapSessionDraftData } from './session-draft-data-mapper';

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
