import { classifyChangedFile } from './changed-file-kind';

const TIER_WEIGHT: Readonly<Record<string, number>> = {
  code: 0,
  docs: 1,
  tests: 2,
  mocks: 3,
  generated: 4,
};

export function sortDiffFiles<T extends { readonly path: string }>(files: readonly T[]): T[] {
  return [...files].sort((left, right) => {
    const leftTier = TIER_WEIGHT[classifyChangedFile(left.path)] ?? 0;
    const rightTier = TIER_WEIGHT[classifyChangedFile(right.path)] ?? 0;
    if (leftTier !== rightTier) {
      return leftTier - rightTier;
    }
    return left.path.localeCompare(right.path);
  });
}
