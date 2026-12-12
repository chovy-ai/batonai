/** Minimum Latin text allowance used by the task v3 design generator's pills.
 * This controls padding, never scales glyphs; intrinsic width still accommodates
 * wider fonts and translated content.
 */
export function taskTextWidth(text: string, size: number, weight = 500): number {
  const units = Array.from(text).reduce((total, character) => {
    if ('ijlI1.,:;|!·/ '.includes(character)) {
      return total + 0.32;
    }
    if ('frt()-'.includes(character)) {
      return total + 0.4;
    }
    if ('mwMW@%#&+×"'.includes(character)) {
      return total + 0.84;
    }
    if (/[0-9]/.test(character)) {
      return total + 0.62;
    }
    if (/[A-Z]/.test(character)) {
      return total + 0.68;
    }
    return total + 0.54;
  }, 0);
  const weightAllowance = weight >= 700 ? 1.09 : weight >= 600 ? 1.06 : weight >= 500 ? 1.03 : 1;
  return Math.ceil(units * size * weightAllowance);
}
