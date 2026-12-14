interface DebounceSettings {
  leading?: boolean | undefined;
  maxWait?: number | undefined;
  trailing?: boolean | undefined;
}

interface DebounceSettingsLeading extends DebounceSettings {
  leading: true;
}

interface InvokeContext<Args extends unknown[], Result> {
  func: (...args: Args) => Result;
  lastThis?: unknown;
  lastArgs?: Args;
  lastCallTime: number;
  lastInvokeTime: number;
  wait: number;

  maxing: boolean;
  maxWait: number;

  leading: boolean;
  trailing: boolean;
  timerId?: ReturnType<typeof setTimeout>;
  result: Result | undefined;
}

function invokeFunc<Args extends unknown[], Result>(
  context: InvokeContext<Args, Result>,
  time: number,
) {
  const args = context.lastArgs;
  if (!args) {
    return context.result;
  }
  const thisArg = context.lastThis;
  context.lastArgs = undefined;
  context.lastThis = undefined;
  context.lastInvokeTime = time;
  context.result = context.func.apply(thisArg, args);
  return context.result;
}

function leadingEdge<Args extends unknown[], Result>(context: InvokeContext<Args, Result>) {
  // Reset any `maxWait` timer.
  context.lastInvokeTime = context.lastCallTime;
  // Start the timer for the trailing edge.
  context.timerId = setTimeout(() => {
    timerExpired(context);
  }, context.wait);
  // Invoke the leading edge.
  return context.leading ? invokeFunc(context, context.lastCallTime) : context.result;
}

function remainingWait<Args extends unknown[], Result>(
  context: InvokeContext<Args, Result>,
  time: number,
) {
  const timeSinceLastCall = time - context.lastCallTime;
  const timeSinceLastInvoke = time - context.lastInvokeTime;
  const timeWaiting = context.wait - timeSinceLastCall;

  return context.maxing
    ? Math.min(timeWaiting, context.maxWait - timeSinceLastInvoke)
    : timeWaiting;
}

function shouldInvoke<Args extends unknown[], Result>(
  context: InvokeContext<Args, Result>,
  time: number,
): boolean {
  const timeSinceLastCall = time - context.lastCallTime;
  const timeSinceLastInvoke = time - context.lastInvokeTime;

  return Boolean(
    context.lastCallTime === 0 ||
      timeSinceLastCall >= context.wait ||
      timeSinceLastCall < 0 ||
      (context.maxWait && timeSinceLastInvoke >= context.maxWait),
  );
}

function timerExpired<Args extends unknown[], Result>(context: InvokeContext<Args, Result>) {
  const time = Date.now();
  if (shouldInvoke(context, time)) {
    return trailingEdge(context, time);
  }
  // Restart the timer.
  context.timerId = setTimeout(
    () => {
      timerExpired(context);
    },
    remainingWait(context, time),
  );
}

function trailingEdge<Args extends unknown[], Result>(
  context: InvokeContext<Args, Result>,
  time: number,
) {
  context.timerId = undefined;

  if (context.trailing && context.lastArgs) {
    return invokeFunc(context, time);
  }
  context.lastArgs = context.lastThis = undefined;
  return context.result;
}

function cancel<Args extends unknown[], Result>(context: InvokeContext<Args, Result>) {
  if (context.timerId !== undefined) {
    clearTimeout(context.timerId);
  }
  context.lastInvokeTime = 0;
  context.lastCallTime = 0;
  context.lastArgs = undefined;
  context.lastThis = undefined;
  context.timerId = undefined;
}

function flush<Args extends unknown[], Result>(context: InvokeContext<Args, Result>) {
  return context.timerId === undefined ? context.result : trailingEdge(context, Date.now());
}

export function debounce<Args extends unknown[], Result>(
  func: (...args: Args) => Result,
  _wait?: number,
  _options?: DebounceSettings | DebounceSettingsLeading,
): {
  (...args: Args): Result | undefined;
  cancel: () => void;
  flush: () => Result | undefined;
} {
  const wait = _wait ?? 0;
  const maxing = _options?.maxWait !== undefined;

  const context: InvokeContext<Args, Result> = {
    func,
    wait,
    maxing,
    maxWait: maxing ? Math.max(_options.maxWait ?? 0, wait) : wait,
    leading: _options?.leading ?? false,
    trailing: _options?.trailing ?? true,
    lastInvokeTime: 0,
    lastCallTime: 0,
    result: undefined,
  };

  function debounced(this: unknown, ...args: Args) {
    const time = Date.now();
    const isInvoking = shouldInvoke(context, time);

    context.lastThis = this;
    context.lastArgs = args;
    context.lastCallTime = time;

    if (isInvoking) {
      if (context.timerId === undefined) {
        return leadingEdge(context);
      }
      if (_options?.maxWait !== undefined) {
        // Handle invocations in a tight loop.
        clearTimeout(context.timerId);
        context.timerId = setTimeout(() => {
          timerExpired(context);
        }, wait);
        return invokeFunc(context, context.lastCallTime);
      }
    }
    if (context.timerId === undefined) {
      context.timerId = setTimeout(() => {
        timerExpired(context);
      }, wait);
    }
    return context.result;
  }

  debounced.cancel = () => {
    cancel(context);
  };
  debounced.flush = () => {
    return flush(context);
  };
  return debounced;
}
