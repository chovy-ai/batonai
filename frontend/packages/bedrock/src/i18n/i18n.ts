export type Locale = 'zh-CN' | 'en-US';

export interface LocaleDescriptor {
  readonly code: Locale;
  readonly label: string;
  readonly nativeLabel: string;
}

export const DEFAULT_LOCALE: Locale = 'zh-CN';

export const SUPPORTED_LOCALES: readonly LocaleDescriptor[] = [
  { code: 'zh-CN', label: 'Chinese (Simplified)', nativeLabel: '简体中文' },
  { code: 'en-US', label: 'English', nativeLabel: 'English' },
] as const;

export const LOCALE_STORAGE_KEY = 'batonai.ui.locale.v1';

export type MessageParams = Readonly<Record<string, string | number>>;
export type MessageCatalog = Readonly<Record<string, string>>;

export type LocaleCatalogs<K extends string = string> = {
  readonly [L in Locale]: Readonly<Record<K, string>>;
};

export interface I18nRuntimeOptions {
  readonly defaultLocale?: Locale;
  readonly storageKey?: string;
  readonly storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
  readonly syncDocument?: boolean;
}

export interface I18nRuntime {
  getLocale(): Locale;
  getSnapshot(): Locale;
  setLocale(locale: Locale): void;
  toggleLocale(): Locale;
  subscribe(listener: () => void): () => void;
  registerMessages<K extends string>(namespace: string, catalogs: LocaleCatalogs<K>): void;
  t(key: string, params?: MessageParams): string;
  has(key: string, locale?: Locale): boolean;
  init(): Locale;
}

export interface ScopedTranslator<K extends string> {
  readonly namespace: string;
  readonly keys: readonly K[];
  t(key: K, params?: MessageParams): string;
  getLocale(): Locale;
}

const supportedSet = new Set<string>(SUPPORTED_LOCALES.map((item) => item.code));

export function isSupportedLocale(value: unknown): value is Locale {
  return typeof value === 'string' && supportedSet.has(value);
}

export function normalizeLocale(value: string | null | undefined): Locale | undefined {
  if (!value) {
    return undefined;
  }
  if (isSupportedLocale(value)) {
    return value;
  }
  const lower = value.toLowerCase();
  if (lower.startsWith('zh')) {
    return 'zh-CN';
  }
  if (lower.startsWith('en')) {
    return 'en-US';
  }
  return undefined;
}

function getDefaultStorage(): Pick<Storage, 'getItem' | 'setItem'> | undefined {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore restricted storage access.
  }
  return undefined;
}

function interpolate(template: string, params?: MessageParams): string {
  if (!params) {
    return template;
  }
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name: string) => {
    const value = params[name];
    return value === undefined ? match : String(value);
  });
}

function readStoredLocale(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null | undefined,
  storageKey: string,
): Locale | undefined {
  if (!storage) {
    return undefined;
  }
  try {
    return normalizeLocale(storage.getItem(storageKey));
  } catch {
    return undefined;
  }
}

function writeStoredLocale(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null | undefined,
  storageKey: string,
  locale: Locale,
): void {
  if (!storage) {
    return;
  }
  try {
    storage.setItem(storageKey, locale);
  } catch {
    // Ignore quota or private-mode storage errors.
  }
}

function syncDocumentLang(locale: Locale): void {
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = locale;
  }
}

/** Creates an isolated runtime i18n store with namespaced catalogs and reactive locale updates. */
export function createI18nRuntime(options: I18nRuntimeOptions = {}): I18nRuntime {
  const defaultLocale = options.defaultLocale ?? DEFAULT_LOCALE;
  const storageKey = options.storageKey ?? LOCALE_STORAGE_KEY;
  const resolveStorage = () =>
    options.storage === undefined ? getDefaultStorage() : options.storage;
  const syncDocument = options.syncDocument ?? true;

  const catalogs: Record<Locale, Map<string, string>> = {
    'zh-CN': new Map(),
    'en-US': new Map(),
  };
  const listeners = new Set<() => void>();
  let currentLocale: Locale = readStoredLocale(resolveStorage(), storageKey) ?? defaultLocale;

  const notify = () => {
    for (const listener of listeners) {
      listener();
    }
  };

  const getLocale = () => currentLocale;

  const setLocale = (next: Locale) => {
    if (!isSupportedLocale(next) || next === currentLocale) {
      if (syncDocument) {
        syncDocumentLang(currentLocale);
      }
      return;
    }
    currentLocale = next;
    writeStoredLocale(resolveStorage(), storageKey, next);
    if (syncDocument) {
      syncDocumentLang(next);
    }
    notify();
  };

  const toggleLocale = (): Locale => {
    const index = SUPPORTED_LOCALES.findIndex((item) => item.code === currentLocale);
    const next = SUPPORTED_LOCALES[(index + 1) % SUPPORTED_LOCALES.length]?.code ?? defaultLocale;
    setLocale(next);
    return next;
  };

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  const registerMessages = <K extends string>(
    namespace: string,
    localeCatalogs: LocaleCatalogs<K>,
  ) => {
    const prefix = namespace ? `${namespace}.` : '';
    for (const locale of Object.keys(catalogs) as Locale[]) {
      const target = catalogs[locale];
      const entries = localeCatalogs[locale];
      for (const [key, value] of Object.entries(entries) as [string, string][]) {
        target.set(`${prefix}${key}`, value);
      }
    }
  };

  const t = (key: string, params?: MessageParams): string => {
    const template =
      catalogs[currentLocale].get(key) ??
      catalogs[defaultLocale].get(key) ??
      catalogs['en-US'].get(key) ??
      key;
    return interpolate(template, params);
  };

  const has = (key: string, locale: Locale = currentLocale): boolean => {
    return catalogs[locale].has(key);
  };

  const init = (): Locale => {
    const stored = readStoredLocale(resolveStorage(), storageKey);
    if (stored && stored !== currentLocale) {
      currentLocale = stored;
      notify();
    }
    if (syncDocument) {
      syncDocumentLang(currentLocale);
    }
    return currentLocale;
  };

  return {
    getLocale,
    getSnapshot: getLocale,
    setLocale,
    toggleLocale,
    subscribe,
    registerMessages,
    t,
    has,
    init,
  };
}

/** Shared singleton i18n runtime used across UI, features, and host apps. */
export const i18n: I18nRuntime = createI18nRuntime();

/** Initializes document language and restores persisted locale preference. */
export function initLocale(): Locale {
  return i18n.init();
}

/**
 * Registers a type-safe message catalog for a module namespace and returns a scoped translator.
 * TypeScript enforces that every locale provides the exact same set of keys.
 */
export function defineMessages<const T extends MessageCatalog>(
  namespace: string,
  catalogs: {
    readonly 'zh-CN': T;
    readonly 'en-US': Readonly<Record<keyof T & string, string>>;
  },
  runtime: I18nRuntime = i18n,
): ScopedTranslator<keyof T & string> {
  type Key = keyof T & string;
  runtime.registerMessages(namespace, catalogs);
  const prefix = namespace ? `${namespace}.` : '';
  const keys = Object.keys(catalogs['zh-CN']) as Key[];
  return {
    namespace,
    keys,
    t: (key: Key, params?: MessageParams) => runtime.t(`${prefix}${key}`, params),
    getLocale: () => runtime.getLocale(),
  };
}
