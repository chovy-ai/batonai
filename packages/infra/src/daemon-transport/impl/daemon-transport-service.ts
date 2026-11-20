import { Disposable } from '@batonai/bedrock/dispose';
import { DaemonService } from '@batonai/proto/daemon/v1';
import type { DescService } from '@bufbuild/protobuf';
import { type Client, createClient } from '@connectrpc/connect';
import { createConnectTransport } from '@connectrpc/connect-web';
import { IDaemonEndpointService } from '../../daemon-endpoint/daemon-endpoint.interface';
import type { IDaemonTransportService } from '../daemon-transport.interface';

export class DaemonTransportService extends Disposable implements IDaemonTransportService {
  static readonly deps = [IDaemonEndpointService] as const;
  declare readonly _serviceBrand: undefined;

  constructor(
    private readonly useBinaryFormat: boolean,
    private readonly endpoint: IDaemonEndpointService,
  ) {
    super();
  }

  async createClient<Service extends DescService>(service: Service): Promise<Client<Service>> {
    const { baseUrl, token } = await this.endpoint.resolve();
    return createClient(
      service,
      createConnectTransport({
        baseUrl,
        useBinaryFormat: this.useBinaryFormat,
        interceptors: [
          (next) => (request) => {
            request.header.set('Authorization', `Bearer ${token}`);
            return next(request);
          },
        ],
      }),
    );
  }

  async issueStreamTicket(signal?: AbortSignal): Promise<string> {
    const client = await this.createClient(DaemonService);
    const response = await client.issueStreamTicket({}, { signal, timeoutMs: 5000 });
    if (response.code !== 0) {
      throw new Error(response.msg);
    }
    const ticket = response.data?.ticket;
    if (!ticket) {
      throw new Error('Daemon did not issue a stream ticket');
    }
    return ticket;
  }
}
