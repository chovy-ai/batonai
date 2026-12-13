import { type ChangeTypes, type FileDiffMetadata, parseDiffFromFile } from '@pierre/diffs';
import { parsePatchFiles } from '@pierre/diffs/utils/parsePatchFiles';

export type CodeReviewLineSide = 'LEFT' | 'RIGHT';

export interface CodeReviewLineClickEvent {
  readonly path: string;
  readonly lineNumber: number;
  readonly side: CodeReviewLineSide;
}

export interface CodeReviewSelectedLineRange {
  readonly start: number;
  readonly end: number;
  readonly side?: CodeReviewLineSide;
  readonly endSide?: CodeReviewLineSide;
}

export interface CodeReviewSelectedLines {
  readonly path: string;
  readonly range: CodeReviewSelectedLineRange;
}

export interface CodeReviewAnnotation<TData = unknown> {
  readonly lineNumber: number;
  readonly side: CodeReviewLineSide;
  readonly metadata: TData;
  readonly versionKey?: string;
}

export interface CodeReviewViewHandle {
  scrollToFile(path: string): void;
  scrollToLine(path: string, lineNumber: number, side?: CodeReviewLineSide): void;
  scrollToRange?(path: string, range: CodeReviewSelectedLineRange): void;
  discardScrollRestore?(): void;
}

export interface CodeReviewFileInput {
  readonly path: string;
  readonly previousPath?: string;
  readonly status: string;
  readonly additions: number;
  readonly deletions: number;
  readonly patch?: string;
}

export interface ParsedCodeReviewFile {
  readonly path: string;
  readonly previousPath?: string;
  readonly status: string;
  readonly additions: number;
  readonly deletions: number;
  readonly fileDiff?: FileDiffMetadata;
  readonly sourceFileDiff?: FileDiffMetadata;
  readonly hasPatch: boolean;
  readonly foldKey: string;
}

export interface ParseCodeReviewFilesOptions {
  readonly ignoreWhitespace?: boolean;
  readonly compactPartialHunkOffsets?: boolean;
  readonly embedNoPatchFiles?: boolean;
  readonly cacheScope?: string;
}

export interface DiffLineStat {
  additions: number;
  deletions: number;
}

const FNV_OFFSET_BASIS_32 = 0x811c9dc5;
const FNV_PRIME_32 = 0x01000193;
const SECONDARY_HASH_SEED = 0x9e3779b9;
const SECONDARY_HASH_MULTIPLIER = 0x85ebca6b;

export function fnv1a32(
  input: string,
  seed = FNV_OFFSET_BASIS_32,
  multiplier = FNV_PRIME_32,
): number {
  let hash = seed >>> 0;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, multiplier) >>> 0;
  }
  return hash >>> 0;
}

function buildPatchCacheKey(patch: string, scope = 'code-review'): string {
  let primary = FNV_OFFSET_BASIS_32 >>> 0;
  let secondary = SECONDARY_HASH_SEED >>> 0;
  for (let index = 0; index < patch.length; index += 1) {
    const code = patch.charCodeAt(index);
    primary = Math.imul(primary ^ code, FNV_PRIME_32) >>> 0;
    secondary = Math.imul(secondary ^ code, SECONDARY_HASH_MULTIPLIER) >>> 0;
  }
  return `${scope}:${patch.length}:${primary.toString(36)}:${secondary.toString(36)}`;
}

// Only what `git diff -w` ignores: Unicode spaces and BOM remain real changes.
const GIT_IGNORED_WHITESPACE = /[ \t\r\n]/g;

