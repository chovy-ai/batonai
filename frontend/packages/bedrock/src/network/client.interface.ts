import type {
  AxiosError,
  AxiosInstance,
  AxiosInterceptorOptions,
  AxiosRequestConfig,
  AxiosRequestHeaders,
  AxiosResponse,
} from 'axios';

export const HostNameTypeNameSpace = 'custom-host-name-type';

export interface FetchOptions {
  url: string;
  params?: Record<string, unknown>;
  method?: 'GET' | 'POST';
  header?: Record<string, unknown>;
  data?: Record<string, unknown>;
  needCommonParams?: boolean;
  needTiming?: boolean;
}

// 请求配置
export interface NetworkRequestConfig<D = unknown> extends AxiosRequestConfig<D> {
  // web扩展，只对web生效
  [HostNameTypeNameSpace]?: string;
}

interface BaseNetworkErrorOptions<T = unknown, D = unknown> {
  message?: string;
  error?: Error;
  code?: string;
  config?: NetworkMiddleRequestConfig<D>;
  request?: unknown;
  response?: NetworkResponse<T, D>;
}

interface NetworkErrorFromMessageOptions<T = unknown, D = unknown>
  extends BaseNetworkErrorOptions<T, D> {
  message: string;
}

interface NetworkErrorFromErrorOptions<T = unknown, D = unknown>
  extends BaseNetworkErrorOptions<T, D> {
  error: Error;
}

export type NetworkErrorOptions<T = unknown, D = unknown> =
  | NetworkErrorFromMessageOptions<T, D>
  | NetworkErrorFromErrorOptions<T, D>;

// 请求结果
export type NetworkResponse<T = unknown, D = unknown> = Omit<AxiosResponse<T, D>, 'config'> & {
  // 覆盖config字段，增加扩展
  // 注意：不是写错，就是NetworkMiddleRequestConfig，并非NetworkRequestConfig
  config: NetworkMiddleRequestConfig<D>;
};

// 请求失败时，reject获取的对象
export type NetworkError<T = unknown, D = unknown> = AxiosError<T, D> & {
  // 平替isAxiosError标记，表示内部错误
  isNetworkError: boolean;
};

// 请求经过中间件时配置
export interface NetworkMiddleRequestConfig<D = unknown> extends NetworkRequestConfig<D> {
  headers: AxiosRequestHeaders;
}

// 为了支持中间件req、res类型扩展，单独声明InterceptorManager类型
export interface InterceptorManager<V> {
  use(
    onFulfilled?: ((value: V) => V | Promise<V>) | null,
    onRejected?: ((error: unknown) => unknown) | null,
    options?: AxiosInterceptorOptions,
  ): number;
  eject(id: number): void;
  clear(): void;
}

// axios实例
export type NetworkClientInstance = Omit<AxiosInstance, 'interceptors'> & {
  // 支持中间件req、res类型扩展，覆盖interceptors
  interceptors: {
    request: InterceptorManager<NetworkMiddleRequestConfig>;
    response: InterceptorManager<NetworkResponse>;
  };

  // 重新声明，为了参数覆盖
  request: <T = unknown, R = NetworkResponse<T>, D = unknown>(
    configOrUrl: NetworkRequestConfig<D> | string,
    config?: NetworkRequestConfig<D>,
  ) => Promise<R>;
  get: <T = unknown, R = NetworkResponse<T>, D = unknown>(
    url: string,
    config?: Omit<NetworkRequestConfig<D>, 'url'>,
  ) => Promise<R>;
  post: <T = unknown, R = NetworkResponse<T>, D = unknown>(
    url: string,
    data?: D,
    config?: Omit<NetworkRequestConfig<D>, 'url'>,
  ) => Promise<R>;

  // 重新声明可直接调用，否则会丢失该能力
  <T = unknown, R = NetworkResponse<T>, D = unknown>(config: NetworkRequestConfig<D>): Promise<R>;
  <T = unknown, R = NetworkResponse<T>, D = unknown>(
    url: string,
    config?: NetworkRequestConfig<D>,
  ): Promise<R>;
};
