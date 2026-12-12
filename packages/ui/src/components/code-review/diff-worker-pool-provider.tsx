import { useWorkerPool, WorkerPoolContext } from '@pierre/diffs/react';
import { WorkerPoolManager as DiffWorkerPool } from '@pierre/diffs/worker';
import { memo, type ReactNode, useEffect, useState, useSyncExternalStore } from 'react';
import { themeManager } from '../../theme/theme';
import { PREFERRED_HIGHLIGHTER, resolveDiffThemeName } from './diff-theme';

const DIFF_WORKER_IDLE_TTL_MS = 120_000;

type DiffWorkerConstructor = new () => Worker;

interface SharedPoolEntry {
  readonly pool: DiffWorkerPool;
  readonly unsubscribeTheme: () => void;
  consumers: number;
  idleTimer: ReturnType<typeof setTimeout> | undefined;
}

let sharedWorkerPool: SharedPoolEntry | undefined;
let cachedWorkerCtor: DiffWorkerConstructor | undefined;
let workerLoadPromise: Promise<void> | undefined;
let workerLoadFailed = false;
const pendingListeners = new Set<() => void>();

function resolveWorkerPoolSize(): number {
  const cores =
    typeof navigator === 'undefined' ? 4 : Math.max(1, navigator.hardwareConcurrency || 4);
  return Math.max(2, Math.min(6, Math.floor(cores / 2)));
}

function applyPoolTheme(pool: DiffWorkerPool): void {
  const themeName = resolveDiffThemeName(themeManager.getSnapshot().resolvedTheme);
  void (async () => {
    try {
      const current = pool.getDiffRenderOptions();
      if (current.theme === themeName) {
        return;
      }
      await pool.setRenderOptions({ ...current, theme: themeName });
    } catch {
      // Ignore worker theme synchronization errors when workers are unavailable.
    }
  })();
}

function flushPendingListeners(): void {
  const listeners = [...pendingListeners];
  pendingListeners.clear();
  for (const listener of listeners) {
    listener();
  }
}

function ensureWorkerCtorLoaded(): void {
  if (cachedWorkerCtor || workerLoadPromise || workerLoadFailed) {
    return;
  }
  workerLoadPromise = import('@pierre/diffs/worker/worker.js?worker')
    .then((mod) => {
      cachedWorkerCtor = mod.default;
      flushPendingListeners();
    })
    .catch(() => {
      workerLoadFailed = true;
      workerLoadPromise = undefined;
      flushPendingListeners();
    });
}

function createSharedWorkerPool(WorkerCtor: DiffWorkerConstructor): SharedPoolEntry {
  const themeName = resolveDiffThemeName(themeManager.getSnapshot().resolvedTheme);
  const pool = new DiffWorkerPool(
    {
      workerFactory: () => new WorkerCtor(),
      poolSize: resolveWorkerPoolSize(),
      totalASTLRUCacheSize: 240,
    },
    {
      theme: themeName,
      preferredHighlighter: PREFERRED_HIGHLIGHTER,
      tokenizeMaxLineLength: 1_000,
      useTokenTransformer: true,
    },
  );
  const unsubscribeTheme = themeManager.subscribe(() => applyPoolTheme(pool));
  return {
    pool,
    unsubscribeTheme,
    consumers: 0,
    idleTimer: undefined,
  };
}

function subscribeSharedWorkerPool(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof Worker === 'undefined' || workerLoadFailed) {
    return () => {};
  }
  let entry: SharedPoolEntry | undefined;
  let active = true;

  const attachPool = () => {
    if (!active || entry) {
      return;
    }
    if (!cachedWorkerCtor) {
      onStoreChange();
      return;
    }
    sharedWorkerPool ??= createSharedWorkerPool(cachedWorkerCtor);
    entry = sharedWorkerPool;
    clearTimeout(entry.idleTimer);
    entry.idleTimer = undefined;
    entry.consumers += 1;
    onStoreChange();
  };

  if (cachedWorkerCtor) {
    attachPool();
  } else {
    pendingListeners.add(attachPool);
    ensureWorkerCtorLoaded();
  }

  return () => {
    active = false;
    pendingListeners.delete(attachPool);
    if (!entry) {
      return;
    }
    entry.consumers -= 1;
    if (entry.consumers !== 0) {
      return;
    }
    const target = entry;
    target.idleTimer = setTimeout(() => {
      target.idleTimer = undefined;
      target.unsubscribeTheme();
      target.pool.terminate();
      if (sharedWorkerPool === target) {
        sharedWorkerPool = undefined;
      }
    }, DIFF_WORKER_IDLE_TTL_MS);
  };
}

function getPoolSnapshot(): DiffWorkerPool | undefined {
  return sharedWorkerPool?.pool;
}

function getServerPoolSnapshot(): DiffWorkerPool | undefined {
  return undefined;
}

export function useDiffWorkerPoolReady(): boolean {
  const workerPool = useWorkerPool();
  const [readyPool, setReadyPool] = useState<DiffWorkerPool>();
  const unavailable =
    typeof window === 'undefined' || typeof Worker === 'undefined' || workerLoadFailed;
  const ready = unavailable
    ? true
    : workerPool
      ? readyPool === workerPool || workerPool.isInitialized() || !workerPool.isWorkingPool()
      : false;

  useEffect(() => {
    if (ready || !workerPool) {
      return;
    }
    let mounted = true;
    const finish = () => {
      if (mounted) {
        setReadyPool(workerPool);
      }
    };
    void workerPool.initialize().then(finish, finish);
    return () => {
      mounted = false;
    };
  }, [ready, workerPool]);

  return ready;
}

export interface DiffWorkerPoolProviderProps {
  readonly children?: ReactNode;
}

export const DiffWorkerPoolProvider = memo(function DiffWorkerPoolProvider({
  children,
}: DiffWorkerPoolProviderProps) {
  const workerPool = useSyncExternalStore(
    subscribeSharedWorkerPool,
    getPoolSnapshot,
    getServerPoolSnapshot,
  );
  return <WorkerPoolContext value={workerPool}>{children}</WorkerPoolContext>;
});
