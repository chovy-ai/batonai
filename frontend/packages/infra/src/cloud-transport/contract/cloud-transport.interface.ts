import { type BrandedService, createServiceId } from '@batonai/bedrock/di';

/** A failed cloud request, with the server's business code and trace ID when it answered. */
export class CloudRequestError extends Error {
  constructor(
    readonly code: number,
    message: string,
    readonly traceId = '',
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'CloudRequestError';
  }
}

export interface CloudPutOptions {
  /** Headers the presigned request requires. */
  readonly headers?: Readonly<Record<string, string>>;
  readonly onProgress?: (fraction: number) => void;
  readonly signal?: AbortSignal;
}

export type CloudHttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/**
 * Calls the cloud server's public HTTP endpoints and uploads bodies to presigned storage URLs.
 * The server address and optional bearer token come from the build; without a server URL every
 * call rejects with CloudRequestError (unavailable). `request` resolves the `data` of a
 * `{code, msg, trace_id, data}` reply as snake_case JSON and rejects when `code` is not 0. Calls
 * are independent; an aborted signal rejects with CloudRequestError (cancelled).
 */
export interface ICloudTransportService extends BrandedService {
  readonly configured: boolean;
  readonly authenticated: boolean;
  readonly serverUrl: string;
  readonly authToken: string;
  request(
    method: CloudHttpMethod,
    path: string,
    body?: unknown,
    signal?: AbortSignal,
  ): Promise<unknown>;
  put(url: string, body: Blob, options: CloudPutOptions): Promise<void>;
}
export const ICloudTransportService =
  createServiceId<ICloudTransportService>()('cloudTransportService');
