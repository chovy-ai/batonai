import type { MemoryOwnerKind, Provider } from '../memory/memory.interface';

export const OWNER_KIND_ORDER: readonly MemoryOwnerKind[] = ['user', 'repository', 'agent'];
export const AUTO_OPTION_VALUE = '__auto__';
export const DREAMING_HOURS = Array.from({ length: 24 }, (_, idx) => idx);
export const REASONING_EFFORTS = ['low', 'medium', 'high'] as const;

export function isKnownProvider(value: string): value is Provider {
  return value === 'claude' || value === 'codex' || value === 'antigravity';
}

export function formatMemoryBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatMemoryTime(iso?: string): string {
  if (!iso) {
    return '—';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatScheduleHour(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

export function storeKeyOf(ownerKind: MemoryOwnerKind, ownerId: string): string {
  return `${ownerKind}:${ownerId}`;
}
