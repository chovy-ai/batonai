import { randomUUID } from 'node:crypto';
import { Disposable } from '@batonai/bedrock/dispose';
import {
  type PreviewArea,
  type PreviewContent,
  webPreviewAddress,
} from '@batonai/infra/host-web-preview';
import { BrowserWindow, nativeTheme, session, type WebContents, WebContentsView } from 'electron';
import type { IWebPreviewService } from '../contract/web-preview.interface';
import { parsePreviewCommand } from './preview-command';

const DARK_PREVIEW_BACKGROUND = '#111111';
const LIGHT_PREVIEW_BACKGROUND = '#ffffff';

function resolvePreviewBackgroundColor(): string {
  return nativeTheme.shouldUseDarkColors ? DARK_PREVIEW_BACKGROUND : LIGHT_PREVIEW_BACKGROUND;
}

interface Preview {
  readonly id: string;
  readonly release?: () => void;
  readonly view: WebContentsView;
  readonly loading: Promise<void>;
}

export class WebPreviewService extends Disposable implements IWebPreviewService {
  static readonly deps = [] as const;
  declare readonly _serviceBrand: undefined;

  private readonly previews = new Map<BrowserWindow, Preview>();
  private readonly owners = new WeakSet<BrowserWindow>();
  private readonly sessions = new Map<PreviewContent['kind'], Electron.Session>();
  private readonly documents = new Map<string, ArrayBuffer>();
  private listeningTheme = false;
  private readonly syncPreviewTheme = () => {
    const color = resolvePreviewBackgroundColor();
    for (const preview of this.previews.values()) {
      if (!preview.view.webContents.isDestroyed()) {
        preview.view.setBackgroundColor(color);
      }
    }
  };

  async update(sender: WebContents, input: unknown): Promise<void> {
    const command = parsePreviewCommand(input);
    const owner = BrowserWindow.fromWebContents(sender);
    if (!owner || owner.webContents !== sender) {
      throw new Error('Web preview requires an owning desktop window');
    }
    const current = this.previews.get(owner);
    if (command.action === 'show') {
      const preview =
        current?.id === command.id ? current : this.create(owner, command.id, command.content);
      positionPreview(preview.view, command.area, owner.getContentBounds());
      try {
        await preview.loading;
      } catch (error) {
        if (this.previews.get(owner) === preview) {
          this.close(owner);
          throw error;
        }
      }
      return;
    }
    if (current?.id === command.id) {
      if (command.action === 'layout') {
        positionPreview(current.view, command.area, owner.getContentBounds());
      } else if (command.action === 'hide') {
        current.view.setVisible(false);
      } else {
        this.close(owner);
      }
    }
  }

  private create(owner: BrowserWindow, id: string, content: PreviewContent): Preview {
    this.close(owner);
    if (!this.owners.has(owner)) {
      this.owners.add(owner);
      owner.once('closed', () => this.close(owner));
      owner.webContents.on('render-process-gone', () => this.close(owner));
      owner.webContents.on('did-start-navigation', ({ isMainFrame, isSameDocument }) => {
        if (isMainFrame && !isSameDocument) {
          this.close(owner);
        }
      });
    }
    const view = new WebContentsView({
      webPreferences: {
        session: this.previewSession(content.kind),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        webSecurity: true,
        webviewTag: false,
        devTools: false,
        disableDialogs: true,
        plugins: content.kind === 'pdf',
      },
    });
    view.setBackgroundColor(resolvePreviewBackgroundColor());
    if (!this.listeningTheme) {
      this.listeningTheme = true;
      nativeTheme.on('updated', this.syncPreviewTheme);
    }
    const contents = view.webContents;
    if (content.kind === 'html') {
      contents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
    }
    contents.setWindowOpenHandler(() => ({ action: 'deny' }));
    const checkNavigation = (event: Electron.Event & { url: string; isMainFrame: boolean }) => {
      if (!allowsNavigation(content.kind, event.url, event.isMainFrame)) {
        event.preventDefault();
      }
    };
    contents.on('will-frame-navigate', checkNavigation);
    contents.on('will-redirect', checkNavigation);
    owner.contentView.addChildView(view);
    const { url, release } = this.previewAddress(content);
    const preview = { id, view, release, loading: contents.loadURL(url) };
    this.previews.set(owner, preview);
    return preview;
  }

