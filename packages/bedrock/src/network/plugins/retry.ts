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
  agent?: unknown;
  [NAME_SPACE]?: RetryConfig;
};

type RetryOptions = {
  retries?: number; // default retry times
  resetTimeout?: boolean; // if reset timeout between retries, default is true
  isRetry?: (error: NetworkError) => boolean;
  retryDelay?: ((count: number, error: NetworkError) => number) | number;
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

function fixConfig(networkClient: NetworkClientInstance, config: CustomNetworkConfig) {
  const defaults = networkClient.defaults as typeof networkClient.defaults & { agent?: unknown };
  if (defaults.agent === config.agent) {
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
    if (typeof error !== 'object' || !error || !('config' in error) || !error.config) {
      return Promise.reject(error);
    }

    // Response interceptors can receive a client error or a custom rejection carrying its config.
    const networkError = error as NetworkError;
    const config = error.config as CustomNetworkConfig;
    const {
      retries = 1,
      isRetry = () => true, // isNetworkOrIdempotentRequestError
      retryDelay = 200,
      resetTimeout = true,
    } = { ...options, ...config?.[NAME_SPACE] };

    const state = getCurrentState(config);

    // canRetry & isRetry just need one
    const needRetry = (isRetry(networkError) || state.canRetry) && state.retryCount < retries;
    if (needRetry) {
      state.retryCount += 1;
      const delay =
        typeof retryDelay === 'number' ? retryDelay : retryDelay(state.retryCount, networkError);

      // Axios fails merging this configuration to the default configuration because it has an issue
      // with circular structures: https://github.com/mzabriskie/axios/issues/370
      fixConfig(networkClient, config);

      if (!resetTimeout && config.timeout && state.lastRequestTime) {
        const lastRequestDuration = Date.now() - state.lastRequestTime;
        // Minimum 1ms timeout (passing 0 or less to XHR means no timeout)
        config.timeout = Math.max(config.timeout - lastRequestDuration - delay, 1);
      }

      config.transformRequest = [(data: unknown) => data];

      return new Promise((resolve) => setTimeout(() => resolve(networkClient(config)), delay));
    }

    return Promise.reject(error);
  });

  return networkClient;
}
