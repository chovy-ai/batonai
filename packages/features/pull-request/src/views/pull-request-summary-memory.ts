export const SUMMARY_COMMENT_PAGE = 10;

export interface SummaryViewMemory {
  readonly order: 'newest' | 'oldest';
  readonly shown: number;
  readonly scrollTop: number;
}

const summaryViewByPrKey = new Map<string, SummaryViewMemory>();

export function readSummaryViewMemory(prKey: string): SummaryViewMemory {
  return (
    summaryViewByPrKey.get(prKey) ?? {
      order: 'newest',
      shown: SUMMARY_COMMENT_PAGE,
      scrollTop: 0,
    }
  );
}

export function patchSummaryViewMemory(prKey: string, patch: Partial<SummaryViewMemory>): void {
  if (!prKey) {
    return;
  }
  const current = readSummaryViewMemory(prKey);
  summaryViewByPrKey.set(prKey, { ...current, ...patch });
}
