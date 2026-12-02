import type { IFileDataService } from '@batonai/data-service';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionAttachmentManager } from './session-attachment-manager';

let manager: SessionAttachmentManager;
const readFile = vi.fn<IFileDataService['readFile']>();
beforeEach(() => {
  readFile.mockReset();
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:preview-${Math.random()}`);
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  manager = new SessionAttachmentManager({ readFile } as unknown as IFileDataService);
});
afterEach(() => {
  manager.dispose();
  vi.restoreAllMocks();
});

describe('mounted attachment previews', () => {
  it('shares a request and URL until the final visible consumer releases it', async () => {
    readFile.mockResolvedValue(new Blob(['clip'], { type: 'video/mp4' }));
    const first = manager.hold('clip');
    const second = manager.hold('clip');
    await vi.waitFor(() => expect(manager.preview('clip')?.status).toBe('ready'));
    expect(readFile).toHaveBeenCalledTimes(1);
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    first.dispose();
    first.dispose();
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    second.dispose();
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(manager.preview('clip')).toBeUndefined();
  });

  it('does not create a URL when a read finishes after its preview unmounts', async () => {
    let finish: (blob: Blob) => void = () => undefined;
    readFile.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const hold = manager.hold('late');
    hold.dispose();
    finish(new Blob(['clip'], { type: 'video/mp4' }));
    await vi.waitFor(() => expect(manager.get('late')?.status).toBe('ready'));
    expect(manager.preview('late')).toBeUndefined();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it('keeps visible previews available when the five-file browse cache evicts their blob', async () => {
    readFile.mockResolvedValue(new Blob(['clip'], { type: 'video/mp4' }));
    const hold = manager.hold('visible');
    await vi.waitFor(() => expect(manager.preview('visible')?.status).toBe('ready'));
    for (let index = 0; index < 7; index++) {
      await manager.load(`file-${index}`, false);
    }
    expect(manager.get('visible')).toBeUndefined();
    expect(manager.preview('visible')?.status).toBe('ready');
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    hold.dispose();
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1);
  });

  it('surfaces read failures and lets the existing reload command recover a mounted preview', async () => {
    readFile
      .mockRejectedValueOnce(new Error('read failed'))
      .mockResolvedValueOnce(new Blob(['first line\nsecond line'], { type: 'text/plain' }));
    const hold = manager.hold('paste');
    await vi.waitFor(() => expect(manager.preview('paste')?.status).toBe('error'));
    await manager.load('paste', true);
    await vi.waitFor(() => expect(manager.preview('paste')?.status).toBe('ready'));
    expect(manager.preview('paste')).toMatchObject({
      status: 'ready',
      value: { text: 'first line\nsecond line' },
    });
    hold.dispose();
  });

  it('previews structured text by content type and leaves binary data downloadable', async () => {
    readFile
      .mockResolvedValueOnce(new Blob(['{"a":1}'], { type: 'application/json; charset=utf-8' }))
      .mockResolvedValueOnce(
        new Blob([new Uint8Array([0, 255])], {
          type: 'application/octet-stream',
        }),
      );
    const json = manager.hold('json');
    const binary = manager.hold('binary');
    await vi.waitFor(() => {
      expect(manager.preview('json')).toMatchObject({
        status: 'ready',
        value: { text: '{"a":1}' },
      });
      expect(manager.preview('binary')).toMatchObject({
        status: 'ready',
        value: { text: undefined },
      });
    });
    json.dispose();
    binary.dispose();
  });

  it('ignores stale text decoding after a newer reload and releases URLs on dispose', async () => {
    let finishText: (text: string) => void = () => undefined;
    const slow = new Blob(['old'], { type: 'text/plain' });
    vi.spyOn(slow, 'slice').mockReturnValue({
      text: () =>
        new Promise((resolve) => {
          finishText = resolve;
        }),
    } as unknown as Blob);
    readFile
      .mockResolvedValueOnce(slow)
      .mockResolvedValueOnce(new Blob(['new'], { type: 'text/plain' }));
    manager.hold('paste');
    await vi.waitFor(() => expect(manager.get('paste')?.status).toBe('ready'));
    await manager.load('paste', true);
    await vi.waitFor(() => expect(manager.preview('paste')?.status).toBe('ready'));
    finishText('old');
    await Promise.resolve();
    expect(manager.preview('paste')).toMatchObject({ status: 'ready', value: { text: 'new' } });
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    manager.dispose();
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1);
  });
});
