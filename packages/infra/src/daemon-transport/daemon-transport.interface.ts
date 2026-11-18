import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { DescService } from '@bufbuild/protobuf';
import type { Client } from '@connectrpc/connect';

/** Creates authenticated Connect clients and obtains single-use stream credentials. */
export interface IDaemonTransportService extends BrandedService {
  createClient<Service extends DescService>(service: Service): Promise<Client<Service>>;
  issueStreamTicket(signal?: AbortSignal): Promise<string>;
}

export const IDaemonTransportService =
  createServiceId<IDaemonTransportService>()('daemonTransportService');
