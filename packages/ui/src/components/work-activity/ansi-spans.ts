export type AnsiTheme = 'light' | 'dark';

export interface AnsiSpan {
  readonly text: string;
  readonly className?: string;
}

interface AnsiStyleState {
  bold: boolean;
  dim: boolean;
  italic: boolean;
  underline: boolean;
  strikethrough: boolean;
  fgClass?: string;
  bgClass?: string;
}

const ANSI_16_FG_LIGHT: Readonly<Record<number, string>> = {
  30: 'text-foreground/85',
  31: 'text-error-foreground',
  32: 'text-diff-addition-foreground',
  33: 'text-warning-foreground',
  34: 'text-info-foreground',
  35: 'text-pr-merged',
  36: 'text-info-foreground',
  37: 'text-muted-foreground',
  90: 'text-muted-foreground',
  91: 'text-destructive',
  92: 'text-success-foreground',
  93: 'text-warning-foreground',
  94: 'text-primary',
  95: 'text-pr-merged',
  96: 'text-update-foreground',
  97: 'text-foreground',
};

const ANSI_16_FG_DARK: Readonly<Record<number, string>> = {
  30: 'text-muted-foreground',
  31: 'text-error-foreground',
  32: 'text-success-foreground',
  33: 'text-warning-foreground',
  34: 'text-info-foreground',
  35: 'text-pr-merged',
  36: 'text-info-foreground',
  37: 'text-foreground/90',
  90: 'text-muted-foreground/80',
  91: 'text-diff-deletion-foreground',
  92: 'text-diff-addition-foreground',
  93: 'text-warning',
  94: 'text-info',
  95: 'text-primary',
  96: 'text-update-foreground',
  97: 'text-foreground',
};

const ANSI_16_BG: Readonly<Record<number, string>> = {
  40: 'bg-secondary/80',
  41: 'bg-error-surface',
  42: 'bg-success/15',
  43: 'bg-warning-surface',
  44: 'bg-info/15',
  45: 'bg-pr-merged/15',
  46: 'bg-info/15',
  47: 'bg-muted',
  100: 'bg-muted/80',
  101: 'bg-error-surface',
  102: 'bg-success/20',
  103: 'bg-warning-surface',
  104: 'bg-info/20',
  105: 'bg-pr-merged/20',
  106: 'bg-info/20',
  107: 'bg-secondary',
};

function fgPalette(theme: AnsiTheme): Readonly<Record<number, string>> {
  return theme === 'dark' ? ANSI_16_FG_DARK : ANSI_16_FG_LIGHT;
}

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
    return 'text-pr-merged';
  }
  return undefined;
}

function map256ColorToClass(code: number, theme: AnsiTheme): string | undefined {
  const palette = fgPalette(theme);
  if (code >= 0 && code <= 7) {
    return palette[30 + code];
  }
  if (code >= 8 && code <= 15) {
    return palette[90 + (code - 8)];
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
  if (state.bgClass) {
    parts.push(state.bgClass);
  }
  if (state.bold) {
    parts.push('font-semibold');
  }
  if (state.dim) {
    parts.push(state.fgClass ? 'opacity-70' : 'text-muted-foreground');
  }
  if (state.italic) {
    parts.push('italic');
  }
  if (state.underline) {
    parts.push('underline');
  }
  if (state.strikethrough) {
    parts.push('line-through');
  }
  return parts.length > 0 ? parts.join(' ') : undefined;
}

function resetStyle(state: AnsiStyleState): void {
  state.bold = false;
  state.dim = false;
  state.italic = false;
  state.underline = false;
  state.strikethrough = false;
  state.fgClass = undefined;
  state.bgClass = undefined;
}

function applySimpleSgrCode(code: number, state: AnsiStyleState, theme: AnsiTheme): void {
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
    case 9:
      state.strikethrough = true;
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
    case 29:
      state.strikethrough = false;
      return;
    case 39:
      state.fgClass = undefined;
      return;
    case 49:
      state.bgClass = undefined;
      return;
    default: {
      const fg = fgPalette(theme)[code];
      if (fg) {
        state.fgClass = fg;
        return;
      }
      const bg = ANSI_16_BG[code];
      if (bg) {
        state.bgClass = bg;
      }
    }
  }
}

function applySgrParams(params: readonly number[], state: AnsiStyleState, theme: AnsiTheme): void {
  if (params.length === 0) {
    resetStyle(state);
    return;
  }
  let i = 0;
  while (i < params.length) {
    const code = params[i] ?? 0;
    if (code === 38 && params[i + 1] === 5 && params[i + 2] !== undefined) {
      state.fgClass = map256ColorToClass(params[i + 2] ?? 0, theme);
      i += 3;
      continue;
    }
    if (code === 48 && params[i + 1] === 5 && params[i + 2] !== undefined) {
      i += 3;
      continue;
    }
    if ((code === 38 || code === 48) && params[i + 1] === 2) {
      i += 5;
      continue;
    }
    applySimpleSgrCode(code, state, theme);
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

export function parseAnsiSpans(input: string, theme: AnsiTheme = 'dark'): readonly AnsiSpan[] {
  const esc = String.fromCharCode(0x1b);
  if (!input.includes(esc)) {
    return input ? [{ text: input }] : [];
  }
  const spans: AnsiSpan[] = [];
  const state: AnsiStyleState = {
    bold: false,
    dim: false,
    italic: false,
    underline: false,
    strikethrough: false,
  };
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
        applySgrParams(parseNumericParams(input.slice(escIdx + 2, endIdx)), state, theme);
      }
      cursor = endIdx + 1;
    } else {
      cursor = escIdx + 2;
    }
  }

  return spans;
}
