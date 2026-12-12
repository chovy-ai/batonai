import type { CommandPaletteGroup, CommandPaletteItem } from './command-palette-types';

export interface FilteredCommandGroup {
  readonly id: string;
  readonly label: string;
  readonly items: readonly CommandPaletteItem[];
}

export interface CommandQueryParseResult {
  readonly commandOnly: boolean;
  readonly searchText: string;
}

export function parseCommandQuery(rawQuery: string, isRootView: boolean): CommandQueryParseResult {
  const trimmedStart = rawQuery.trimStart();
  if (isRootView && trimmedStart.startsWith('>')) {
    return {
      commandOnly: true,
      searchText: trimmedStart.slice(1).trim(),
    };
  }
  return {
    commandOnly: false,
    searchText: rawQuery.trim(),
  };
}

function scoreText(text: string, term: string): number {
  const lower = text.toLowerCase();
  if (lower === term) {
    return 100;
  }
  if (lower.startsWith(term)) {
    return 80;
  }
  const index = lower.indexOf(term);
  if (index >= 0) {
    return 60 - Math.min(index, 30);
  }
  // Subsequence fuzzy match
  let qi = 0;
  let score = 0;
  let consecutive = 0;
  for (let i = 0; i < lower.length && qi < term.length; i++) {
    if (lower[i] === term[qi]) {
      qi++;
      consecutive++;
      score += 4 + consecutive * 2;
    } else {
      consecutive = 0;
    }
  }
  return qi === term.length ? score : -1;
}

function scoreItem(item: CommandPaletteItem, terms: readonly string[]): number {
  const haystacks = [item.title, item.description ?? '', ...(item.searchTerms ?? [])].filter(
    Boolean,
  );
  let total = 0;
  for (const term of terms) {
    let best = -1;
    for (let idx = 0; idx < haystacks.length; idx++) {
      const candidate = scoreText(haystacks[idx] ?? '', term);
      if (candidate >= 0) {
        const weighted = idx === 0 ? candidate + 25 : candidate;
        if (weighted > best) {
          best = weighted;
        }
      }
    }
    if (best < 0) {
      return -1;
    }
    total += best;
  }
  return total;
}

export function filterCommandGroups(
  groups: readonly CommandPaletteGroup[],
  rawQuery: string,
  isRootView: boolean,
): {
  readonly groups: readonly FilteredCommandGroup[];
  readonly flatItems: readonly CommandPaletteItem[];
  readonly commandOnly: boolean;
  readonly searchText: string;
} {
  const { commandOnly, searchText } = parseCommandQuery(rawQuery, isRootView);
  const terms = searchText
    .toLowerCase()
    .split(/\s+/)
    .filter((term) => term.length > 0);

  const filteredGroups: FilteredCommandGroup[] = [];
  const flatItems: CommandPaletteItem[] = [];

  for (const group of groups) {
    const candidates = commandOnly
      ? group.items.filter((item) => item.kind === 'action' || item.kind === 'submenu')
      : group.items;

    const matched =
      terms.length === 0
        ? candidates
        : candidates
            .map((item) => ({ item, score: scoreItem(item, terms) }))
            .filter((entry) => entry.score >= 0)
            .sort((left, right) => right.score - left.score)
            .map((entry) => entry.item);

    if (matched.length > 0) {
      filteredGroups.push({
        id: group.id,
        label: group.label,
        items: matched,
      });
      flatItems.push(...matched);
    }
  }

  return { groups: filteredGroups, flatItems, commandOnly, searchText };
}
