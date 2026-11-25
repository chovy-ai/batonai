import { useMemo, useSyncExternalStore } from 'react';

export type ThemeMode = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';
export type ThemeAccent = 'ocean' | 'indigo' | 'violet' | 'emerald' | 'amber' | 'rose';

export const THEME_MODES: readonly ThemeMode[] = ['system', 'light', 'dark'] as const;
export const THEME_ACCENTS: readonly ThemeAccent[] = [
  'ocean',
  'indigo',
  'violet',
  'emerald',
  'amber',
  'rose',
] as const;

export const DEFAULT_THEME_MODE: ThemeMode = 'system';
export const DEFAULT_THEME_ACCENT: ThemeAccent = 'ocean';

export const THEME_MODE_STORAGE_KEY = 'batonai.ui.themeMode.v1';
export const THEME_ACCENT_STORAGE_KEY = 'batonai.ui.themeAccent.v1';

export interface ThemeSnapshot {
  readonly mode: ThemeMode;
  readonly resolvedTheme: ResolvedTheme;
  readonly accent: ThemeAccent;
}

export interface ThemeManagerOptions {
  readonly storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
  readonly target?: HTMLElement | null;
  readonly matchMedia?: ((query: string) => MediaQueryList) | null;
}

export interface ThemeManager {
  getSnapshot(): ThemeSnapshot;
  setMode(mode: ThemeMode): void;
  setAccent(accent: ThemeAccent): void;
  cycleAccent(): ThemeAccent;
  toggleMode(): ThemeMode;
  subscribe(listener: () => void): () => void;
  init(): () => void;
}

const modeSet = new Set<string>(THEME_MODES);
const accentSet = new Set<string>(THEME_ACCENTS);

export function isThemeMode(value: unknown): value is ThemeMode {
  return typeof value === 'string' && modeSet.has(value);
}

export function isThemeAccent(value: unknown): value is ThemeAccent {
  return typeof value === 'string' && accentSet.has(value);
}

function defaultStorage(): Pick<Storage, 'getItem' | 'setItem'> | undefined {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore restricted storage access.
  }
  return undefined;
}

function readStored<T extends string>(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null | undefined,
  key: string,
  guard: (value: unknown) => value is T,
): T | undefined {
  if (!storage) {
    return undefined;
  }
  try {
    const raw = storage.getItem(key);
    return guard(raw) ? raw : undefined;
  } catch {
    return undefined;
  }
}

function writeStored(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null | undefined,
  key: string,
  value: string,
): void {
  if (!storage) {
    return;
  }
  try {
    storage.setItem(key, value);
  } catch {
    // Ignore private-mode or quota errors.
  }
}

