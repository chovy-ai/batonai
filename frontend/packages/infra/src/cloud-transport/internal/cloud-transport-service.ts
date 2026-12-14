import { Disposable } from '@batonai/bedrock/dispose';
import { StatusCode } from '../../daemon-transport/contract/status-codes.interface';
import {
  type CloudPutOptions,
  CloudRequestError,
  type ICloudTransportService,
} from '../contract/cloud-transport.interface';

export class CloudTransportService extends Disposable implements ICloudTransportService {
  static readonly deps = [] as const;
  declare readonly _serviceBrand: undefined;

  private readonly baseUrl: string;

  constructor(serverUrl: string) {
    super();
    this.baseUrl = serverUrl.replace(/\/+$/u, '');
  }

  get configured(): boolean {
    return this.baseUrl !== '';
  }

  async request(
    method: 'GET' | 'POST',
    path: string,
    body?: unknown,
    signal?: AbortSignal,
  ): Promise<unknown> {
    if (!this.configured) {
      throw new CloudRequestError(StatusCode.unavailable, 'Cloud server is not configured');
    }
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal,
        redirect: 'error',
        referrerPolicy: 'no-referrer',
      });
    } catch (cause) {
      throw failure(cause, signal);
    }
    const reply: unknown = await response.json().catch(() => undefined);
    if (!isReply(reply)) {
      throw new CloudRequestError(
        StatusCode.unavailable,
        `Invalid cloud response (${response.status})`,
      );
    }
    if (reply.code !== 0) {
      throw new CloudRequestError(reply.code, reply.msg, reply.trace_id);
    }
    return reply.data;
  }

  put(url: string, body: Blob, { headers, onProgress, signal }: CloudPutOptions): Promise<void> {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(cancelled());
        return;
      }
      const request = new XMLHttpRequest();
      const abort = () => request.abort();
      request.open('PUT', url);
      for (const [name, value] of Object.entries(headers ?? {})) {
        request.setRequestHeader(name, value);
      }
      request.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          onProgress?.(event.loaded / event.total);
        }
      };
      request.onload = () => {
        if (request.status >= 200 && request.status < 300) {
          resolve();
          return;
        }
        reject(
          new CloudRequestError(StatusCode.unavailable, `Upload rejected (${request.status})`),
        );
      };
      request.onerror = () =>
        reject(new CloudRequestError(StatusCode.unavailable, 'Upload connection failed'));
      request.onabort = () => reject(cancelled());
      request.onloadend = () => signal?.removeEventListener('abort', abort);
      signal?.addEventListener('abort', abort, { once: true });
      try {
        request.send(body);
      } catch (error) {
        signal?.removeEventListener('abort', abort);
        reject(error);
      }
    });
  }
}

function cancelled(): CloudRequestError {
  return new CloudRequestError(StatusCode.cancelled, 'Cloud request cancelled');
}

function failure(cause: unknown, signal?: AbortSignal): CloudRequestError {
  if (signal?.aborted) {
    return cancelled();
  }
  return new CloudRequestError(StatusCode.unavailable, 'Cloud server unreachable', '', { cause });
}

const traceIdKey = 'trace_id';

function isReply(
  value: unknown,
): value is { code: number; msg: string; [traceIdKey]: string; data?: unknown } {
  return (
    typeof value === 'object' &&
    value !== null &&
    'code' in value &&
    typeof value.code === 'number' &&
    'msg' in value &&
    typeof value.msg === 'string' &&
    'trace_id' in value &&
    typeof value.trace_id === 'string'
  );
}
