const MAX_SHOWN_STREAMING_IDS = 500;

export const shownStreamingIds = new Set<string>();

export function markStreamingShown(id: string): void {
  if (shownStreamingIds.has(id)) {
    return;
  }
  if (shownStreamingIds.size >= MAX_SHOWN_STREAMING_IDS) {
    const first = shownStreamingIds.values().next().value;
    if (first !== undefined) {
      shownStreamingIds.delete(first);
    }
  }
  shownStreamingIds.add(id);
}

interface BlockSplitState {
  readonly blocks: string[];
  current: string[];
  fenceChar: '`' | '~' | null;
  fenceLen: number;
  inMathBlock: boolean;
  detailsDepth: number;
}

function flushBlock(state: BlockSplitState): void {
  const joined = state.current.join('\n').trimEnd();
  if (joined.trim().length > 0) {
    state.blocks.push(joined);
  }
  state.current = [];
}

function flushTopLevel(state: BlockSplitState): void {
  if (state.current.length > 0 && state.detailsDepth === 0) {
    flushBlock(state);
  }
}

function handleActiveBlock(state: BlockSplitState, line: string, trimmed: string): boolean {
  if (state.fenceChar) {
    state.current.push(line);
    if (new RegExp(`^${state.fenceChar}{${state.fenceLen},}\\s*$`).test(trimmed)) {
      state.fenceChar = null;
      state.fenceLen = 0;
    }
    return true;
  }
  if (state.inMathBlock) {
    state.current.push(line);
    if (trimmed.startsWith('$$')) {
      state.inMathBlock = false;
    }
    return true;
  }
  return false;
}

function handleBlockOpener(state: BlockSplitState, line: string, trimmed: string): boolean {
  const fenceMatch = /^(`{3,}|~{3,})/.exec(trimmed);
  if (fenceMatch?.[1]) {
    flushTopLevel(state);
    state.fenceChar = fenceMatch[1][0] as '`' | '~';
    state.fenceLen = fenceMatch[1].length;
    state.current.push(line);
    return true;
  }
  if (trimmed.startsWith('$$') && !trimmed.slice(2).includes('$$')) {
    flushTopLevel(state);
    state.inMathBlock = true;
    state.current.push(line);
    return true;
  }
  return false;
}

function handleDetailsLine(state: BlockSplitState, line: string, trimmed: string): boolean {
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('<details')) {
    flushTopLevel(state);
    state.detailsDepth += 1;
    state.current.push(line);
    return true;
  }
  if (state.detailsDepth > 0) {
    state.current.push(line);
    if (lower.includes('</details>')) {
      state.detailsDepth = Math.max(0, state.detailsDepth - 1);
    }
    return true;
  }
  return false;
}

/**
 * Splits markdown into top-level blocks for incremental streaming rendering so
 * completed blocks stay memoized while only the trailing block re-parses.
 */
export function splitMarkdownBlocks(source: string): readonly string[] {
  if (!source) {
    return [];
  }
  const state: BlockSplitState = {
    blocks: [],
    current: [],
    fenceChar: null,
    fenceLen: 0,
    inMathBlock: false,
    detailsDepth: 0,
  };

  for (const line of source.split('\n')) {
    const trimmed = line.trimStart();
    if (
      handleActiveBlock(state, line, trimmed) ||
      handleBlockOpener(state, line, trimmed) ||
      handleDetailsLine(state, line, trimmed)
    ) {
      continue;
    }
    if (trimmed.length === 0) {
      flushBlock(state);
      continue;
    }
    state.current.push(line);
  }

  flushBlock(state);
  return state.blocks;
}
