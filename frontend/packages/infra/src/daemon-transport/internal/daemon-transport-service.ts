import { Disposable } from '@batonai/bedrock/dispose';
import { defineMessages } from '@batonai/bedrock/i18n';
import { DaemonService } from '@batonai/proto/daemon/v1';
import type { DescService } from '@bufbuild/protobuf';
import { Code, ConnectError } from '@connectrpc/connect';
import { createConnectTransport } from '@connectrpc/connect-web';
import { IDaemonEndpointService } from '../../daemon-endpoint/contract/daemon-endpoint.interface';
import {
  type DaemonClient,
  DaemonRequestError,
  type IDaemonTransportService,
  type UploadOptions,
} from '../contract/daemon-transport.interface';
import { StatusCode } from '../contract/status-codes.interface';
import { createDaemonClient, toDaemonRequestError } from './daemon-client';
import { upload } from './upload';

const transportMessages = defineMessages('infra.daemonTransport', {
  'zh-CN': {
    fileReadFailed: '无法读取文件',
  },
  'en-US': {
    fileReadFailed: 'Unable to read file',
  },
});

export class DaemonTransportService extends Disposable implements IDaemonTransportService {
  static readonly deps = [IDaemonEndpointService] as const;
  declare readonly _serviceBrand: undefined;

  private resources?: { baseUrl: string; fileKey: string };

  constructor(
    private readonly useBinaryFormat: boolean,
    private readonly endpoint: IDaemonEndpointService,
  ) {
    super();
  }

  async start(): Promise<void> {
    const { baseUrl, token } = await this.endpoint.resolve();
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(token),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign'],
    );
    const signature = await crypto.subtle.sign('HMAC', key, encoder.encode('batonai:file'));
    this.resources = {
      baseUrl,
      fileKey: Array.from(new Uint8Array(signature), (byte) =>
        byte.toString(16).padStart(2, '0'),
      ).join(''),
    };
  }

  resourceUrl(path: string): string {
    if (!this.resources) {
      throw new DaemonRequestError(StatusCode.unavailable, 'Daemon resources are not ready');
    }
    const url = localUrl(this.resources.baseUrl, path);
    url.searchParams.set('key', this.resources.fileKey);
    return url.href;
  }

  async readResource(path: string, signal: AbortSignal): Promise<Blob> {
    const url = this.resourceUrl(path);
    const response = await fetchDaemon(url, {
      signal,
      redirect: 'error',
      referrerPolicy: 'no-referrer',
    }).catch((cause: unknown) => {
      throw toDaemonRequestError(cause);
    });
    if (!response.ok) {
      const code = response.status === 404 ? StatusCode.fileNotFound : StatusCode.unavailable;
      throw new DaemonRequestError(code, transportMessages.t('fileReadFailed'));
    }
    return response.blob();
  }

  async upload(path: string, blob: Blob, options: UploadOptions): Promise<unknown> {
    try {
      const { baseUrl, token } = await this.endpoint.resolve();
      return await upload(localUrl(baseUrl, path), token, blob, options);
    } catch (cause) {
      if (cause instanceof DaemonRequestError) {
        throw cause;
      }
      throw toDaemonRequestError(cause);
    }
  }

  async createClient<Service extends DescService>(
    service: Service,
  ): Promise<DaemonClient<Service>> {
    try {
      const { baseUrl, token } = await this.endpoint.resolve();
      return createDaemonClient(
        service,
        createConnectTransport({
          baseUrl,
          useBinaryFormat: this.useBinaryFormat,
          fetch: fetchDaemon,
          interceptors: [
            (next) => (request) => {
              request.header.set('Authorization', `Bearer ${token}`);
              return next(request);
            },
          ],
        }),
      );
    } catch (cause) {
      throw toDaemonRequestError(cause);
    }
  }

  async issueStreamTicket(signal?: AbortSignal): Promise<string> {
    const client = await this.createClient(DaemonService);
    const data = await client.issueStreamTicket({}, { signal, timeoutMs: 5000 });
    if (!data?.ticket) {
      throw new DaemonRequestError(StatusCode.internal, 'Daemon did not issue a stream ticket');
    }
    return data.ticket;
  }
}

const fetchDaemon: typeof globalThis.fetch = async (input, options) => {
  try {
    return await globalThis.fetch(input, options);
  } catch (cause) {
    // connect-es otherwise reports an ordinary fetch TypeError as Unknown.
    if (cause instanceof TypeError && !options?.signal?.aborted) {
      throw ConnectError.from(cause, Code.Unavailable);
    }
    throw cause;
  }
};

function localUrl(baseUrl: string, path: string): URL {
  const url = new URL(path, baseUrl);
  if (url.origin !== new URL(baseUrl).origin || url.username || url.password) {
    throw new DaemonRequestError(StatusCode.invalidArgument, 'Expected a daemon resource path');
  }
  return url;
}
