export type EffortDisplayMode = 'bars' | 'label';

export interface EffortChoiceOption {
  readonly id: string;
  readonly label: string;
  readonly description?: string;
  readonly isDefault?: boolean;
}

export interface ResolvedEffortGlyph {
  readonly count: number;
  readonly filled: number;
  readonly special: string | null;
  readonly label: string;
}

const NAMED_LEVELS = new Set(['ultracode', 'max', 'default', 'ultra', 'ultrathink']);
const OFF_LEVELS = new Set(['off', 'none', 'minimal_off']);
const MAX_BARS = 7;

const EFFORT_LABELS: Readonly<Record<string, string>> = {
  none: 'Off',
  off: 'Off',
  minimal: 'Minimal',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  xhigh: 'Extra High',
  max: 'Max',
  ultra: 'Ultra',
  ultrathink: 'Ultrathink',
  default: 'Default',
};

export function formatEffortLabel(id: string): string {
  const key = id.trim().toLowerCase();
  const known = EFFORT_LABELS[key];
  if (known) {
    return known;
  }
  return id.replace(/[_-]+/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function resolveOptionLabel(option: EffortChoiceOption | undefined, fallbackId: string): string {
  if (!option) {
    return formatEffortLabel(fallbackId);
  }
  return option.label.toLowerCase() === option.id.toLowerCase()
    ? formatEffortLabel(option.id)
    : option.label;
}

export function resolveEffortGlyph(
  options: readonly EffortChoiceOption[],
  current: string | undefined,
): ResolvedEffortGlyph | null {
  if (!current || options.length === 0) {
    return null;
  }
  const normalizedCurrent = current.toLowerCase();
  const listed = options.filter((opt) => !NAMED_LEVELS.has(opt.id.toLowerCase()));
  if (listed.length < 2 || listed.length > MAX_BARS) {
    const exact = options.find((opt) => opt.id.toLowerCase() === normalizedCurrent);
    if (!exact) {
      return null;
    }
    const label = resolveOptionLabel(exact, current);
    return { count: 0, filled: 0, special: label, label };
  }
  const lastOption = listed.at(-1);
  const levels =
    lastOption && OFF_LEVELS.has(lastOption.id.toLowerCase()) ? [...listed].reverse() : listed;
  const firstOption = levels[0];
  const startsAtOff = Boolean(firstOption && OFF_LEVELS.has(firstOption.id.toLowerCase()));
  const count = startsAtOff ? levels.length - 1 : levels.length;

  if (NAMED_LEVELS.has(normalizedCurrent)) {
    const exact = options.find((opt) => opt.id.toLowerCase() === normalizedCurrent);
    const label = resolveOptionLabel(exact, current);
    return { count, filled: count, special: label, label };
  }

  const index = levels.findIndex((opt) => opt.id.toLowerCase() === normalizedCurrent);
  if (index < 0) {
    return null;
  }
  const matched = levels[index];
  return {
    count,
    filled: startsAtOff ? index : index + 1,
    special: null,
    label: resolveOptionLabel(matched, current),
  };
}

export function effortBarHeights(count: number, maxBar: number): number[] {
  const step = Math.max(1, Math.round(maxBar / 2 / Math.max(count - 1, 1)));
  return Array.from({ length: count }, (_, index) => maxBar - (count - 1 - index) * step);
}

export function resolveServiceTierSpeed(tierId?: string): {
  readonly fast: boolean;
  readonly ultra: boolean;
} {
  if (!tierId) {
    return { fast: false, ultra: false };
  }
  const lower = tierId.toLowerCase();
  if (lower.includes('ultra') || lower.includes('turbo')) {
    return { fast: true, ultra: true };
  }
  if (lower.includes('fast') || lower.includes('priority') || lower.includes('flex_fast')) {
    return { fast: true, ultra: false };
  }
  return { fast: false, ultra: false };
}

export function findEffortTypeaheadRow(
  container: HTMLElement,
  key: string,
): HTMLElement | undefined {
  if (key.length !== 1 || key.trim() === '') {
    return undefined;
  }
  const rows = Array.from(
    container.querySelectorAll<HTMLElement>('[data-effort-row="true"]:not([aria-disabled="true"])'),
  );
  if (rows.length === 0) {
    return undefined;
  }
  const index = rows.indexOf(document.activeElement as HTMLElement);
  const rotated = [...rows.slice(index + 1), ...rows.slice(0, index + 1)];
  const lower = key.toLowerCase();
  return rotated.find((row) => row.dataset.effortLabel?.toLowerCase().startsWith(lower));
}