export function hideWhitespaceChanges(file: FileDiffMetadata): FileDiffMetadata {
  let splitDelta = 0;
  let unifiedDelta = 0;
  const hunks = file.hunks.map((hunk) => {
    if (hunk.additionLines === 0 || hunk.deletionLines === 0) {
      return {
        ...hunk,
        splitLineStart: hunk.splitLineStart + splitDelta,
        unifiedLineStart: hunk.unifiedLineStart + unifiedDelta,
      };
    }
    const oldContents = file.deletionLines
      .slice(hunk.deletionLineIndex, hunk.deletionLineIndex + hunk.deletionCount)
      .map((line) => `${line.replace(GIT_IGNORED_WHITESPACE, '')}\n`)
      .join('');
    const newContents = file.additionLines
      .slice(hunk.additionLineIndex, hunk.additionLineIndex + hunk.additionCount)
      .map((line) => `${line.replace(GIT_IGNORED_WHITESPACE, '')}\n`)
      .join('');
    const filtered = parseDiffFromFile(
      { name: file.name, contents: oldContents },
      { name: file.name, contents: newContents },
      { context: Number.POSITIVE_INFINITY },
    ).hunks[0];
    const next = {
      ...hunk,
      additionLines: filtered?.additionLines ?? 0,
      deletionLines: filtered?.deletionLines ?? 0,
      hunkContent: filtered
        ? filtered.hunkContent.map((content) => ({
            ...content,
            additionLineIndex: content.additionLineIndex + hunk.additionLineIndex,
            deletionLineIndex: content.deletionLineIndex + hunk.deletionLineIndex,
          }))
        : [
            {
              type: 'context' as const,
              lines: hunk.additionCount,
              additionLineIndex: hunk.additionLineIndex,
              deletionLineIndex: hunk.deletionLineIndex,
            },
          ],
      splitLineStart: hunk.splitLineStart + splitDelta,
      unifiedLineStart: hunk.unifiedLineStart + unifiedDelta,
      splitLineCount: filtered?.splitLineCount ?? hunk.additionCount,
      unifiedLineCount: filtered?.unifiedLineCount ?? hunk.additionCount,
    };
    splitDelta += next.splitLineCount - hunk.splitLineCount;
    unifiedDelta += next.unifiedLineCount - hunk.unifiedLineCount;
    return next;
  });
  return {
    ...file,
    hunks,
    splitLineCount: file.splitLineCount + splitDelta,
    unifiedLineCount: file.unifiedLineCount + unifiedDelta,
    ...(file.cacheKey ? { cacheKey: `${file.cacheKey}:ignore-whitespace` } : {}),
  };
}

export function compactPartialHunkOffsets(file: FileDiffMetadata): FileDiffMetadata {
  if (!file.isPartial) {
    return file;
  }
  let splitLineStart = 0;
  let unifiedLineStart = 0;
  const hunks = file.hunks.map((hunk) => {
    const compactHunk = {
      ...hunk,
      splitLineStart,
      unifiedLineStart,
    };
    splitLineStart += hunk.splitLineCount;
    unifiedLineStart += hunk.unifiedLineCount;
    return compactHunk;
  });
  return {
    ...file,
    hunks,
    splitLineCount: splitLineStart,
    unifiedLineCount: unifiedLineStart,
    ...(file.cacheKey ? { cacheKey: `${file.cacheKey}:compact-partial` } : {}),
  };
}

export function getDiffLineStat(files: readonly FileDiffMetadata[]): DiffLineStat {
  return files.reduce<DiffLineStat>(
    (total, file) => {
      for (const hunk of file.hunks) {
        total.additions += hunk.additionLines;
        total.deletions += hunk.deletionLines;
      }
      return total;
    },
    { additions: 0, deletions: 0 },
  );
}

export function resolveFileDiffPath(fileDiff: FileDiffMetadata): string {
  return fileDiff.name ?? fileDiff.prevName ?? '';
}

export function resolveFileDiffPreviousPath(fileDiff: FileDiffMetadata): string {
  return fileDiff.prevName ?? fileDiff.name ?? '';
}

export function buildFileDiffIdentityKey(fileDiff: FileDiffMetadata): string {
  return `${resolveFileDiffPreviousPath(fileDiff)}\u0000${resolveFileDiffPath(fileDiff)}\u0000${fileDiff.type}`;
}

export function buildFileDiffRenderKey(fileDiff: FileDiffMetadata): string {
  const cacheKey = fileDiff.cacheKey;
  if (!cacheKey) {
    return `${fileDiff.prevName ?? 'none'}:${fileDiff.name}`;
  }
  return cacheKey.endsWith(':hydrated') ? cacheKey.slice(0, -':hydrated'.length) : cacheKey;
}

const HASH_TAG_UNDEFINED = 1;
const HASH_TAG_STRING = 2;
const HASH_TAG_NUMBER = 3;
const HASH_TAG_BOOLEAN = 4;

function mixHashWord(hash: number, word: number): number {
  return Math.imul(hash ^ (word | 0), FNV_PRIME_32) >>> 0;
}

