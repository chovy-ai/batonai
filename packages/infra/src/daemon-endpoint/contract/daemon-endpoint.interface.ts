import { type BrandedService, createServiceId } from '@batonai/bedrock/di';

export interface DaemonEndpoint {
  readonly baseUrl: string;
  readonly wsUrl: string;
  readonly token: string;
}

/** Resolves the active daemon endpoint and credentials. Platform errors reach the caller. */
export interface IDaemonEndpointService extends BrandedService {
  resolve(): Promise<DaemonEndpoint>;
}

export const IDaemonEndpointService =
  createServiceId<IDaemonEndpointService>()('daemonEndpointService');
