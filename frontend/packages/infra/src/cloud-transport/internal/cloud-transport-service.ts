import { Disposable } from '@batonai/bedrock/dispose';
import { StatusCode } from '../../daemon-transport';
import {
  type CloudHttpMethod,
  type CloudPutOptions,
  CloudRequestError,
  type ICloudTransportService,
} from '../contract/cloud-transport.interface';

export class CloudTransportService extends Disposable implements ICloudTransportService {
  static readonly deps = [] as const;
  declare readonly _serviceBrand: undefined;

  private readonly baseUrl: string;
  private readonly token: string;

  constructor(serverUrl: string, authToken = '') {
    super();
    this.baseUrl = serverUrl.replace(/\/+$/u, '');
    this.token = authToken.trim();
  }

  get configured(): boolean {
    return this.baseUrl !== '';
  }

  get authenticated(): boolean {
    return this.token !== '';
  }

  get serverUrl(): string {
    return this.baseUrl;
  }

  get authToken(): string {
    return this.token;
  }

  async request(
    method: CloudHttpMethod,
    path: string,
    body?: unknown,
    signal?: AbortSignal,
  ): Promise<unknown> {
    if (!this.configured) {
      throw new CloudRequestError(StatusCode.unavailable, 'Cloud server is not configured');
    }
    const headers: Record<string, string> = {};
    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: Object.keys(headers).length > 0 ? headers : undefined,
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
        if (FORBIDDEN_XHR_HEADERS.has(name.toLowerCase())) {
          continue;
        }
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

const FORBIDDEN_XHR_HEADERS = new Set(['content-length', 'host']);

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
