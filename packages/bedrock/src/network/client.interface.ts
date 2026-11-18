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
  params?: Record<string, any>;
  method?: 'GET' | 'POST';
  header?: Record<string, any>;
  data?: Record<string, any>;
  needCommonParams?: boolean;
  needTiming?: boolean;
}

// 请求配置
export interface NetworkRequestConfig<D = any> extends AxiosRequestConfig<D> {
  // web扩展，只对web生效
  [HostNameTypeNameSpace]?: string;
}

interface BaseNetworkErrorOptions<T = unknown, D = any> {
  message?: string;
  error?: Error;
  code?: string;
  config?: NetworkMiddleRequestConfig;
  request?: any;
  response?: NetworkResponse<T, D>;
}

interface NetworkErrorFromMessageOptions<T = unknown, D = any>
  extends BaseNetworkErrorOptions<T, D> {
  message: string;
}

interface NetworkErrorFromErrorOptions<T = unknown, D = any> extends BaseNetworkErrorOptions<T, D> {
  error: Error;
}

export type NetworkErrorOptions<T = unknown, D = any> =
  | NetworkErrorFromMessageOptions<T, D>
  | NetworkErrorFromErrorOptions<T, D>;

// 请求结果
export type NetworkResponse<T = any, D = any> = Omit<AxiosResponse<T, D>, 'config'> & {
  // 覆盖config字段，增加扩展
  // 注意：不是写错，就是NetworkMiddleRequestConfig，并非NetworkRequestConfig
  config: NetworkMiddleRequestConfig<D>;
};

// 请求失败时，reject获取的对象
export type NetworkError<T = unknown, D = any> = AxiosError<T, D> & {
  // 平替isAxiosError标记，表示内部错误
  isNetworkError: boolean;
};

// 请求经过中间件时配置
export interface NetworkMiddleRequestConfig<D = any> extends NetworkRequestConfig<D> {
  headers: AxiosRequestHeaders;
}

// 为了支持中间件req、res类型扩展，单独声明InterceptorManager类型
export interface InterceptorManager<V> {
  use(
    onFulfilled?: ((value: V) => V | Promise<V>) | null,
    onRejected?: ((error: any) => any) | null,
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
  request: <T = any, R = NetworkResponse<T>, D = any>(
    configOrUrl: NetworkRequestConfig<D> | string,
    config?: NetworkRequestConfig<D>,
  ) => Promise<R>;
  get: <T = any, R = NetworkResponse<T>, D = any>(
    url: string,
    config?: Omit<NetworkRequestConfig<D>, 'url'>,
  ) => Promise<R>;
  post: <T = any, R = NetworkResponse<T>, D = any>(
    url: string,
    data?: D,
    config?: Omit<NetworkRequestConfig<D>, 'url'>,
  ) => Promise<R>;

  // 重新声明可直接调用，否则会丢失该能力
  <T = any, R = NetworkResponse<T>, D = any>(config: NetworkRequestConfig<D>): Promise<R>;
  <T = any, R = NetworkResponse<T>, D = any>(
    url: string,
    config?: NetworkRequestConfig<D>,
  ): Promise<R>;
};
