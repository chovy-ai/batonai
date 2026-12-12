import { snapToGraphemeStart } from './middle-truncate-shared';

const DEFAULT_TAIL = 10;
const MAX_SEGMENT_TAIL = 16;
const MIN_WORD_TAIL = 4;
const WORD_BREAK = /[-_./]/;

function isWordStart(chars: readonly string[], index: number): boolean {
  const prev = chars[index - 1];
  return prev !== undefined && WORD_BREAK.test(prev);
}

function snapCutToWord(chars: readonly string[], cut: number): number {
  if (isWordStart(chars, cut)) {
    return cut;
  }
  for (let index = cut + 1; index <= chars.length - MIN_WORD_TAIL; index++) {
    if (isWordStart(chars, index)) {
      return index;
    }
  }
  for (let index = cut - 1; index >= chars.length - MAX_SEGMENT_TAIL && index > 4; index--) {
    if (isWordStart(chars, index)) {
      return index;
    }
  }
  return cut;
}

function resolveKeepCount(chars: readonly string[], tail?: number): number {
  if (tail !== undefined) {
    return tail;
  }
  const slash = chars.lastIndexOf('/');
  if (slash > 0 && slash < chars.length - 1) {
    const segment = chars.length - slash - 1;
    return segment <= MAX_SEGMENT_TAIL ? segment : DEFAULT_TAIL;
  }
  return DEFAULT_TAIL;
}

export function splitForMiddleTruncate(
  value: string,
  tail?: number,
): { head: string; tail: string } | null {
  const chars = Array.from(value);
  const keep = resolveKeepCount(chars, tail);
  if (keep <= 0 || chars.length <= keep + 4) {
    return null;
  }
  const rawCut = chars.length - keep;
  const cut = tail === undefined ? snapCutToWord(chars, rawCut) : rawCut;
  const boundary = snapToGraphemeStart(value, chars.slice(0, cut).join('').length);
  if (boundary === 0) {
    return null;
  }
  return { head: value.slice(0, boundary), tail: value.slice(boundary) };
}
