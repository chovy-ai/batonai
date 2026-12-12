const POSITION_STEP = 1000;

/**
 * Computes the target sort position for inserting a card at `targetIndex`
 * among `orderedPositions` (excluding the card being moved).
 */
export function computeCardPosition(
  orderedPositions: readonly number[],
  targetIndex: number,
): number {
  if (orderedPositions.length === 0) {
    return POSITION_STEP;
  }
  const clamped = Math.max(0, Math.min(targetIndex, orderedPositions.length));
  if (clamped === 0) {
    const first = orderedPositions[0] ?? POSITION_STEP;
    return first / 2;
  }
  if (clamped >= orderedPositions.length) {
    const last = orderedPositions[orderedPositions.length - 1] ?? 0;
    return last + POSITION_STEP;
  }
  const prev = orderedPositions[clamped - 1] ?? 0;
  const next = orderedPositions[clamped] ?? prev + POSITION_STEP;
  return (prev + next) / 2;
}