function hashOptionalString(hash: number, value: string | undefined): number {
  if (value === undefined) {
    return mixHashWord(hash, HASH_TAG_UNDEFINED);
  }
  let next = mixHashWord(mixHashWord(hash, HASH_TAG_STRING), value.length);
  for (let index = 0; index < value.length; index += 1) {
    next = Math.imul(next ^ value.charCodeAt(index), FNV_PRIME_32) >>> 0;
  }
  return next;
}

function hashOptionalNumber(hash: number, value: number | undefined): number {
  if (value === undefined) {
    return mixHashWord(hash, HASH_TAG_UNDEFINED);
  }
  return mixHashWord(mixHashWord(hash, HASH_TAG_NUMBER), value);
}

function hashOptionalBoolean(hash: number, value: boolean | undefined): number {
  if (value === undefined) {
    return mixHashWord(hash, HASH_TAG_UNDEFINED);
  }
  return mixHashWord(mixHashWord(hash, HASH_TAG_BOOLEAN), value ? 1 : 0);
}

export function buildFileDiffContentVersion(fileDiff: FileDiffMetadata): number {
  let hash = FNV_OFFSET_BASIS_32 >>> 0;
  hash = hashOptionalString(hash, fileDiff.name);
  hash = hashOptionalString(hash, fileDiff.prevName);
  hash = hashOptionalString(hash, fileDiff.lang);
  hash = hashOptionalString(hash, fileDiff.newObjectId);
  hash = hashOptionalString(hash, fileDiff.prevObjectId);
  hash = hashOptionalString(hash, fileDiff.mode);
  hash = hashOptionalString(hash, fileDiff.prevMode);
  hash = hashOptionalString(hash, fileDiff.type);
  hash = hashOptionalBoolean(hash, fileDiff.isPartial);
  hash = hashOptionalNumber(hash, fileDiff.splitLineCount);
  hash = hashOptionalNumber(hash, fileDiff.unifiedLineCount);
  hash = mixHashWord(hash, fileDiff.additionLines.length);
  for (const line of fileDiff.additionLines) {
    hash = hashOptionalString(hash, line);
  }
  hash = mixHashWord(hash, fileDiff.deletionLines.length);
  for (const line of fileDiff.deletionLines) {
    hash = hashOptionalString(hash, line);
  }
  hash = mixHashWord(hash, fileDiff.hunks.length);
  for (const hunk of fileDiff.hunks) {
    hash = hashOptionalNumber(hash, hunk.collapsedBefore);
    hash = hashOptionalNumber(hash, hunk.additionStart);
    hash = hashOptionalNumber(hash, hunk.additionCount);
    hash = hashOptionalNumber(hash, hunk.additionLines);
    hash = hashOptionalNumber(hash, hunk.additionLineIndex);
    hash = hashOptionalNumber(hash, hunk.deletionStart);
    hash = hashOptionalNumber(hash, hunk.deletionCount);
    hash = hashOptionalNumber(hash, hunk.deletionLines);
    hash = hashOptionalNumber(hash, hunk.deletionLineIndex);
    hash = hashOptionalString(hash, hunk.hunkContext);
    hash = hashOptionalString(hash, hunk.hunkSpecs);
    hash = hashOptionalNumber(hash, hunk.splitLineStart);
    hash = hashOptionalNumber(hash, hunk.splitLineCount);
    hash = hashOptionalNumber(hash, hunk.unifiedLineStart);
    hash = hashOptionalNumber(hash, hunk.unifiedLineCount);
    hash = hashOptionalBoolean(hash, hunk.noEOFCRAdditions);
    hash = hashOptionalBoolean(hash, hunk.noEOFCRDeletions);
    hash = mixHashWord(hash, hunk.hunkContent.length);
    for (const content of hunk.hunkContent) {
      hash = hashOptionalString(hash, content.type);
      hash = hashOptionalNumber(hash, content.additionLineIndex);
      hash = hashOptionalNumber(hash, content.deletionLineIndex);
      hash = hashOptionalNumber(
        hash,
        content.type === 'change' ? content.additions : content.lines,
      );
      hash = hashOptionalNumber(hash, content.type === 'change' ? content.deletions : undefined);
    }
  }
  return hash;
}

