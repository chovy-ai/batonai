import { pathToFileURL } from 'node:url';
import { Disposable, makeSafeDisposable } from '@batonai/bedrock/dispose';
import { net, protocol } from 'electron';
import { IDesktopEnvironmentService } from '../../desktop-environment/contract/desktop-environment.interface';
import type { IProtocolService } from '../contract/protocol.interface';

import { resolveAsset } from './resolve-asset';

export class ProtocolService extends Disposable implements IProtocolService {
  static readonly deps = [IDesktopEnvironmentService] as const;
  declare readonly _serviceBrand: undefined;
  constructor(private readonly environment: IDesktopEnvironmentService) {
    super();
  }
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
    this._register(
      makeSafeDisposable(() => {
        protocol.unhandle('app');
      }),
    );
  }
}