  private previewSession(kind: PreviewContent['kind']): Electron.Session {
    const existing = this.sessions.get(kind);
    if (existing) {
      return existing;
    }
    const isolated = session.fromPartition(`baton-preview-${kind}`, { cache: false });
    isolated.setPermissionCheckHandler(() => false);
    isolated.setPermissionRequestHandler((_contents, _permission, reply) => reply(false));
    isolated.on('will-download', (event) => event.preventDefault());
    if (kind === 'html') {
      isolated.webRequest.onBeforeRequest({ urls: ['<all_urls>'] }, (details, reply) =>
        reply({ cancel: !details.url.startsWith('data:') }),
      );
    }
    if (kind === 'pdf') {
      this.serveDocuments(isolated);
    }
    this.sessions.set(kind, isolated);
    return isolated;
  }

  private previewAddress(content: PreviewContent): { url: string; release?: () => void } {
    switch (content.kind) {
      case 'web':
        return { url: content.value };
      case 'html':
        return { url: localDocumentURL(content.value) };
      case 'pdf': {
        const url = `https://baton-preview.invalid/${randomUUID()}/${encodeURIComponent(content.name)}`;
        this.documents.set(url, content.value);
        return { url, release: () => this.documents.delete(url) };
      }
    }
  }

  private serveDocuments(isolated: Electron.Session): void {
    isolated.protocol.handle('https', (request) => {
      const bytes = this.documents.get(request.url);
      return bytes && request.method === 'GET'
        ? new Response(bytes, {
            headers: {
              'Content-Type': 'application/pdf',
              'X-Content-Type-Options': 'nosniff',
              'Cache-Control': 'no-store',
            },
          })
        : new Response(null, { status: 404 });
    });
    isolated.webRequest.onBeforeRequest(
      { urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*', 'file://*/*'] },
      (details, reply) => reply({ cancel: !this.documents.has(details.url) }),
    );
  }

  private close(owner: BrowserWindow): void {
    const current = this.previews.get(owner);
    if (!current) {
      return;
    }
    this.previews.delete(owner);
    current.release?.();
    if (!owner.isDestroyed()) {
      owner.contentView.removeChildView(current.view);
    }
    if (!current.view.webContents.isDestroyed()) {
      current.view.webContents.close({ waitForBeforeUnload: false });
    }
    if (this.previews.size === 0 && this.listeningTheme) {
      this.listeningTheme = false;
      nativeTheme.off('updated', this.syncPreviewTheme);
    }
  }

  override dispose(): void {
    for (const owner of this.previews.keys()) {
      this.close(owner);
    }
    if (this.listeningTheme) {
      this.listeningTheme = false;
      nativeTheme.off('updated', this.syncPreviewTheme);
    }
    super.dispose();
  }
}

function allowsNavigation(kind: PreviewContent['kind'], url: string, main: boolean): boolean {
  if (kind === 'web') {
    return Boolean(webPreviewAddress(url)) || (!main && url === 'about:blank');
  }
  return (
    kind === 'pdf' &&
    !main &&
    (url === 'about:blank' ||
      url.startsWith('chrome-extension://mhjfbmdgcfjbbpaeojofohoefgiehjai/'))
  );
}

function positionPreview(view: WebContentsView, rect: PreviewArea, owner: PreviewArea): void {
  const area = clipPreviewArea(rect, owner);
  view.setBounds(area);
  view.setVisible(area.width > 0 && area.height > 0);
}

function clipPreviewArea(area: PreviewArea, window: PreviewArea): PreviewArea {
  const x = Math.max(0, area.x);
  const y = Math.max(0, area.y);
  return {
    x,
    y,
    width: Math.max(0, Math.min(area.x + area.width, window.width) - x),
    height: Math.max(0, Math.min(area.y + area.height, window.height) - y),
  };
}

function localDocumentURL(source: string): string {
  const policy =
    "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; font-src data:; form-action 'none'; base-uri 'none'";
  const html = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}">${source}`;
  return `data:text/html;charset=utf-8;base64,${Buffer.from(html).toString('base64')}`;
}