/** Maps old line numbers of unchanged context rows to their new line numbers (for Unified view). */
export function fileDiffContextNewLines(fileDiff: FileDiffMetadata): Map<number, number> {
  const map = new Map<number, number>();
  for (const hunk of fileDiff.hunks) {
    let oldLine = hunk.deletionStart;
    let newLine = hunk.additionStart;
    for (const content of hunk.hunkContent) {
      if (content.type === 'context') {
        for (let offset = 0; offset < content.lines; offset += 1) {
          map.set(oldLine + offset, newLine + offset);
        }
        oldLine += content.lines;
        newLine += content.lines;
      } else {
        oldLine += content.deletions;
        newLine += content.additions;
      }
    }
  }
  return map;
}

function mapStatusToChangeType(status: string, previousPath?: string): ChangeTypes {
  const normalized = status.toLowerCase();
  if (normalized === 'added' || normalized === 'new') {
    return 'new';
  }
  if (normalized === 'removed' || normalized === 'deleted') {
    return 'deleted';
  }
  if (normalized === 'renamed' || normalized === 'rename-pure') {
    return 'rename-pure';
  }
  if (normalized === 'rename-changed' || previousPath) {
    return 'rename-changed';
  }
  return 'change';
}

export function createEmptyFileDiffMetadata(file: CodeReviewFileInput): FileDiffMetadata {
  const type = mapStatusToChangeType(file.status, file.previousPath);
  return {
    name: file.path,
    ...(file.previousPath && file.previousPath !== file.path
      ? { prevName: file.previousPath }
      : {}),
    type,
    hunks: [],
    splitLineCount: 0,
    unifiedLineCount: 0,
    isPartial: true,
    deletionLines: [],
    additionLines: [],
    deletionCharacterCount: 0,
    additionCharacterCount: 0,
    cacheKey: `empty:${file.path}:${type}`,
  };
}

function buildUnifiedHeader(file: CodeReviewFileInput): string {
  const oldPath = file.previousPath || file.path;
  const newPath = file.path;
  if (file.status === 'added') {
    return `diff --git a/${newPath} b/${newPath}\nnew file mode 100644\n--- /dev/null\n+++ b/${newPath}\n`;
  }
  if (file.status === 'removed' || file.status === 'deleted') {
    return `diff --git a/${oldPath} b/${oldPath}\ndeleted file mode 100644\n--- a/${oldPath}\n+++ /dev/null\n`;
  }
  if (file.previousPath && file.previousPath !== file.path) {
    return `diff --git a/${oldPath} b/${newPath}\nrename from ${oldPath}\nrename to ${newPath}\n--- a/${oldPath}\n+++ b/${newPath}\n`;
  }
  return `diff --git a/${oldPath} b/${newPath}\n--- a/${oldPath}\n+++ b/${newPath}\n`;
}

const SINGLE_PATCH_CACHE_MAX = 64;
const singlePatchCache = new Map<string, FileDiffMetadata>();

function parsePatchCached(fullPatch: string, scope: string): FileDiffMetadata | undefined {
  const key = buildPatchCacheKey(fullPatch, scope);
  const cached = singlePatchCache.get(key);
  if (cached) {
    singlePatchCache.delete(key);
    singlePatchCache.set(key, cached);
    return { ...cached };
  }
  const parsed = parsePatchFiles(fullPatch, { cacheKeyPrefix: key });
  const first = parsed[0]?.files[0];
  if (!first) {
    return undefined;
  }
  if (singlePatchCache.size >= SINGLE_PATCH_CACHE_MAX) {
    const oldestKey = singlePatchCache.keys().next().value;
    if (oldestKey !== undefined) {
      singlePatchCache.delete(oldestKey);
    }
  }
  singlePatchCache.set(key, first);
  return { ...first };
}

export function parseSingleFilePatch(
  file: CodeReviewFileInput,
  cacheScope = 'code-review',
): FileDiffMetadata | undefined {
  const patch = file.patch?.trim();
  if (!patch) {
    return undefined;
  }
  const fullPatch = patch.startsWith('diff --git ')
    ? patch
    : `${buildUnifiedHeader(file)}${patch}\n`;
  try {
    return parsePatchCached(fullPatch, cacheScope);
  } catch {
    return undefined;
  }
}

