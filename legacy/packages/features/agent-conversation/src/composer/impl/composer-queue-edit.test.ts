import { getService } from '@batonai/bedrock/di';
import { type ConversationDraftRecord, IConversationDraftDataService } from '@batonai/data-service';
import { expect, it, vi } from 'vitest';
import { createHarness, deferred, settle } from '../../test-support/conversation-fixture.test';

const queued = { text: 'Queued text', files: [], paths: [], model: 'queued-model' };

it('restores the original text, references, quote, attachments and settings after reload and cancel', () => {
  const stored = new Map<string, ConversationDraftRecord>();
  const h = createHarness([], stored);
  const { composer } = h;
  try {
    composer.restore(
      'c1',
      {
        text: 'See @Earlier',
        files: [{ fileId: 'f1', name: 'notes.txt', size: 8, mimeType: 'text/plain' }],
        paths: [{ path: '/repo/readme.md', kind: 'file' }],
        references: [{ kind: 'session', id: 'earlier', label: 'Earlier', offset: 4 }],
      },
      'Quoted text',
    );
    composer.setSettings('c1', { model: 'original-model' });
    const original = stored.get('c1')?.editor;
    expect(composer.beginQueueEdit('c1', 's2', 4, queued)).toBe(true);
    composer.setText('c1', 'Edited but not sent');
    composer.release('c1');
    expect(composer.composer('c1')).toMatchObject({
      text: 'Edited but not sent',
      queueEdit: { submissionId: 's2', revision: 4 },
    });
    expect(composer.cancelQueueEdit('c1')).toBe(true);
    expect(stored.get('c1')?.editor).toEqual(original);
    expect(composer.composer('c1').settings.model).toBe('original-model');
  } finally {
    h.dispose();
  }
});

it('keeps the current draft when backup storage fails and retains a saved edit until restoration succeeds', () => {
  const h = createHarness();
  const { composer } = h;
  const drafts = getService(h.container, IConversationDraftDataService);
  const save = vi.spyOn(drafts, 'saveEditor');
  const fail = () => {
    throw new Error('disk full');
  };
  try {
    composer.setText('c1', 'Original draft');
    save.mockImplementationOnce(fail);
    expect(composer.beginQueueEdit('c1', 's2', 4, queued)).toBe(false);
    expect(composer.composer('c1').text).toBe('Original draft');
    expect(composer.beginQueueEdit('c1', 's2', 4, queued)).toBe(true);
    expect(composer.prepareQueueEdit('c1')?.submissionId).toBe('s2');
    expect(composer.cancelQueueEdit('c1')).toBe(false);
    save.mockImplementation(fail);
    composer.finishQueueEdit('c1', true);
    expect(composer.composer('c1')).toMatchObject({
      text: queued.text,
      queueEdit: { saved: true },
      draftError: { message: 'disk full' },
    });
    expect(composer.canSend('c1')).toBe(false);
    save.mockRestore();
    expect(composer.cancelQueueEdit('c1')).toBe(true);
    expect(composer.composer('c1').text).toBe('Original draft');
  } finally {
    h.dispose();
  }
});

it('blocks switching a draft with unfinished uploads and aborts edit uploads when cancelled', async () => {
  const h = createHarness();
  const upload = deferred<{ fileId: string; name: string; size: number; mimeType: string }>();
  h.files.upload.mockReturnValue(upload.promise);
  try {
    h.composer.addFiles('c1', [new File(['a'], 'a.txt', { type: 'text/plain' })]);
    expect(h.composer.beginQueueEdit('c1', 's2', 4, queued)).toBe(false);
    const attachment = h.composer.composer('c1').attachmentList[0];
    if (!attachment) {
      throw new Error('missing upload');
    }
    h.composer.removeAttachment('c1', attachment.key);
    expect(h.composer.beginQueueEdit('c1', 's2', 4, queued)).toBe(true);
    h.composer.addFiles('c1', [new File(['b'], 'b.txt', { type: 'text/plain' })]);
    const signal = h.files.upload.mock.calls.at(-1)?.[1]?.signal;
    expect(h.composer.cancelQueueEdit('c1')).toBe(true);
    expect(signal?.aborted).toBe(true);
    upload.resolve({ fileId: 'uploaded', name: 'a.txt', size: 1, mimeType: 'text/plain' });
    await settle();
    expect(h.composer.composer('c1').attachmentList).toEqual([]);
  } finally {
    h.dispose();
  }
});
