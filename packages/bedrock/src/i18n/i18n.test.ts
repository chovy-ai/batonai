import { describe, expect, it, vi } from 'vitest';
import { createI18nRuntime, defineMessages, normalizeLocale } from './i18n';

function createMemoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
}

describe('i18n runtime', () => {
  it('registers namespaced catalogs and resolves keys for the active locale', () => {
    const storage = createMemoryStorage();
    const runtime = createI18nRuntime({ storage, syncDocument: false });
    const messages = defineMessages(
      'sample',
      {
        'zh-CN': {
          greeting: '你好，{name}',
          count: '共 {count} 条',
        },
        'en-US': {
          greeting: 'Hello, {name}',
          count: '{count} items',
        },
      },
      runtime,
    );

    expect(messages.t('greeting', { name: 'BatonAI' })).toBe('你好，BatonAI');
    expect(runtime.t('sample.count', { count: 3 })).toBe('共 3 条');

    runtime.setLocale('en-US');
    expect(messages.t('greeting', { name: 'BatonAI' })).toBe('Hello, BatonAI');
    expect(runtime.t('sample.count', { count: 3 })).toBe('3 items');
  });

  it('persists locale selection and notifies subscribers on change', () => {
    const storage = createMemoryStorage();
    const runtime = createI18nRuntime({ storage, syncDocument: false });
    const listener = vi.fn();
    const unsubscribe = runtime.subscribe(listener);

    runtime.setLocale('en-US');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(runtime.getLocale()).toBe('en-US');

    const restored = createI18nRuntime({ storage, syncDocument: false });
    expect(restored.getLocale()).toBe('en-US');

    runtime.toggleLocale();
    expect(runtime.getLocale()).toBe('zh-CN');
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    runtime.setLocale('en-US');
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('falls back gracefully for missing keys and unknown placeholders', () => {
    const runtime = createI18nRuntime({ storage: null, syncDocument: false });
    runtime.registerMessages('test', {
      'zh-CN': { onlyZh: '仅中文 {missing}' },
      'en-US': { onlyZh: 'Only EN {missing}' },
    });

    expect(runtime.t('unknown.key')).toBe('unknown.key');
    expect(runtime.t('test.onlyZh', {})).toBe('仅中文 {missing}');
  });

  it('normalizes browser locale tags', () => {
    expect(normalizeLocale('zh-Hans-CN')).toBe('zh-CN');
    expect(normalizeLocale('en-GB')).toBe('en-US');
    expect(normalizeLocale('fr-FR')).toBeUndefined();
  });
});
