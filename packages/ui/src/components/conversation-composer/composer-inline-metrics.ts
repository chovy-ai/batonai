// Advance widths from generate-composer-spec-v6-svg.mjs. These affect segment spacing,
// never glyph scaling: the editable DOM still owns the real text and native caret.
const sansRatio = new Map<string, number>([
  [' ', 0.334],
  ['.', 0.264],
  [',', 0.264],
  [':', 0.264],
  [';', 0.264],
  ['!', 0.334],
  ['?', 0.536],
  ['|', 0.195],
  ['(', 0.334],
  [')', 0.334],
  ['[', 0.334],
  [']', 0.334],
  ['-', 0.605],
  ['–', 0.824],
  ['—', 1.0],
  ['/', 0.5],
  ['+', 0.605],
  ['&', 0.726],
  ['@', 0.858],
  ['≥', 0.788],
  ['·', 0.5],
  ['"', 0.427],
  ["'", 0.244],
  ['…', 1.0],
  ['~', 0.5],
  ['#', 0.6],
  ['0', 0.6],
  ['1', 0.401],
  ['2', 0.6],
  ['3', 0.6],
  ['4', 0.6],
  ['5', 0.6],
  ['6', 0.6],
  ['7', 0.546],
  ['8', 0.6],
  ['9', 0.6],
  ['a', 0.559],
  ['b', 0.586],
  ['c', 0.546],
  ['d', 0.586],
  ['e', 0.556],
  ['f', 0.373],
  ['g', 0.591],
  ['h', 0.556],
  ['i', 0.256],
  ['j', 0.266],
  ['k', 0.529],
  ['l', 0.235],
  ['m', 0.855],
  ['n', 0.559],
  ['o', 0.586],
  ['p', 0.586],
  ['q', 0.586],
  ['r', 0.365],
  ['s', 0.505],
  ['t', 0.355],
  ['u', 0.56],
  ['v', 0.482],
  ['w', 0.755],
  ['x', 0.509],
  ['y', 0.496],
  ['z', 0.487],
  ['A', 0.657],
  ['B', 0.677],
  ['C', 0.729],
  ['D', 0.706],
  ['E', 0.637],
  ['F', 0.576],
  ['G', 0.748],
  ['H', 0.719],
  ['I', 0.237],
  ['J', 0.516],
  ['K', 0.689],
  ['L', 0.588],
  ['M', 0.881],
  ['N', 0.719],
  ['O', 0.766],
  ['P', 0.641],
  ['Q', 0.766],
  ['R', 0.676],
  ['S', 0.631],
  ['T', 0.619],
  ['U', 0.714],
  ['V', 0.639],
  ['W', 0.931],
  ['X', 0.637],
  ['Y', 0.661],
  ['Z', 0.624],
]);
let measureContext: CanvasRenderingContext2D | null | undefined;

function ratio(character: string) {
  const mapped = sansRatio.get(character);
  if (mapped !== undefined) {
    return mapped;
  }
  const code = character.charCodeAt(0);
  if (code >= 0x2e80) {
    return 1;
  }
  return 0.56;
}

export function composerChipWidth(text: string) {
  const width = Array.from(text).reduce(
    (sum, character) => sum + (character.charCodeAt(0) >= 0x2e80 ? 12.5 : 12.5 * 0.603),
    0,
  );
  return Math.ceil(Number(width.toFixed(1))) + 12;
}

/** Only joins around pills use the draft's calibrated segment advances. Plain text still wraps naturally. */
export function composerSegmentSpacing(text: string) {
  if (measureContext === undefined) {
    measureContext = document.createElement('canvas').getContext('2d');
  }
  if (!measureContext) {
    return '';
  }
  measureContext.font = '14px "PingFang SC", "Helvetica Neue", Arial, sans-serif';
  const actual = measureContext.measureText(text).width;
  const leading = text.length - text.trimStart().length;
  const trailing = text.length - text.trimEnd().length;
  const core = Array.from(text.trim()).reduce((sum, character) => sum + 14 * ratio(character), 0);
  const expected = Number((core + (leading + trailing) * 4.7).toFixed(1));
  const start = leading * (4.7 - measureContext.measureText(' ').width);
  return `margin-inline-start:${start}px;margin-inline-end:${expected - actual - start}px`;
}
