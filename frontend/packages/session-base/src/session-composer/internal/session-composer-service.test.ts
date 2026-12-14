import type { IResourceDataService } from '@batonai/data-service';
import { describe, expect, it, vi } from 'vitest';
import type { ComposerDraftState, ComposerTarget } from '../contract/session-composer.interface';
import { SessionComposerService } from './session-composer-service';

function resources(upload: IResourceDataService['upload']): IResourceDataService {
  return { _serviceBrand: undefined, available: true, upload, accessUrls: vi.fn() };
}

const pasted = { resourceId: 'res-1', name: 'pasted.txt', mimeType: 'text/plain', size: 3 };

describe('SessionComposerService', () => {
  it('restores, saves and clears the draft of a composer without a session', async () => {
    const saved: ComposerDraftState[] = [];
    const target: ComposerTarget = {
      send: vi.fn().mockResolvedValue(undefined),
      readDraft: () => ({ text: 'Restored', attachments: [], pastedResourceIds: [] }),
      saveDraft: (draft) => saved.push(draft),
      clearDraft: vi.fn(),
    };
    const service = new SessionComposerService(resources(vi.fn().mockResolvedValue(pasted)));
    service.open('draft:1', target);
    const model = service.composer('draft:1');
    expect(model?.draftText).toBe('Restored');

    service.setDraftText('draft:1', 'Hello');
    service.setQuote('draft:1', 'Earlier answer');
    await service.addPastedText('draft:1', 'abc');
    expect(saved.at(-1)).toMatchObject({
      text: 'Hello',
      quote: 'Earlier answer',
      attachments: [pasted],
      pastedResourceIds: ['res-1'],
    });

    // Without steer the target only sends.
    await service.steer('draft:1');
    expect(target.send).toHaveBeenCalledWith({
      input: { text: '> Earlier answer\n\nHello', attachments: [pasted] },
      citations: [],
      displayText: 'Hello',
    });
    expect(target.clearDraft).toHaveBeenCalledOnce();
    expect(model?.draftText).toBe('');
    expect(model?.attachments).toEqual([]);
    expect(model?.isSending).toBe(false);
    service.dispose();
  });

  it('keeps the draft when sending fails and replaces an edited queued submission', async () => {
    const saveDraft = vi.fn();
    const target: ComposerTarget = {
      send: vi.fn().mockRejectedValue(new Error('offline')),
      replaceQueued: vi.fn().mockResolvedValue(undefined),
      saveDraft,
    };
    const service = new SessionComposerService(resources(vi.fn()));
    service.open('c1', target);
    const model = service.composer('c1');

    service.setDraftText('c1', 'Unsent');
    await expect(service.send('c1')).rejects.toThrow('offline');
    expect(model?.draftText).toBe('Unsent');
    expect(model?.isSending).toBe(false);

    saveDraft.mockClear();
    service.startEdit('c1', 'sub-1', { text: 'Queued', attachments: [] });
    service.setDraftText('c1', 'Queued, edited');
    expect(saveDraft).not.toHaveBeenCalled();
    await service.send('c1');
    expect(target.replaceQueued).toHaveBeenCalledWith('sub-1', {
      text: 'Queued, edited',
      attachments: [],
    });
    expect(target.send).toHaveBeenCalledOnce();
    expect(model?.editingSubmissionId).toBeUndefined();
    expect(model?.draftText).toBe('Unsent');
    service.dispose();
  });

  it('reports a failed upload and uploads again on retry', async () => {
    const upload = vi
      .fn<IResourceDataService['upload']>()
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce({
        resourceId: 'res-2',
        name: 'a.txt',
        mimeType: 'text/plain',
        size: 1,
      });
    const service = new SessionComposerService(resources(upload));
    service.open('c1', { send: vi.fn() });
    const model = service.composer('c1');

    const file = new File(['a'], 'a.txt', { type: 'text/plain' });
    expect(await service.addFile('c1', file)).toBeUndefined();
    const failed = model?.pendingUploads[0];
    expect(failed).toMatchObject({ name: 'a.txt', progress: 1, error: 'network' });

    expect(await service.retryUpload('c1', failed?.id ?? '')).toMatchObject({
      resourceId: 'res-2',
    });
    expect(model?.pendingUploads).toEqual([]);
    expect(model?.attachments.map((item) => item.resourceId)).toEqual(['res-2']);
    service.dispose();
  });
});
