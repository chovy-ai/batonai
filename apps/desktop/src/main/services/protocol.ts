import { realpathSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { net, protocol } from 'electron';
import { IDesktopEnvironment } from './environment.interface';
import type { IProtocolService } from './protocol.interface';

export function resolveAsset(root: string, address: string): string {
  const url = new URL(address);
  if (url.protocol !== 'app:' || url.host !== 'batonai')
    throw new Error('Invalid application origin');
  const path = decodeURIComponent(url.pathname);
  if (path.includes('\0') || path.includes('\\')) throw new Error('Invalid application path');
  const base = realpathSync(root);
  const candidate = realpathSync(resolve(base, `.${path === '/' ? '/index.html' : path}`));
  const offset = relative(base, candidate);
  if (isAbsolute(offset) || offset === '..' || offset.startsWith(`..${sep}`))
    throw new Error('Path escapes renderer root');
  return candidate;
}
export class ProtocolService implements IProtocolService {
  declare readonly _serviceBrand: undefined;
  static readonly deps = [IDesktopEnvironment] as const;
  constructor(private readonly environment: IDesktopEnvironment) {}
  registerScheme(): void {
    protocol.registerSchemesAsPrivileged([
      {
        scheme: 'app',
        privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
      },
    ]);
  }
  install(): void {
    protocol.handle('app', (request) => {
      try {
        return net.fetch(
          pathToFileURL(resolveAsset(this.environment.rendererRoot, request.url)).href,
        );
      } catch {
        return new Response('Not found', { status: 404 });
      }
    });
  }
}
