import axios, { AxiosError } from 'axios';
import type { NetworkClientInstance, NetworkRequestConfig } from '.';
import type { NetworkErrorOptions } from './client.interface';

export function createClient(config?: NetworkRequestConfig): NetworkClientInstance {
  return axios.create(config);
}

export class NetworkError<T = unknown, D = unknown> extends AxiosError<T, D> {
  constructor(opts: NetworkErrorOptions<T, D>) {
    let message: string | undefined;

    if (opts.message) {
      message = opts.message;
    } else if (opts.error) {
      message = opts.error.message;
    }
    super(message, opts.code, opts.config, opts.request, opts.response);
  }

  get isNetworkError() {
    return true;
  }
}
