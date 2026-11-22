import type { TabStorage } from '../ui-configuration.interface';
import type { TabHistory } from './tab-router';

const key = 'batonai.ui.tabs.v1';

export interface SavedTabs {
  readonly tabs: readonly TabHistory[];
  readonly active: number;
}

function restoreTab(value: unknown, accepts: (path: string) => boolean): TabHistory | undefined {
  if (
    !value ||
    typeof value !== 'object' ||
    !('entries' in value) ||
    !Array.isArray(value.entries)
  ) {
    return undefined;
  }
  const index =
    'index' in value && typeof value.index === 'number' && Number.isSafeInteger(value.index)
      ? value.index
      : 0;
  const entries: string[] = [];
  let restoredIndex = 0;
  for (const [position, path] of value.entries.entries()) {
    if (typeof path === 'string' && accepts(path)) {
      if (position <= index) {
        restoredIndex = entries.length;
      }
      entries.push(path);
    }
  }
  const persistenceKey =
    'persistenceKey' in value && typeof value.persistenceKey === 'string'
      ? value.persistenceKey
      : undefined;
  return entries.length ? { entries, index: restoredIndex, persistenceKey } : undefined;
}

export function loadSavedTabs(
  getStorage: () => TabStorage | undefined,
  accepts: (path: string) => boolean,
): SavedTabs | undefined {
  try {
    const stored = getStorage()?.getItem(key);
    const saved: unknown = stored ? JSON.parse(stored) : undefined;
    if (!saved || typeof saved !== 'object' || !('tabs' in saved) || !Array.isArray(saved.tabs)) {
      return undefined;
    }
    return normalizeTabs(saved.tabs, 'active' in saved ? saved.active : 0, accepts);
  } catch {
    return undefined;
  }
}

function normalizeTabs(
  values: readonly unknown[],
  selected: unknown,
  accepts: (path: string) => boolean,
): SavedTabs | undefined {
  const tabs: TabHistory[] = [];
  let active = 0;
  for (const [position, value] of values.entries()) {
    const tab = restoreTab(value, accepts);
    if (tab) {
      if (typeof selected === 'number' && position <= selected) {
        active = tabs.length;
      }
      tabs.push(tab);
    }
  }
  return tabs.length ? { tabs, active } : undefined;
}

export function saveTabs(
  getStorage: () => TabStorage | undefined,
  { tabs, active }: SavedTabs,
  accepts: (path: string) => boolean,
): void {
  try {
    getStorage()?.setItem(
      key,
      JSON.stringify(normalizeTabs(tabs, active, accepts) ?? { tabs: [], active: 0 }),
    );
  } catch {
    // A storage failure leaves the live tabs usable for this session.
  }
}