/** Creates a reactive theme & accent-token manager synchronized with DOM data attributes. */
export function createThemeManager(options: ThemeManagerOptions = {}): ThemeManager {
  const resolveStorage = () => (options.storage === undefined ? defaultStorage() : options.storage);
  const resolveTarget = () =>
    options.target === undefined
      ? typeof document !== 'undefined'
        ? document.documentElement
        : null
      : options.target;
  const resolveMatchMedia = () =>
    options.matchMedia === undefined
      ? typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia.bind(window)
        : null
      : options.matchMedia;

  const readSystemDark = (): boolean => {
    const mm = resolveMatchMedia();
    return mm ? mm('(prefers-color-scheme: dark)').matches : false;
  };

  let mode: ThemeMode =
    readStored(resolveStorage(), THEME_MODE_STORAGE_KEY, isThemeMode) ?? DEFAULT_THEME_MODE;
  let accent: ThemeAccent =
    readStored(resolveStorage(), THEME_ACCENT_STORAGE_KEY, isThemeAccent) ?? DEFAULT_THEME_ACCENT;
  let systemDark = readSystemDark();

  const computeResolved = (): ResolvedTheme => {
    if (mode === 'system') {
      return systemDark ? 'dark' : 'light';
    }
    return mode;
  };

  let snapshot: ThemeSnapshot = {
    mode,
    resolvedTheme: computeResolved(),
    accent,
  };

  const listeners = new Set<() => void>();

  const applyDom = (next: ThemeSnapshot) => {
    const target = resolveTarget();
    if (!target) {
      return;
    }
    target.dataset.theme = next.resolvedTheme;
    if (next.accent === DEFAULT_THEME_ACCENT) {
      delete target.dataset.accent;
    } else {
      target.dataset.accent = next.accent;
    }
  };

  const update = () => {
    const resolvedTheme = computeResolved();
    const changed =
      snapshot.mode !== mode ||
      snapshot.resolvedTheme !== resolvedTheme ||
      snapshot.accent !== accent;
    snapshot = { mode, resolvedTheme, accent };
    applyDom(snapshot);
    if (changed) {
      for (const listener of listeners) {
        listener();
      }
    }
  };

  const setMode = (next: ThemeMode) => {
    if (!isThemeMode(next)) {
      return;
    }
    mode = next;
    writeStored(resolveStorage(), THEME_MODE_STORAGE_KEY, next);
    update();
  };

  const setAccent = (next: ThemeAccent) => {
    if (!isThemeAccent(next)) {
      return;
    }
    accent = next;
    writeStored(resolveStorage(), THEME_ACCENT_STORAGE_KEY, next);
    update();
  };

  const cycleAccent = (): ThemeAccent => {
    const index = THEME_ACCENTS.indexOf(accent);
    const next = THEME_ACCENTS[(index + 1) % THEME_ACCENTS.length] ?? DEFAULT_THEME_ACCENT;
    setAccent(next);
    return next;
  };

  const toggleMode = (): ThemeMode => {
    const next: ThemeMode = snapshot.resolvedTheme === 'dark' ? 'light' : 'dark';
    setMode(next);
    return next;
  };

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  const init = () => {
    const storedMode = readStored(resolveStorage(), THEME_MODE_STORAGE_KEY, isThemeMode);
    if (storedMode) {
      mode = storedMode;
    }
    const storedAccent = readStored(resolveStorage(), THEME_ACCENT_STORAGE_KEY, isThemeAccent);
    if (storedAccent) {
      accent = storedAccent;
    }
    const mm = resolveMatchMedia();
    const mediaQuery = mm ? mm('(prefers-color-scheme: dark)') : null;
    systemDark = mediaQuery?.matches ?? false;
    update();

    if (!mediaQuery) {
      return () => {};
    }
    const onMediaChange = (event: MediaQueryListEvent) => {
      systemDark = event.matches;
      update();
    };
    mediaQuery.addEventListener('change', onMediaChange);
    return () => {
      mediaQuery.removeEventListener('change', onMediaChange);
    };
  };

  return {
    getSnapshot: () => snapshot,
    setMode,
    setAccent,
    cycleAccent,
    toggleMode,
    subscribe,
    init,
  };
}

/** Shared singleton theme & accent manager for BatonAI renderer surfaces. */
export const themeManager: ThemeManager = createThemeManager();

/** Initializes DOM theme & accent attributes and system dark-mode sync. Returns a disposer. */
export function initTheme(): () => void {
  return themeManager.init();
}

const serverSnapshot: ThemeSnapshot = {
  mode: DEFAULT_THEME_MODE,
  resolvedTheme: 'light',
  accent: DEFAULT_THEME_ACCENT,
};

/** Subscribes a React component to runtime theme mode and accent color tokens. */
export function useTheme() {
  const snapshot = useSyncExternalStore(
    themeManager.subscribe,
    themeManager.getSnapshot,
    () => serverSnapshot,
  );
  return useMemo(
    () => ({
      ...snapshot,
      modes: THEME_MODES,
      accents: THEME_ACCENTS,
      setMode: themeManager.setMode,
      setAccent: themeManager.setAccent,
      cycleAccent: themeManager.cycleAccent,
      toggleMode: themeManager.toggleMode,
    }),
    [snapshot],
  );
}
