// Isolated verification host; production preview service and feature views are reused.

import { execFile } from 'node:child_process';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { app, BrowserWindow, ipcMain } from 'electron';
import { WebPreviewService } from '../../../apps/desktop/src/main/services/web-preview/impl/web-preview-service';

async function main() {
  const output =
    '/Users/chovy/.codex/worktrees/batonai-main-20261127-fresh/batonai/docs/ui-acceptance/conversation-stream-v5/verification';
  const profile = await mkdtemp(join(tmpdir(), 'baton-native-panel-'));
  app.setPath('userData', profile);
  await app.whenReady();
  const preload = join(profile, 'preload.cjs');
  await writeFile(
    preload,
    `const {contextBridge,ipcRenderer}=require('electron');contextBridge.exposeInMainWorld('nativePanel',{update:(command)=>ipcRenderer.invoke('verify-preview',command)});`,
  );
  const service = new WebPreviewService();
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    title: 'BatonAI native panel verification',
    webPreferences: { preload, sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  let complete: (value: unknown) => void;
  let current = '';
  const results: unknown[] = [];
  ipcMain.handle('verify-preview', async (event, command) => {
    await service.update(event.sender, command);
    if (command.action !== 'show') {
      return;
    }
    const view = win.contentView.children.at(-1) as Electron.WebContentsView;
    if (view.webContents.isLoading()) {
      await new Promise<void>((resolve) =>
        view.webContents.once('did-stop-loading', () => resolve()),
      );
    }
    await view.webContents.executeJavaScript(
      'document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))',
    );
    // PDF navigation can enter a second load after the initial document is ready.
    if (view.webContents.isLoading()) {
      await new Promise<void>((resolve) =>
        view.webContents.once('did-stop-loading', () => resolve()),
      );
    }
    const result = {
      case: current,
      kind: command.content.kind,
      area: command.area,
      bounds: view.getBounds(),
      url:
        command.content.kind === 'html' ? 'data:text/html (isolated)' : view.webContents.getURL(),
      title: view.webContents.getTitle(),
      loading: view.webContents.isLoading(),
    };
    await writeFile(
      join(output, `pass-6-native-${current}-content.png`),
      (await view.webContents.capturePage()).toPNG(),
    );
    results.push(result);
    process.stdout.write(`${JSON.stringify(result)}\n`);
    complete(result);
  });
  win.webContents.on('console-message', (_event, level, message) => {
    if (level >= 2) {
      process.stderr.write(`renderer ${message}\n`);
    }
  });
  for (const theme of ['light', 'dark']) {
    for (const kind of ['web', 'html', 'pdf']) {
      current = `${theme}-${kind}`;
      const loaded = new Promise((resolve) => {
        complete = resolve;
      });
      await win.loadURL(
        `http://127.0.0.1:6018/docs/ui-acceptance/conversation-stream-v5/native-preview.html?kind=${kind}&theme=${theme}`,
      );
      await Promise.race([
        loaded,
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error(`Preview timeout: ${current}`)), 30000),
        ),
      ]);
      const windowId = win.getMediaSourceId().split(':')[1];
      await promisify(execFile)('/usr/sbin/screencapture', [
        '-x',
        '-o',
        '-l',
        windowId,
        join(output, `pass-6-native-${current}-window.png`),
      ]);
    }
  }
  await writeFile(join(output, 'pass-6-native-panels.json'), JSON.stringify(results, null, 2));
  process.stdout.write('NATIVE_PANEL_CAPTURE_COMPLETE\n');
  win.on('closed', () => {
    service.dispose();
    app.quit();
  });
}
void main().catch((error) => {
  process.stderr.write(`${error}\n`);
  app.exit(1);
});
