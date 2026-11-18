// biome-ignore lint/suspicious/noConsole: This fixture demonstrates one local exception.
console.warn('probe');
// @ts-expect-error The fixture deliberately passes an invalid type.
const probe: number = 'invalid';
const literal = `text ${probe}
  // biome-ignore-all lint: This is template text.
`;
export { literal };
const hexColor = /#(?:[\da-f]{3}){1,2}/i;
const trailingHash = /issue#/;
const ratio = probe / 2 / 1;
export { hexColor, ratio, trailingHash };
