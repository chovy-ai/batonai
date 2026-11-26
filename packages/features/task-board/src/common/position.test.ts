import { describe, expect, it } from 'vitest';
import { computeCardPosition } from './position';

describe('computeCardPosition', () => {
  it('returns default step when column is empty', () => {
    expect(computeCardPosition([], 0)).toBe(1000);
    expect(computeCardPosition([], 5)).toBe(1000);
  });

  it('inserts at head with half of the first position', () => {
    expect(computeCardPosition([1000, 2000], 0)).toBe(500);
    expect(computeCardPosition([1000, 2000], -3)).toBe(500);
  });

  it('inserts at tail with last position plus step', () => {
    expect(computeCardPosition([1000, 2000], 2)).toBe(3000);
    expect(computeCardPosition([1000, 2000], 99)).toBe(3000);
  });

  it('inserts in middle with midpoint between neighbors', () => {
    expect(computeCardPosition([1000, 2000, 4000], 1)).toBe(1500);
    expect(computeCardPosition([1000, 2000, 4000], 2)).toBe(3000);
  });
});
