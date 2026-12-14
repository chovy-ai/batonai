import type { IAppStorageService } from '@batonai/infra';
import { describe, expect, it } from 'vitest';
import { DEFAULT_USER_PREFERENCES } from '../contract/preferences-data.interface';
import { PreferencesDataService } from './preferences-data-service';

function createMemoryStorage(): IAppStorageService {
  const map = new Map<string, string>();
  return {
    _serviceBrand: undefined,
    read: (key) => map.get(key) ?? null,
    write: (key, value) => {
      map.set(key, value);
    },
    remove: (key) => {
      map.delete(key);
    },
  };
}

describe('PreferencesDataService', () => {
  it('returns defaults when storage is empty or malformed', () => {
    const storage = createMemoryStorage();
    const service = new PreferencesDataService(storage);
    expect(service.readPreferences()).toEqual(DEFAULT_USER_PREFERENCES);

    storage.write('batonai.preferences.v1', '{invalid');
    expect(service.readPreferences()).toEqual(DEFAULT_USER_PREFERENCES);

    storage.write('batonai.preferences.v1', JSON.stringify({ appearanceContrast: 999 }));
    expect(service.readPreferences()).toEqual(DEFAULT_USER_PREFERENCES);
  });

  it('merges partial stored values with defaults and persists updates', () => {
    const storage = createMemoryStorage();
    storage.write(
      'batonai.preferences.v1',
      JSON.stringify({ chatWidth: 'wide', diffColorScheme: 'blue-orange' }),
    );
    const service = new PreferencesDataService(storage);
    expect(service.readPreferences()).toEqual({
      ...DEFAULT_USER_PREFERENCES,
      chatWidth: 'wide',
      diffColorScheme: 'blue-orange',
    });

    const next = {
      ...DEFAULT_USER_PREFERENCES,
      glassOpacity: 95,
      timestampFormat: '24-hour' as const,
      diffLayout: 'split' as const,
    };
    service.savePreferences(next);
    expect(service.readPreferences()).toEqual(next);

    expect(service.resetPreferences()).toEqual(DEFAULT_USER_PREFERENCES);
    expect(service.readPreferences()).toEqual(DEFAULT_USER_PREFERENCES);
  });
});
