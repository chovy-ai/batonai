export interface AnsiSpan {
  readonly text: string;
  readonly className?: string;
}

interface AnsiStyleState {
  bold: boolean;
  dim: boolean;
  italic: boolean;
  underline: boolean;
  fgClass?: string;
}

const ANSI_16_FG: Readonly<Record<number, string>> = {
  30: 'text-muted-foreground',
  31: 'text-error-foreground',
  32: 'text-success-foreground',
  33: 'text-warning-foreground',
  34: 'text-info-foreground',
  35: 'text-primary',
  36: 'text-info-foreground',
  37: 'text-foreground',
  90: 'text-muted-foreground',
  91: 'text-error-foreground',
  92: 'text-success-foreground',
  93: 'text-warning-foreground',
  94: 'text-info-foreground',
  95: 'text-primary',
  96: 'text-info-foreground',
  97: 'text-foreground',
};

function mapCubeColor(idx: number): string | undefined {
  const r = Math.floor(idx / 36);
  const g = Math.floor((idx % 36) / 6);
  const b = idx % 6;
  if (r >= 4 && g <= 2 && b <= 2) {
    return 'text-error-foreground';
  }
  if (g >= 4 && r <= 2) {
    return 'text-success-foreground';
  }
  if (r >= 4 && g >= 3 && b <= 2) {
    return 'text-warning-foreground';
  }
  if (b >= 4 && r <= 2) {
    return 'text-info-foreground';
  }
  if (r >= 3 && b >= 3 && g <= 2) {
    return 'text-primary';
  }
  return undefined;
}

function map256ColorToClass(code: number): string | undefined {
  if (code >= 0 && code <= 7) {
    return ANSI_16_FG[30 + code];
  }
  if (code >= 8 && code <= 15) {
    return ANSI_16_FG[90 + (code - 8)];
  }
  if (code >= 232 && code <= 255) {
    return code < 244 ? 'text-muted-foreground' : 'text-foreground';
  }
  if (code >= 16 && code <= 231) {
    return mapCubeColor(code - 16);
  }
  return undefined;
}

function buildClassName(state: AnsiStyleState): string | undefined {
  const parts: string[] = [];
  if (state.fgClass) {
    parts.push(state.fgClass);
  }
  if (state.bold) {
    parts.push('font-semibold');
  }
  if (state.dim && !state.fgClass) {
    parts.push('text-muted-foreground');
  }
  if (state.italic) {
    parts.push('italic');
  }
  if (state.underline) {
    parts.push('underline');
  }
  return parts.length > 0 ? parts.join(' ') : undefined;
}

function resetStyle(state: AnsiStyleState): void {
  state.bold = false;
  state.dim = false;
  state.italic = false;
  state.underline = false;
  state.fgClass = undefined;
}

function applySimpleSgrCode(code: number, state: AnsiStyleState): void {
  switch (code) {
    case 0:
      resetStyle(state);
      return;
    case 1:
      state.bold = true;
      return;
    case 2:
      state.dim = true;
      return;
    case 3:
      state.italic = true;
      return;
    case 4:
      state.underline = true;
      return;
    case 22:
      state.bold = false;
      state.dim = false;
      return;
    case 23:
      state.italic = false;
      return;
    case 24:
      state.underline = false;
      return;
    case 39:
      state.fgClass = undefined;
      return;
    default: {
      const fg = ANSI_16_FG[code];
      if (fg) {
        state.fgClass = fg;
      }
    }
  }
}

function applySgrParams(params: readonly number[], state: AnsiStyleState): void {
  if (params.length === 0) {
    resetStyle(state);
    return;
  }
  let i = 0;
  while (i < params.length) {
    const code = params[i] ?? 0;
    if (code === 38 && params[i + 1] === 5 && params[i + 2] !== undefined) {
      state.fgClass = map256ColorToClass(params[i + 2] ?? 0);
      i += 3;
      continue;
    }
    if (code === 38 && params[i + 1] === 2) {
      i += 5;
      continue;
    }
    applySimpleSgrCode(code, state);
    i += 1;
  }
}

function parseNumericParams(raw: string): number[] {
  if (!raw) {
    return [0];
  }
  const result: number[] = [];
  for (const token of raw.split(';')) {
    const parsed = Number.parseInt(token, 10);
    result.push(Number.isNaN(parsed) ? 0 : parsed);
  }
  return result;
}

function findCsiEnd(text: string, start: number): number {
  for (let i = start; i < text.length; i += 1) {
    const ch = text.charCodeAt(i);
    if (ch >= 0x40 && ch <= 0x7e) {
      return i;
    }
  }
  return -1;
}

export function parseAnsiSpans(input: string): readonly AnsiSpan[] {
  const esc = String.fromCharCode(0x1b);
  if (!input.includes(esc)) {
    return input ? [{ text: input }] : [];
  }
  const spans: AnsiSpan[] = [];
  const state: AnsiStyleState = { bold: false, dim: false, italic: false, underline: false };
  let cursor = 0;

  while (cursor < input.length) {
    const escIdx = input.indexOf(esc, cursor);
    if (escIdx < 0) {
      const rest = input.slice(cursor);
      if (rest) {
        spans.push({ text: rest, className: buildClassName(state) });
      }
      break;
    }
    if (escIdx > cursor) {
      spans.push({ text: input.slice(cursor, escIdx), className: buildClassName(state) });
    }
    if (input[escIdx + 1] === '[') {
      const endIdx = findCsiEnd(input, escIdx + 2);
      if (endIdx < 0) {
        break;
      }
      if (input[endIdx] === 'm') {
        applySgrParams(parseNumericParams(input.slice(escIdx + 2, endIdx)), state);
      }
      cursor = endIdx + 1;
    } else {
      cursor = escIdx + 2;
    }
  }

  return spans;
}
