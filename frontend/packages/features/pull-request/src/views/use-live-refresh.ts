import { usePersistCallback } from '@batonai/ui';
import { useEffect, useId } from 'react';

export const LIVE_REFRESH_MIN_INTERVAL_MS = 10_000;
const LIVE_REFRESH_INTERVAL_MS = 5 * 60_000;
const LIVE_REFRESH_IDLE_AFTER_MS = 6 * 60_000;

const lastRefreshedAtByView = new Map<string, number>();

let lastInteractedAt = 0;
const interactionWatchers = new Set<() => void>();
const INTERACTION_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel'] as const;

function noteInteraction(): void {
  const now = Date.now();
  const wasIdle = now - lastInteractedAt >= LIVE_REFRESH_IDLE_AFTER_MS;
  lastInteractedAt = now;
  if (wasIdle) {
    for (const resume of interactionWatchers) {
      resume();
    }
  }
}

function watchInteraction(resume: () => void): () => void {
  if (typeof document === 'undefined') {
    return () => {};
  }
  if (interactionWatchers.size === 0) {
    lastInteractedAt = Date.now();
    for (const event of INTERACTION_EVENTS) {
      document.addEventListener(event, noteInteraction, { passive: true });
    }
  }
  interactionWatchers.add(resume);
  return () => {
    interactionWatchers.delete(resume);
    if (interactionWatchers.size > 0) {
      return;
    }
    for (const event of INTERACTION_EVENTS) {
      document.removeEventListener(event, noteInteraction);
    }
  };
}

export interface UseLiveRefreshOptions {
  readonly enabled?: boolean;
  readonly key?: string;
  readonly intervalMs?: number | null;
  readonly refreshOnShow?: boolean;
}

export function useLiveRefresh(
  refresh: (() => boolean | undefined) | null,
  options: UseLiveRefreshOptions = {},
): void {
  const {
    enabled = true,
    key,
    intervalMs = LIVE_REFRESH_INTERVAL_MS,
    refreshOnShow = false,
  } = options;
  const fallbackId = useId();
  const viewId = key ?? fallbackId;

  const runRefresh = usePersistCallback((id: string, now: number) => {
    if (refresh !== null && refresh() !== false) {
      lastRefreshedAtByView.set(id, now);
    }
  });

  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    const isVisible = () => document.visibilityState === 'visible';
    const shouldRefresh = (now: number, lastRefreshedAt: number) =>
      isVisible() && now - lastRefreshedAt >= LIVE_REFRESH_MIN_INTERVAL_MS;

    const onArrival = () => {
      const now = Date.now();
      if (now - lastInteractedAt >= LIVE_REFRESH_IDLE_AFTER_MS) {
        return;
      }
      const lastRefreshedAt = lastRefreshedAtByView.get(viewId);
      if (lastRefreshedAt === undefined) {
        if (refreshOnShow) {
          if (isVisible()) {
            runRefresh(viewId, now);
          }
        } else {
          lastRefreshedAtByView.set(viewId, now);
        }
        return;
      }
      if (shouldRefresh(now, lastRefreshedAt)) {
        runRefresh(viewId, now);
      }
    };

    const onInterval = () => {
      const now = Date.now();
      const lastRefreshedAt = lastRefreshedAtByView.get(viewId) ?? now;
      if (
        now - lastInteractedAt < LIVE_REFRESH_IDLE_AFTER_MS &&
        shouldRefresh(now, lastRefreshedAt)
      ) {
        runRefresh(viewId, now);
      }
    };

    let timer: ReturnType<typeof setInterval> | undefined;
    const syncTimer = () => {
      if (timer !== undefined) {
        clearInterval(timer);
      }
      timer = isVisible() && intervalMs !== null ? setInterval(onInterval, intervalMs) : undefined;
    };

    const onVisibilityChange = () => {
      onArrival();
      syncTimer();
    };

    const stopWatching = watchInteraction(() => {
      onArrival();
      syncTimer();
    });

    if (refreshOnShow) {
      const now = Date.now();
      const lastRefreshedAt = lastRefreshedAtByView.get(viewId);
      if (lastRefreshedAt === undefined || now - lastRefreshedAt >= LIVE_REFRESH_MIN_INTERVAL_MS) {
        runRefresh(viewId, now);
      }
    } else {
      onArrival();
    }

    syncTimer();
    window.addEventListener('focus', onArrival);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      if (timer !== undefined) {
        clearInterval(timer);
      }
      window.removeEventListener('focus', onArrival);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      stopWatching();
    };
  }, [enabled, intervalMs, refreshOnShow, viewId]);
}
