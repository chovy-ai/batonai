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

export interface CommandMatchSegment {
  readonly key: string;
  readonly text: string;
  readonly matched: boolean;
}

const WORD_BOUNDARY_RE = /[\s/\-_:.]/;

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

function isWordBoundary(text: string, index: number): boolean {
  return index === 0 || WORD_BOUNDARY_RE.test(text[index - 1] ?? '');
}

function findWordBoundaryIndex(lower: string, term: string): number {
  let start = 0;
  while (start < lower.length) {
    const idx = lower.indexOf(term, start);
    if (idx < 0) {
      return -1;
    }
    if (isWordBoundary(lower, idx)) {
      return idx;
    }
    start = idx + 1;
  }
  return -1;
}

function findAcronymPositions(lower: string, term: string): number[] | null {
  const positions: number[] = [];
  let qi = 0;
  for (let i = 0; i < lower.length && qi < term.length; i++) {
    const prev = positions.at(-1);
    const eligible = isWordBoundary(lower, i) || (prev !== undefined && i === prev + 1);
    if (eligible && lower[i] === term[qi]) {
      positions.push(i);
      qi++;
    }
  }
  return qi === term.length ? positions : null;
}

function findTightSubsequencePositions(lower: string, term: string): number[] | null {
  const maxSpan = Math.ceil(term.length * 1.8) + 1;
  const firstChar = term[0];
  let best: number[] | null = null;
  let bestSpan = Number.POSITIVE_INFINITY;

  for (let start = 0; start < lower.length; start++) {
    if (lower[start] !== firstChar) {
      continue;
    }
    const positions = [start];
    let qi = 1;
    const limit = Math.min(lower.length, start + maxSpan);
    for (let i = start + 1; i < limit && qi < term.length; i++) {
      if (lower[i] === term[qi]) {
        positions.push(i);
        qi++;
      }
    }
    if (qi === term.length) {
      const span = (positions.at(-1) ?? start) - start + 1;
      if (span < bestSpan) {
        best = positions;
        bestSpan = span;
      }
    }
  }
  return best;
}

function findSubsequencePositions(lower: string, term: string): number[] | null {
  if (term.length < 2) {
    return null;
  }
  return findAcronymPositions(lower, term) ?? findTightSubsequencePositions(lower, term);
}

function scoreSubsequence(lower: string, positions: readonly number[]): number {
  let score = 0;
  let consecutive = 0;
  for (let idx = 0; idx < positions.length; idx++) {
    const pos = positions[idx] ?? 0;
    const prev = idx > 0 ? (positions[idx - 1] ?? -2) : -2;
    consecutive = pos === prev + 1 ? consecutive + 1 : 1;
    score += 4 + consecutive * 2 + (isWordBoundary(lower, pos) ? 4 : 0);
  }
  return score;
}

function scoreText(text: string, term: string): number {
  const lower = text.toLowerCase();
  if (lower === term) {
    return 120;
  }
  if (lower.startsWith(term)) {
    return 95;
  }
  const boundaryIndex = findWordBoundaryIndex(lower, term);
  if (boundaryIndex >= 0) {
    return 80 - Math.min(boundaryIndex, 25);
  }
  const index = lower.indexOf(term);
  if (index >= 0) {
    return 60 - Math.min(index, 30);
  }
  const positions = findSubsequencePositions(lower, term);
  return positions ? scoreSubsequence(lower, positions) : -1;
}

function scoreItem(item: CommandPaletteItem, terms: readonly string[]): number {
  const haystacks = [
    item.title,
    item.subtitle ?? '',
    item.description ?? '',
    ...(item.searchTerms ?? []),
  ].filter(Boolean);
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

function markExactMatches(lower: string, term: string, marks: boolean[]): boolean {
  let found = false;
  let start = 0;
  while (start < lower.length) {
    const idx = lower.indexOf(term, start);
    if (idx === -1) {
      break;
    }
    found = true;
    for (let i = idx; i < idx + term.length; i++) {
      marks[i] = true;
    }
    start = idx + term.length;
  }
  return found;
}

function markSubsequenceMatch(lower: string, term: string, marks: boolean[]): void {
  const positions = findSubsequencePositions(lower, term);
  if (!positions) {
    return;
  }
  for (const pos of positions) {
    marks[pos] = true;
  }
}

export function computeMatchSegments(text: string, query: string): readonly CommandMatchSegment[] {
  const terms = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((term) => term.length > 0);
  if (!text || terms.length === 0) {
    return [{ key: '0', text, matched: false }];
  }

  const lower = text.toLowerCase();
  const marks = new Array<boolean>(text.length).fill(false);

  for (const term of terms) {
    if (!markExactMatches(lower, term, marks)) {
      markSubsequenceMatch(lower, term, marks);
    }
  }

  const segments: CommandMatchSegment[] = [];
  let cursor = 0;
  while (cursor < text.length) {
    const matched = marks[cursor] ?? false;
    let end = cursor + 1;
    while (end < text.length && (marks[end] ?? false) === matched) {
      end++;
    }
    segments.push({
      key: `${cursor}-${end}`,
      text: text.slice(cursor, end),
      matched,
    });
    cursor = end;
  }
  return segments;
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
