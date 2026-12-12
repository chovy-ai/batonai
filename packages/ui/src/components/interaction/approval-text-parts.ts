export interface ApprovalTextPart {
  readonly text: string;
  readonly named: boolean;
}

export interface ApprovalTextSplit {
  readonly parts: readonly ApprovalTextPart[];
  readonly tail: readonly ApprovalTextPart[];
  readonly hiddenLength: number;
}

const MAX_INLINE_LENGTH = 2400;
const HEAD_LENGTH = 1200;
const TAIL_LENGTH = 600;

const CONTROL_CHAR_NAMES: Readonly<Record<number, string>> = {
  0: '[NUL]',
  1: '[SOH]',
  2: '[STX]',
  3: '[ETX]',
  4: '[EOT]',
  5: '[ENQ]',
  6: '[ACK]',
  7: '[BEL]',
  8: '[BS]',
  11: '[VT]',
  12: '[FF]',
  13: '[CR]',
  14: '[SO]',
  15: '[SI]',
  27: '[ESC]',
  127: '[DEL]',
  8203: '[ZWSP]',
  8204: '[ZWNJ]',
  8205: '[ZWJ]',
  8206: '[LRM]',
  8207: '[RLM]',
  8234: '[LRE]',
  8235: '[RLE]',
  8236: '[PDF]',
  8237: '[LRO]',
  8238: '[RLO]',
  8294: '[LRI]',
  8295: '[RLI]',
  8296: '[FSI]',
  8297: '[PDI]',
  65279: '[BOM]',
};

function describeInvisibleCode(code: number): string | undefined {
  if (code === 0x09 || code === 0x0a) {
    return undefined;
  }
  const known = CONTROL_CHAR_NAMES[code];
  if (known) {
    return known;
  }
  if (code < 0x20) {
    return `[U+${code.toString(16).toUpperCase().padStart(4, '0')}]`;
  }
  return undefined;
}

function tokenizeVisible(text: string): readonly ApprovalTextPart[] {
  const parts: ApprovalTextPart[] = [];
  let buffer = '';

  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    const named = describeInvisibleCode(code);
    if (named) {
      if (buffer) {
        parts.push({ text: buffer, named: false });
        buffer = '';
      }
      parts.push({ text: named, named: true });
    } else {
      buffer += text[i] ?? '';
    }
  }
  if (buffer) {
    parts.push({ text: buffer, named: false });
  }
  return parts;
}

export function splitApprovalText(text: string): ApprovalTextSplit {
  if (text.length <= MAX_INLINE_LENGTH) {
    return { parts: tokenizeVisible(text), tail: [], hiddenLength: 0 };
  }
  const headText = text.slice(0, HEAD_LENGTH);
  const tailText = text.slice(text.length - TAIL_LENGTH);
  const hiddenLength = text.length - HEAD_LENGTH - TAIL_LENGTH;
  return {
    parts: tokenizeVisible(headText),
    tail: tokenizeVisible(tailText),
    hiddenLength,
  };
}
