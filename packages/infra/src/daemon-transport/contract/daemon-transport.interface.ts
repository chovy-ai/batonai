import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { DescService } from '@bufbuild/protobuf';
import type { Empty } from '@bufbuild/protobuf/wkt';
import type { Client } from '@connectrpc/connect';

/** A failed daemon request, with the trace ID when the daemon processed the call. */
export class DaemonRequestError extends Error {
  constructor(
    readonly code: number,
    message: string,
    readonly traceId = '',
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'DaemonRequestError';
  }
}

type ResponseData<Response> = Response extends { data?: infer Data }
  ? Data extends Empty
    ? undefined
    : Data | undefined
  : never;

/** The unary RPCs of a daemon service, returning their payloads. */
export type DaemonClient<Service extends DescService> = {
  [Method in keyof Client<Service>]: Client<Service>[Method] extends (
    ...args: infer Args
  ) => Promise<infer Response>
    ? (...args: Args) => Promise<ResponseData<Response>>
    : never;
};

export interface UploadOptions {
  readonly headers?: HeadersInit;
  readonly onProgress?: (fraction: number) => void;
  readonly signal?: AbortSignal;
}

/** Creates authenticated unary clients that return payloads and reject with DaemonRequestError. */
export interface IDaemonTransportService extends BrandedService {
  start(): Promise<void>;
  resourceUrl(path: string): string;
  readResource(path: string, signal: AbortSignal): Promise<Blob>;
  upload(path: string, blob: Blob, options: UploadOptions): Promise<unknown>;
  createClient<Service extends DescService>(service: Service): Promise<DaemonClient<Service>>;
  issueStreamTicket(signal?: AbortSignal): Promise<string>;
}

export const IDaemonTransportService =
  createServiceId<IDaemonTransportService>()('daemonTransportService');