const UNIFIED_DIFF_CACHE_MAX = 16;
const unifiedDiffCache = new Map<string, ReadonlyMap<string, FileDiffMetadata>>();

function parseFallbackUnifiedDiff(
  fallbackUnifiedDiff: string,
  cacheScope: string,
): ReadonlyMap<string, FileDiffMetadata> {
  const key = buildPatchCacheKey(fallbackUnifiedDiff, `${cacheScope}:unified`);
  const cached = unifiedDiffCache.get(key);
  if (cached) {
    unifiedDiffCache.delete(key);
    unifiedDiffCache.set(key, cached);
    return cached;
  }
  const byPath = new Map<string, FileDiffMetadata>();
  try {
    for (const patch of parsePatchFiles(fallbackUnifiedDiff, { cacheKeyPrefix: key })) {
      for (const diff of patch.files) {
        byPath.set(diff.name, diff);
      }
    }
  } catch {
    // Fall back gracefully when unified diff cannot be parsed.
  }
  if (unifiedDiffCache.size >= UNIFIED_DIFF_CACHE_MAX) {
    const oldestKey = unifiedDiffCache.keys().next().value;
    if (oldestKey !== undefined) {
      unifiedDiffCache.delete(oldestKey);
    }
  }
  unifiedDiffCache.set(key, byPath);
  return byPath;
}

export function parseCodeReviewFiles(
  files: readonly CodeReviewFileInput[],
  fallbackUnifiedDiff?: string,
  options: ParseCodeReviewFilesOptions = {},
): ParsedCodeReviewFile[] {
  const cacheScope = options.cacheScope ?? 'code-review';
  const ignoreWhitespace = options.ignoreWhitespace === true;
  const compactPartial = options.compactPartialHunkOffsets === true;
  const embedNoPatch = options.embedNoPatchFiles === true;
  const fallbackByPath = fallbackUnifiedDiff?.trim()
    ? parseFallbackUnifiedDiff(fallbackUnifiedDiff, cacheScope)
    : undefined;

  return files.map((file) => {
    const rawFallback = fallbackByPath?.get(file.path);
    const sourceFileDiff =
      parseSingleFilePatch(file, cacheScope) ?? (rawFallback ? { ...rawFallback } : undefined);
    const hasPatch = Boolean(sourceFileDiff);
    let fileDiff = sourceFileDiff;
    if (fileDiff) {
      if (ignoreWhitespace) {
        fileDiff = hideWhitespaceChanges(fileDiff);
      }
      if (compactPartial) {
        fileDiff = compactPartialHunkOffsets(fileDiff);
      }
    } else if (embedNoPatch) {
      fileDiff = createEmptyFileDiffMetadata(file);
    }
    const foldKey = fileDiff
      ? buildFileDiffIdentityKey(fileDiff)
      : `${file.previousPath ?? file.path}\u0000${file.path}\u0000${file.status}`;
    return {
      path: file.path,
      previousPath: file.previousPath,
      status: file.status,
      additions: file.additions,
      deletions: file.deletions,
      fileDiff,
      sourceFileDiff,
      hasPatch,
      foldKey,
    };
  });
}

export function isLineInFileDiff(
  fileDiff: FileDiffMetadata | undefined,
  line: number,
  side: 'LEFT' | 'RIGHT',
): boolean {
  if (!fileDiff || line <= 0) {
    return false;
  }
  return fileDiff.hunks.some((hunk) =>
    side === 'LEFT'
      ? hunk.deletionCount > 0 &&
        line >= hunk.deletionStart &&
        line < hunk.deletionStart + hunk.deletionCount
      : hunk.additionCount > 0 &&
        line >= hunk.additionStart &&
        line < hunk.additionStart + hunk.additionCount,
  );
}

export function getFileViewedRange<T extends { readonly path: string }>(
  files: readonly T[],
  path: string,
  anchorPath: string | null,
): readonly T[] {
  const index = files.findIndex((file) => file.path === path);
  if (index === -1) {
    return [];
  }
  const anchorIndex =
    anchorPath === null ? -1 : files.findIndex((file) => file.path === anchorPath);
  if (anchorIndex === -1) {
    return files.slice(index, index + 1);
  }
  return files.slice(Math.min(index, anchorIndex), Math.max(index, anchorIndex) + 1);
}
