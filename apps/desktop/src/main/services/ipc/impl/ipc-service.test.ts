import { afterEach, expect, it, vi } from 'vitest';
import { openDirectoryInEditorChannel } from '../../../../ipc-channels';
import type { IDaemonProcessService } from '../../daemon-process/daemon-process.interface';
import type { IDesktopEnvironmentService } from '../../desktop-environment/desktop-environment.interface';
import type { IWebPreviewService } from '../../web-preview/web-preview.interface';
import { IpcService } from './ipc-service';

const fixture = vi.hoisted(() => ({
  handlers: new Map<string, (event: unknown, ...args: unknown[]) => unknown>(),
  validate: vi.fn().mockResolvedValue('cursor://file/worktrees/issue/'),
  open: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('electron', () => ({
  BrowserWindow: {},
  dialog: {},
  ipcMain: {
    handle: (channel: string, handler: (event: unknown, ...args: unknown[]) => unknown) =>
      fixture.handlers.set(channel, handler),
    removeHandler: (channel: string) => fixture.handlers.delete(channel),
  },
  shell: { openExternal: fixture.open },
}));
vi.mock('./directory-editor-url', () => ({ directoryEditorUrl: fixture.validate }));
afterEach(() => {
  fixture.handlers.clear();
  vi.clearAllMocks();
});

it('only lets the trusted main frame launch a validated directory and removes its handler', async () => {
  const service = new IpcService(
    { allowedOrigin: 'app://batonai' } as IDesktopEnvironmentService,
    {} as IDaemonProcessService,
    {} as IWebPreviewService,
  );
  service.register();
  const open = fixture.handlers.get(openDirectoryInEditorChannel);
  expect(open).toBeDefined();
  const main = { url: 'app://batonai/index.html' };
  const sender = { mainFrame: main };
  for (const senderFrame of [undefined, { url: 'https://example.com' }, { ...main }]) {
    await expect(open?.({ sender, senderFrame }, '/worktrees/issue')).rejects.toThrow('Untrusted');
  }
  expect(fixture.validate).not.toHaveBeenCalled();
  await open?.({ sender, senderFrame: main }, '/worktrees/issue');
  expect(fixture.validate).toHaveBeenCalledWith('/worktrees/issue');
  expect(fixture.open).toHaveBeenCalledWith('cursor://file/worktrees/issue/');
  service.dispose();
  expect(fixture.handlers.has(openDirectoryInEditorChannel)).toBe(false);
});

it('propagates directory validation and editor launch failures', async () => {
  const service = new IpcService(
    { allowedOrigin: 'app://batonai' } as IDesktopEnvironmentService,
    {} as IDaemonProcessService,
    {} as IWebPreviewService,
  );
  service.register();
  const frame = { url: 'app://batonai/index.html' };
  const event = { sender: { mainFrame: frame }, senderFrame: frame };
  const open = fixture.handlers.get(openDirectoryInEditorChannel);
  fixture.validate.mockRejectedValueOnce(new Error('Invalid editor directory'));
  await expect(open?.(event, 'relative')).rejects.toThrow('Invalid editor directory');
  expect(fixture.open).not.toHaveBeenCalled();
  fixture.open.mockRejectedValueOnce(new Error('Cursor unavailable'));
  await expect(open?.(event, '/worktrees/issue')).rejects.toThrow('Cursor unavailable');
  service.dispose();
});
