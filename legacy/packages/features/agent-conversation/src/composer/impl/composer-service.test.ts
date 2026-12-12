import { expect, it } from 'vitest';
import { defaultSettings } from '../../common/settings';
import { createHarness, deferred, settle } from '../../test-support/conversation-fixture.test';

const file = { fileId: 'file', name: 'fixture.png', mimeType: 'image/png', size: 5 };

it('uploads files and large text, imports local images and stores local paths', async () => {
  const harness = createHarness();
  const { composer, files, host } = harness;
  const uploaded = deferred<typeof file>();
  files.upload.mockReturnValueOnce(uploaded.promise).mockResolvedValue(file);
  files.importFile.mockResolvedValue(file);
  const image = new File(['image'], 'local.png', { type: 'image/png' });
  const doc = new File(['document'], 'local.txt', { type: 'text/plain' });
  const directory = new File([], 'repo', { type: 'application/x-directory' });
  host.getPathForFile.mockImplementation((value) => {
    if (value === image || value === doc || value === directory) {
      return `/home/${value.name}`;
    }
  });
  try {
    composer.addFiles('c1', [
      new File(['upload'], 'upload.png', { type: 'image/png' }),
      image,
      doc,
      directory,
    ]);
    const upload = files.upload.mock.calls[0]?.[1];
    upload?.onProgress?.(0.25);
    const state = composer.composer('c1');
    expect(composer.canSend('c1')).toBe(false);
    const pending = [...state.attachments.values()].find(({ status }) => status === 'uploading');
    expect(pending?.progress).toBe(0.25);
    if (pending) {
      composer.removeAttachment('c1', pending.key);
    }
    expect(upload?.signal?.aborted).toBe(true);
    uploaded.resolve(file);
    await settle();
    expect(files.importFile).toHaveBeenCalledWith('/home/local.png', expect.any(AbortSignal));
    expect([...state.paths.values()]).toEqual([
      { path: '/home/local.txt', kind: 'file' },
      { path: '/home/repo', kind: 'directory' },
    ]);
    expect(composer.foldPastedText('c1', '中'.repeat(11_000))).toBe(true);
    await settle();
    expect(files.upload.mock.calls.at(-1)?.[1].name).toBe('粘贴文本.txt');
    expect(composer.canSend('c1')).toBe(true);
    composer.move('c1', 'moved');
    expect(composer.composer('moved')).toBe(state);
    expect(composer.take('moved').content.files.map(({ name }) => name)).toEqual([
      'local.png',
      '粘贴文本.txt',
    ]);
    composer.release('moved');
    expect(composer.composer('moved')).not.toBe(state);
  } finally {
    harness.dispose();
  }
});

it('preserves dirty values through unrelated updates and rolls back a rejected permission change', async () => {
  const harness = createHarness();
  const { composer, data } = harness;
  try {
    const state = composer.composer('c1');
    composer.setSettings('c1', { model: 'chosen', reasoningEffort: 'high' });
    expect(composer.take('c1').sentSettings).toEqual({ model: 'chosen', reasoningEffort: 'high' });
    composer.receiveSettings('c1', { ...defaultSettings, model: 'other' });
    expect(state.settings.model).toBe('chosen');
    expect(state.dirty).toEqual({ model: 'chosen', reasoningEffort: 'high' });
    composer.receiveSettings('c1', { ...defaultSettings, model: 'chosen' });
    expect(state.dirty).toEqual({ reasoningEffort: 'high' });
    data.saveProviderPermission.mockRejectedValueOnce(new Error('Provider rejected mode'));
    const saving = composer.savePermission('c1', 'codex', 'auto', false);
    expect(state.settings.permissionMode).toBe('default');
    expect(state.savingPermission).toBe(true);
    await expect(saving).resolves.toBe(false);
    expect(data.saveProviderPermission).toHaveBeenCalledWith('codex', 'auto', 'c1');
    expect(state.settings.permissionMode).toBe('default');
    expect(state.settingsError?.message).toBe('Provider rejected mode');
    await expect(composer.savePermission('c1', 'codex', 'auto', false)).resolves.toBe(true);
    expect(state.settings.permissionMode).toBe('auto');
  } finally {
    harness.dispose();
  }
});

it('restores all short lines after a folded paste fails to upload', async () => {
  const harness = createHarness();
  const { composer, files } = harness;
  const clipboard = `${'甲\r\n'.repeat(1000)}末行`;
  const normalized = clipboard.replaceAll('\r\n', '\n');
  try {
    files.upload.mockRejectedValueOnce(new Error('remote upload refused'));
    composer.setText('c1', '原有说明');
    expect(composer.foldPastedText('c1', '短文本')).toBe(false);
    expect(composer.foldPastedText('c1', clipboard)).toBe(true);
    await settle();
    const draft = composer.composer('c1');
    const attachment = draft.attachmentList[0];
    if (!attachment) {
      throw new Error('expected a folded paste');
    }
    expect(attachment.status).toBe('error');
    expect(composer.canSend('c1')).toBe(false);
    await expect(composer.restorePastedText('c1', attachment.key)).resolves.toBe(true);
    expect(draft.text).toBe(`原有说明\n${normalized}`);
    expect(draft.attachmentList).toEqual([]);
    expect(composer.canSend('c1')).toBe(true);
  } finally {
    harness.dispose();
  }
});
