import { DaemonRequestError, type UploadOptions } from '../contract/daemon-transport.interface';
import { StatusCode } from '../contract/status-codes.interface';

const traceIdKey = 'trace_id';

export function upload(
  url: URL,
  token: string,
  blob: Blob,
  options: UploadOptions,
): Promise<unknown> {
  const { signal, onProgress, headers } = options;
  return new Promise((resolve, reject) => {
    const aborted = () => new DaemonRequestError(StatusCode.cancelled, 'Upload cancelled');
    if (signal?.aborted) {
      reject(aborted());
      return;
    }

    const request = new XMLHttpRequest();
    const abort = () => request.abort();
    request.open('POST', url);
    request.responseType = 'json';
    const requestHeaders = new Headers(headers);
    requestHeaders.set('Authorization', `Bearer ${token}`);
    requestHeaders.forEach((value, name) => {
      request.setRequestHeader(name, value);
    });
    request.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress?.(event.loaded / event.total);
      }
    };
    request.onload = () => {
      const body: unknown = request.response;
      if (isReply(body)) {
        if (body.code === 0 && request.status >= 200 && request.status < 300) {
          resolve(body.data);
        } else {
          reject(new DaemonRequestError(body.code, body.msg, body.trace_id));
        }
        return;
      }
      reject(
        new DaemonRequestError(StatusCode.internal, `Invalid upload response (${request.status})`),
      );
    };
    request.onerror = () =>
      reject(new DaemonRequestError(StatusCode.unavailable, 'Upload connection failed'));
    request.onabort = () => reject(aborted());
    request.onloadend = () => signal?.removeEventListener('abort', abort);
    signal?.addEventListener('abort', abort, { once: true });
    try {
      request.send(blob);
    } catch (error) {
      signal?.removeEventListener('abort', abort);
      reject(error);
    }
  });
}

function isReply(
  value: unknown,
): value is { code: number; msg: string; [traceIdKey]: string; data: unknown } {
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
