import { Disposable } from '@batonai/bedrock/dispose';
import { DaemonService } from '@batonai/proto/daemon/v1';
import type { DescService } from '@bufbuild/protobuf';
import { Code, ConnectError } from '@connectrpc/connect';
import { createConnectTransport } from '@connectrpc/connect-web';
import { IDaemonEndpointService } from '../../daemon-endpoint/daemon-endpoint.interface';
import {
  type DaemonClient,
  DaemonRequestError,
  type IDaemonTransportService,
} from '../daemon-transport.interface';
import { StatusCode } from '../status-codes.interface';
import { createDaemonClient, toDaemonRequestError } from './daemon-client';

export class DaemonTransportService extends Disposable implements IDaemonTransportService {
  static readonly deps = [IDaemonEndpointService] as const;
  declare readonly _serviceBrand: undefined;

  constructor(
    private readonly useBinaryFormat: boolean,
    private readonly endpoint: IDaemonEndpointService,
  ) {
    super();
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
