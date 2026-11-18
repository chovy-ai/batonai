import type {
  NetworkClientInstance,
  NetworkError,
  NetworkRequestConfig,
} from '../client.interface';

export const NAME_SPACE = 'network-client-retry-plugin';

type RetryConfig = {
  lastRequestTime: number;
  retryCount: number;
  canRetry?: boolean;
};

type CustomNetworkConfig = NetworkRequestConfig & {
  [NAME_SPACE]?: RetryConfig;
};

type RetryOptions = {
  retries?: number; // default retry times
  resetTimeout?: boolean; // if reset timeout between retries, default is true
  isRetry?: (error: NetworkError) => boolean;
  retryDelay?: ((count: number) => number) | number;
};

function getCurrentState(config: CustomNetworkConfig): RetryConfig {
  const currentState =
    config[NAME_SPACE] ||
    ({
      lastRequestTime: 0,
      retryCount: 0,
    } satisfies RetryConfig);
  return currentState;
}

function fixConfig(networkClient: NetworkClientInstance, config: any) {
  // @ts-expect-error type error
  if (networkClient.defaults.agent === config.agent) {
    delete config.agent;
  }
  if (networkClient.defaults.httpAgent === config.httpAgent) {
    delete config.httpAgent;
  }
  if (networkClient.defaults.httpsAgent === config.httpsAgent) {
    delete config.httpsAgent;
  }
}

export function addRetryPlugin(
  networkClient: NetworkClientInstance,
  options: RetryOptions = {},
): NetworkClientInstance {
  networkClient.interceptors.request.use((config) => {
    const state = getCurrentState(config as NetworkRequestConfig);
    state.lastRequestTime = Date.now();
    (config as CustomNetworkConfig)[NAME_SPACE] = state;
    return config;
  });

  networkClient.interceptors.response.use(undefined, (error) => {
    const config = error?.config;
    if (!config) {
      return Promise.reject(error);
    }

    const {
      retries = 1,
      isRetry = () => true, // isNetworkOrIdempotentRequestError
      retryDelay = 200,
      resetTimeout = true,
    } = { ...options, ...config?.[NAME_SPACE] };

    const state = getCurrentState(config);

    // canRetry & isRetry just need one
    const needRetry = (isRetry(error) || state.canRetry) && state.retryCount < retries;
    if (needRetry) {
      state.retryCount += 1;
      const delay =
        typeof retryDelay === 'number' ? retryDelay : retryDelay(state.retryCount, error);

      // Axios fails merging this configuration to the default configuration because it has an issue
      // with circular structures: https://github.com/mzabriskie/axios/issues/370
      fixConfig(networkClient, config);

      if (!resetTimeout && config.timeout && state.lastRequestTime) {
        const lastRequestDuration = Date.now() - state.lastRequestTime;
        // Minimum 1ms timeout (passing 0 or less to XHR means no timeout)
        config.timeout = Math.max(config.timeout - lastRequestDuration - delay, 1);
      }

      config.transformRequest = [(data: any) => data];

      return new Promise((resolve) => setTimeout(() => resolve(networkClient(config)), delay));
    }

    return Promise.reject(error);
  });

  return networkClient;
}
