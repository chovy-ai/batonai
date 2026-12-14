import {
  DEFAULT_LOCALE,
  i18n,
  type Locale,
  type MessageParams,
  type ScopedTranslator,
  SUPPORTED_LOCALES,
} from '@batonai/bedrock/i18n';
import { useMemo, useSyncExternalStore } from 'react';

const getServerSnapshot = (): Locale => DEFAULT_LOCALE;

/** Subscribes a React component to runtime locale changes. */
export function useLocale(): Locale {
  return useSyncExternalStore(i18n.subscribe, i18n.getSnapshot, getServerSnapshot);
}

/** Exposes reactive locale state and switching helpers for UI controls. */
export function useI18n() {
  const locale = useLocale();
  return useMemo(
    () => ({
      locale,
      locales: SUPPORTED_LOCALES,
      setLocale: i18n.setLocale,
      toggleLocale: i18n.toggleLocale,
      t: (key: string, params?: MessageParams) => i18n.t(key, params),
    }),
    [locale],
  );
}

/** Subscribes to runtime locale changes and returns a typed translator for a module catalog. */
export function useTranslator<K extends string>(
  translator: ScopedTranslator<K>,
): (key: K, params?: MessageParams) => string {
  const locale = useLocale();
  return useMemo(
    () => (key: K, params?: MessageParams) => {
      void locale;
      return translator.t(key, params);
    },
    [locale, translator],
  );
}
