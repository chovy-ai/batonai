import type { Turn } from '@batonai/data-service';
export const instant = '2026-11-21T10:00:00Z';
export const turn: Turn = { turnId: 't1', index: 1, status: 'running', startedAt: instant };
export function envelope(seq: number, itemId = '') {
  return {
    seq,
    turnId: 't1',
    turnSeq: seq,
    itemId,
    final: false,
    createdAt: instant,
    firstSeq: seq,
    firstAt: instant,
  };
}
