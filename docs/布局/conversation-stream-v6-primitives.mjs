import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { batonIcon, renderAntigravityLogo, renderBatonIcon } from './baton-icons-svg.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(SCRIPT_DIR, '../..');
export const OUT_DIR = SCRIPT_DIR;

// Native macOS installed fonts so Affinity Designer AND Chromium render identical glyph metrics!
export const SANS = 'Helvetica Neue, -apple-system, Arial, sans-serif';
export const MONO = 'Menlo, SF Mono, Monaco, monospace';

function extractPathD(relPath) {
  const raw = fs.readFileSync(path.join(REPO_ROOT, relPath), 'utf8');
  const match = raw.match(/\bd="([^"]+)"/);
  if (!match) {
    throw new Error(`Could not extract SVG path from ${relPath}`);
  }
  return match[1].replace(/\s+/g, ' ').trim();
}

const CLAUDE_PATH_D = extractPathD('packages/ui/src/icons/assets/claude.svg');
const OPENAI_PATH_D = extractPathD('packages/ui/src/icons/assets/openai-blossom-black.svg');

// Exact macOS AppKit glyph advances (em units) for HelveticaNeue Regular & Medium
const REG_ADV = {
  ' ': 0.278,
  '-': 0.389,
  '–': 0.5,
  '—': 1.0,
  ',': 0.278,
  ';': 0.278,
  ':': 0.278,
  '!': 0.259,
  '?': 0.556,
  '.': 0.278,
  '…': 1.0,
  '·': 0.278,
  "'": 0.278,
  '"': 0.426,
  '(': 0.259,
  ')': 0.259,
  '[': 0.259,
  ']': 0.259,
  '{': 0.333,
  '}': 0.333,
  '@': 0.8,
  '*': 0.352,
  '/': 0.333,
  '\\': 0.333,
  '&': 0.63,
  '#': 0.556,
  '%': 1.0,
  '•': 0.35,
  '`': 0.222,
  '^': 0.6,
  '+': 0.6,
  '<': 0.6,
  '=': 0.6,
  '>': 0.6,
  '|': 0.222,
  '~': 0.6,
  0: 0.556,
  1: 0.556,
  2: 0.556,
  3: 0.556,
  4: 0.556,
  5: 0.556,
  6: 0.556,
  7: 0.556,
  8: 0.556,
  9: 0.556,
  a: 0.537,
  A: 0.648,
  b: 0.593,
  B: 0.685,
  c: 0.537,
  C: 0.722,
  d: 0.593,
  D: 0.704,
  e: 0.537,
  E: 0.611,
  f: 0.296,
  F: 0.574,
  g: 0.574,
  G: 0.759,
  h: 0.556,
  H: 0.722,
  i: 0.222,
  I: 0.259,
  j: 0.222,
  J: 0.519,
  k: 0.519,
  K: 0.667,
  l: 0.222,
  L: 0.556,
  m: 0.853,
  M: 0.871,
  n: 0.556,
  N: 0.722,
  o: 0.574,
  O: 0.76,
  p: 0.593,
  P: 0.648,
  q: 0.593,
  Q: 0.76,
  r: 0.333,
  R: 0.685,
  s: 0.5,
  S: 0.648,
  t: 0.315,
  T: 0.574,
  u: 0.556,
  U: 0.722,
  v: 0.5,
  V: 0.611,
  w: 0.758,
  W: 0.926,
  x: 0.518,
  X: 0.611,
  y: 0.5,
  Y: 0.648,
  z: 0.48,
  Z: 0.611,
  '↗': 0.75,
  '↵': 0.82,
  '↻': 0.75,
  '▾': 0.55,
  '→': 0.92,
  '↑': 0.55,
  '↓': 0.55,
  '×': 0.58,
  '✓': 0.72,
  '›': 0.35,
  '⌘': 0.88,
};

const MED_ADV = {
  ' ': 0.278,
  '-': 0.389,
  '–': 0.5,
  '—': 1.0,
  ',': 0.278,
  ';': 0.278,
  ':': 0.278,
  '!': 0.278,
  '?': 0.556,
  '.': 0.278,
  '…': 1.0,
  '·': 0.278,
  "'": 0.278,
  '"': 0.444,
  '(': 0.278,
  ')': 0.278,
  '[': 0.296,
  ']': 0.296,
  '{': 0.296,
  '}': 0.296,
  '@': 0.8,
  '*': 0.37,
  '/': 0.352,
  '\\': 0.352,
  '&': 0.648,
  '#': 0.556,
  '%': 1.0,
  '•': 0.5,
  '`': 0.241,
  '^': 0.6,
  '+': 0.6,
  '<': 0.6,
  '=': 0.6,
  '>': 0.6,
  '|': 0.222,
  '~': 0.6,
  0: 0.556,
  1: 0.556,
  2: 0.556,
  3: 0.556,
  4: 0.556,
  5: 0.556,
  6: 0.556,
  7: 0.556,
  8: 0.556,
  9: 0.556,
  a: 0.556,
  A: 0.667,
  b: 0.611,
  B: 0.704,
  c: 0.556,
  C: 0.722,
  d: 0.611,
  D: 0.722,
  e: 0.556,
  E: 0.63,
  f: 0.315,
  F: 0.593,
  g: 0.593,
  G: 0.759,
  h: 0.574,
  H: 0.722,
  i: 0.241,
  I: 0.278,
  j: 0.241,
  J: 0.537,
  k: 0.537,
  K: 0.685,
  l: 0.241,
  L: 0.574,
  m: 0.87,
  M: 0.889,
  n: 0.574,
  N: 0.722,
  o: 0.593,
  O: 0.76,
  p: 0.611,
  P: 0.667,
  q: 0.611,
  Q: 0.76,
  r: 0.352,
  R: 0.704,
  s: 0.519,
  S: 0.648,
  t: 0.333,
  T: 0.593,
  u: 0.574,
  U: 0.722,
  v: 0.519,
  V: 0.611,
  w: 0.778,
  W: 0.944,
  x: 0.537,
  X: 0.648,
  y: 0.519,
  Y: 0.648,
  z: 0.5,
  Z: 0.63,
  '↗': 0.75,
  '↵': 0.82,
  '↻': 0.75,
  '▾': 0.55,
  '→': 0.92,
  '↑': 0.55,
  '↓': 0.55,
  '×': 0.58,
  '✓': 0.72,
  '›': 0.35,
  '⌘': 0.88,
};

const REG_ADV_MAP = new Map([...Object.entries(REG_ADV), ['_', 0.5], ['$', 0.556]]);
const MED_ADV_MAP = new Map([...Object.entries(MED_ADV), ['_', 0.5], ['$', 0.556]]);

// Exact glyph-width measurement matching native macOS Helvetica Neue & Menlo
export function measureText(text, size = 13, weight = 400, isMono = false) {
  const s = String(text);
  if (isMono) {
    return +(s.length * size * 0.602).toFixed(1);
  }
  const table = weight >= 500 ? MED_ADV_MAP : REG_ADV_MAP;
  const boldBoost = weight >= 600 ? 1.02 : 1.0;
  let units = 0;
  for (const ch of s) {
    const adv = table.get(ch);
    if (adv !== undefined) {
      units += adv;
    } else if (ch.charCodeAt(0) > 0x2e80) {
      units += 1.0;
    } else {
      units += 0.56;
    }
  }
  return +(units * size * boldBoost).toFixed(1);
}

// 1:1 token parity with packages/ui/src/tokens.css
export const LIGHT = {
  slug: 'light',
  shell: '#eef1f5',
  sidebar: '#f8f9fb',
  canvas: '#ffffff',
  popover: '#ffffff',
  codeBg: '#f8fafc',
  codeHeaderBg: '#f2f5f9',
  bubbleBg: '#f3f6f9',
  chipBg: '#f2f5f8',
  attachmentBg: '#f6f8fb',
  composerTray: '#f5f7fa',
  composerInner: '#ffffff',
  shadowColor: '#0f1720',
  selection: '#0f1720',
  selectionOp: '0.048',
  selectionSoftOp: '0.034',
  hover: '#0f1720',
  hoverOp: '0.035',
  borderShell: '#0f1720',
  borderShellOp: '0.085',
  borderSubtle: '#0f1720',
  borderSubtleOp: '0.085',
  borderDivider: '#0f1720',
  borderDividerOp: '0.065',
  borderControl: '#0f1720',
  borderControlOp: '0.12',
  railLine: '#0f1720',
  railLineOp: '0.10',
  text: '#111418',
  textSecondary: '#3b4351',
  textMuted: '#5d6775',
  textFaint: '#687280',
  actionFill: '#111418',
  actionText: '#ffffff',
  accent: '#0369a1',
  accentBg: '#edf7fe',
  accentText: '#0369a1',
  infoBg: '#eef5fe',
  successText: '#047857',
  successBg: '#eefaf4',
  diffAddBg: '#ecfdf5',
  diffAddText: '#15803d',
  diffDelBg: '#fef2f2',
  diffDelText: '#c81e1e',
  warnText: '#b45309',
  warnBg: '#fefbf2',
  warnBorder: '#d97706',
  dangerText: '#c81e1e',
  dangerBg: '#fef6f6',
  dangerBorder: '#c81e1e',
  mcpBg: '#eef2ff',
  mcpText: '#4338ca',
  claude: '#D97757',
  openai: '#111418',
  antigravity: '#2563eb',
  tooltipBg: '#18181b',
  tooltipFg: '#f8fafc',
  skeletonBg: '#e8edf3',
};

export const DARK = {
  slug: 'dark',
  shell: '#08090c',
  sidebar: '#0f1117',
  canvas: '#151821',
  popover: '#1c212c',
  codeBg: '#0e1117',
  codeHeaderBg: '#131720',
  bubbleBg: '#1a1f2a',
  chipBg: '#242a38',
  attachmentBg: '#1b202b',
  composerTray: '#1b202b',
  composerInner: '#232937',
  shadowColor: '#000000',
  selection: '#ffffff',
  selectionOp: '0.055',
  selectionSoftOp: '0.036',
  hover: '#ffffff',
  hoverOp: '0.04',
  borderShell: '#ffffff',
  borderShellOp: '0.10',
  borderSubtle: '#ffffff',
  borderSubtleOp: '0.09',
  borderDivider: '#ffffff',
  borderDividerOp: '0.075',
  borderControl: '#ffffff',
  borderControlOp: '0.14',
  railLine: '#ffffff',
  railLineOp: '0.11',
  text: '#eef1f6',
  textSecondary: '#c5cdd8',
  textMuted: '#8b94a3',
  textFaint: '#858fa1',
  actionFill: '#eef1f6',
  actionText: '#0b0d11',
  accent: '#38bdf8',
  accentBg: '#132030',
  accentText: '#7dd3fc',
  infoBg: '#131d2d',
  successText: '#6ee7b7',
  successBg: '#10241c',
  diffAddBg: '#12261e',
  diffAddText: '#6ee7b7',
  diffDelBg: '#2a1519',
  diffDelText: '#fda4af',
  warnText: '#fbbf24',
  warnBg: '#261e12',
  warnBorder: '#f59e0b',
  dangerText: '#fda4af',
  dangerBg: '#271519',
  dangerBorder: '#f87171',
  mcpBg: '#1a1c34',
  mcpText: '#a5b4fc',
  claude: '#D97757',
  openai: '#eef1f6',
  antigravity: '#60a5fa',
  tooltipBg: '#272c3a',
  tooltipFg: '#f8fafc',
  skeletonBg: '#262e3e',
};

export const ICONS = {
  sparkle: batonIcon('Sparkle'),
  terminal: batonIcon('Terminal'),
  wrench: batonIcon('Wrench'),
  fileText: batonIcon('FileText'),
  fileCode: batonIcon('FileCode'),
  search: batonIcon('Search'),
  link: batonIcon('Link'),
  shapes: batonIcon('Shapes'),
  gitDiff: batonIcon('GitDiff'),
  gitFork: batonIcon('GitFork'),
  gitBranch: batonIcon('GitBranch'),
  gitPr: batonIcon('GitPullRequest'),
  layers: batonIcon('Layers'),
  shieldWarn: batonIcon('ShieldWarning'),
  shieldCheck: batonIcon('ShieldCheck'),
  question: batonIcon('Question'),
  check: batonIcon('Check', { strokeWidth: 2.3 }),
  copy: batonIcon('Copy'),
  quote: batonIcon('Quote'),
  chevRight: batonIcon('ChevronRight'),
  chevDown: batonIcon('ChevronDown'),
  chevronsDown: batonIcon('ChevronsDown'),
  arrowUpRight: batonIcon('ArrowUpRight'),
  arrowUpLeft: batonIcon('ArrowUpRight', { mirrored: true }),
  arrowLeft: batonIcon('ArrowLeft'),
  panelRight: batonIcon('PanelRight'),
  ellipsis: batonIcon('Ellipsis'),
  bot: batonIcon('Bot'),
  messageSquare: batonIcon('MessageSquare'),
  loader: batonIcon('LoaderCircle'),
  alert: batonIcon('CircleAlert'),
  warnTri: batonIcon('TriangleAlert'),
  info: batonIcon('Info'),
  refresh: batonIcon('RefreshCw'),
  rotateCcw: batonIcon('RotateCcw'),
  plus: batonIcon('Plus'),
  arrowUp: batonIcon('ArrowUp', { strokeWidth: 2.2 }),
  folder: batonIcon('Folder'),
  folderOpen: batonIcon('FolderOpen'),
  eye: batonIcon('Eye'),
  list: batonIcon('List'),
  listChecks: batonIcon('ListChecks'),
  play: batonIcon('Play', { weight: 'fill' }),
  square: batonIcon('Square'),
  squareCheck: batonIcon('SquareCheck'),
  grip: batonIcon('GripVertical'),
  x: batonIcon('X'),
  archive: batonIcon('Archive'),
  inbox: batonIcon('Inbox'),
  pencil: batonIcon('Pencil'),
  lock: batonIcon('Lock'),
  imagePlus: batonIcon('ImagePlus'),
  paperclip: batonIcon('Paperclip'),
  atSign: batonIcon('AtSign'),
  circleX: batonIcon('CircleX'),
  circleDashed: batonIcon('CircleDashed'),
};

export function esc(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

// Unified optical centering helpers — EVERY row uses a single rowCY!
export function iconY(rowCY, size) {
  return +(rowCY - size / 2).toFixed(1);
}

export function textY(rowCY, size) {
  return +(rowCY + size * 0.34).toFixed(1);
}

export function boxY(rowCY, height) {
  return +(rowCY - height / 2).toFixed(1);
}

export function tx(x, y, content, opts = {}) {
  const {
    fill = '#eef1f6',
    size = 13,
    weight = 400,
    font = SANS,
    anchor = 'start',
    opacity,
  } = opts;
  const op = opacity !== undefined ? ` fill-opacity="${opacity}"` : '';
  return `<text x="${+Number(x).toFixed(1)}" y="${+Number(y).toFixed(1)}" fill="${fill}"${op} font-family="${font}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}">${esc(content)}</text>`;
}

// Preserves leading indentation & consecutive spaces reliably in Affinity & Chromium
export function txCode(x, y, rawLine, opts = {}) {
  const { size = 13, fill = '#eef1f6', weight = 400, opacity } = opts;
  const str = String(rawLine);
  const leadingMatch = str.match(/^( +)/);
  const leading = leadingMatch ? leadingMatch[1].length : 0;
  const shiftedX = +(x + leading * size * 0.602).toFixed(1);
  const rest = str.slice(leading).replace(/ {2,}/g, (spaces) => '\u00A0'.repeat(spaces.length));
  return tx(shiftedX, y, rest, { fill, size, weight, font: MONO, opacity });
}

export function ic(x, y, size, color, descriptor, opacity) {
  return renderBatonIcon(
    +Number(x).toFixed(1),
    +Number(y).toFixed(1),
    size,
    color,
    descriptor,
    opacity,
  );
}

export function claudeLogo(x, y, size, fill = '#D97757', opacity = 1) {
  const scale = size / 24;
  const op = opacity < 1 ? ` fill-opacity="${opacity}"` : '';
  return `<g transform="translate(${+Number(x).toFixed(1)} ${+Number(y).toFixed(1)}) scale(${scale.toFixed(5)})"><path fill="${fill}"${op} d="${CLAUDE_PATH_D}"/></g>`;
}

export function openaiLogo(x, y, size, fill, opacity = 1) {
  const scale = size / 358;
  const op = opacity < 1 ? ` fill-opacity="${opacity}"` : '';
  return `<g transform="translate(${+Number(x).toFixed(1)} ${+Number(y).toFixed(1)}) scale(${scale.toFixed(5)}) translate(-179 -179)"><path fill="${fill}"${op} d="${OPENAI_PATH_D}"/></g>`;
}

export { renderAntigravityLogo };

export function hline(x1, y, x2, theme, opOverride) {
  return `<line x1="${+Number(x1).toFixed(1)}" y1="${+Number(y).toFixed(1)}" x2="${+Number(x2).toFixed(1)}" y2="${+Number(y).toFixed(1)}" stroke="${theme.borderDivider}" stroke-opacity="${opOverride ?? theme.borderDividerOp}" stroke-width="1"/>`;
}

export function topRoundedRect(x, y, w, h, r, fill, fillOp) {
  const x0 = +Number(x).toFixed(1);
  const y0 = +Number(y).toFixed(1);
  const x1 = +(x + w).toFixed(1);
  const y1 = +(y + h).toFixed(1);
  const rr = +Number(r).toFixed(1);
  const fOp = fillOp !== undefined ? ` fill-opacity="${fillOp}"` : '';
  return `<path d="M ${x0} ${y1} L ${x0} ${+(y0 + rr).toFixed(1)} Q ${x0} ${y0} ${+(x0 + rr).toFixed(1)} ${y0} L ${+(x1 - rr).toFixed(1)} ${y0} Q ${x1} ${y0} ${x1} ${+(y0 + rr).toFixed(1)} L ${x1} ${y1} Z" fill="${fill}"${fOp}/>`;
}

export function ringRect(x, y, w, h, rx, fill, theme, kind = 'divider', fillOp) {
  const isDark = theme.slug === 'dark';
  const map = {
    divider: { stroke: theme.borderDivider, op: theme.borderDividerOp, sw: 0.7 },
    subtle: { stroke: theme.borderSubtle, op: theme.borderSubtleOp, sw: 0.75 },
    control: { stroke: theme.borderControl, op: theme.borderControlOp, sw: 0.75 },
    focusNeutral: { stroke: theme.borderControl, op: isDark ? '0.20' : '0.18', sw: 0.9 },
    shell: { stroke: theme.borderShell, op: theme.borderShellOp, sw: 0.9 },
    warn: { stroke: theme.warnBorder, op: '0.45', sw: 0.85 },
    info: { stroke: theme.accent, op: '0.32', sw: 0.85 },
    accent: { stroke: theme.accent, op: '0.78', sw: 1.0 },
    danger: { stroke: theme.dangerBorder, op: '0.48', sw: 0.85 },
  };
  const style = map[kind] ?? map.divider;
  const fOp = fillOp !== undefined ? ` fill-opacity="${fillOp}"` : '';
  return `<rect x="${+Number(x).toFixed(1)}" y="${+Number(y).toFixed(1)}" width="${+Number(w).toFixed(1)}" height="${+Number(h).toFixed(1)}" rx="${rx}" fill="${fill}"${fOp} stroke="${style.stroke}" stroke-opacity="${style.op}" stroke-width="${style.sw}"/>`;
}

export function buildDefs() {
  return `
    <filter id="cs-shadow-sm-light" x="-45%" y="-45%" width="190%" height="190%">
      <feGaussianBlur stdDeviation="6"/>
    </filter>
    <filter id="cs-shadow-sm-dark" x="-45%" y="-45%" width="190%" height="190%">
      <feGaussianBlur stdDeviation="7"/>
    </filter>
    <filter id="cs-shadow-key-light" x="-25%" y="-25%" width="150%" height="150%">
      <feGaussianBlur stdDeviation="2"/>
    </filter>
    <filter id="cs-shadow-key-dark" x="-25%" y="-25%" width="150%" height="150%">
      <feGaussianBlur stdDeviation="2.4"/>
    </filter>
    <filter id="cs-shadow-tray-light" x="-20%" y="-45%" width="140%" height="190%">
      <feGaussianBlur stdDeviation="6.5"/>
    </filter>
    <filter id="cs-shadow-tray-dark" x="-20%" y="-45%" width="140%" height="190%">
      <feGaussianBlur stdDeviation="8"/>
    </filter>
    <linearGradient id="cs-fade-top-light" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.92"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="cs-fade-top-dark" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#151821" stop-opacity="0.92"/>
      <stop offset="100%" stop-color="#151821" stop-opacity="0"/>
    </linearGradient>
  `;
}

export function renderFloatingSurface(x, y, w, h, rx, theme) {
  const isDark = theme.slug === 'dark';
  const sc = theme.shadowColor;
  const ambOp = isDark ? '0.46' : '0.11';
  const keyOp = isDark ? '0.28' : '0.055';
  const ambFilter = isDark ? 'cs-shadow-sm-dark' : 'cs-shadow-sm-light';
  const keyFilter = isDark ? 'cs-shadow-key-dark' : 'cs-shadow-key-light';
  const strokeOp = isDark ? '0.12' : '0.09';
  return `
    <rect x="${+Number(x).toFixed(1)}" y="${+(y + 4.5).toFixed(1)}" width="${+Number(w).toFixed(1)}" height="${+Number(h).toFixed(1)}" rx="${rx}" fill="${sc}" fill-opacity="${ambOp}" filter="url(#${ambFilter})"/>
    <rect x="${+Number(x).toFixed(1)}" y="${+(y + 1.2).toFixed(1)}" width="${+Number(w).toFixed(1)}" height="${+Number(h).toFixed(1)}" rx="${rx}" fill="${sc}" fill-opacity="${keyOp}" filter="url(#${keyFilter})"/>
    <rect x="${+Number(x).toFixed(1)}" y="${+Number(y).toFixed(1)}" width="${+Number(w).toFixed(1)}" height="${+Number(h).toFixed(1)}" rx="${rx}" fill="${theme.popover}" stroke="${theme.borderControl}" stroke-opacity="${strokeOp}" stroke-width="0.65"/>
  `;
}

export function renderBadgePill(rightX, centerY, label, bg, fg, theme) {
  const h = 22;
  const w = Math.round(measureText(label, 11.5, 600, true) + 20);
  const x = rightX - w;
  const y = boxY(centerY, h);
  return `
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="11" fill="${bg}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.6"/>
    ${tx(x + w / 2, textY(centerY, 11.5), label, { fill: fg, size: 11.5, weight: 600, font: MONO, anchor: 'middle' })}
  `;
}

export function renderCardFrame(id, x, y, w, h, title, badge, theme) {
  const hdrCY = y + 23;
  return `
    <g id="${id}">
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${theme.canvas}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.8"/>
      ${tx(x + 20, textY(hdrCY, 14), title, { fill: theme.text, size: 14, weight: 600 })}
      ${renderBadgePill(x + w - 16, hdrCY, badge, theme.accentBg, theme.accentText, theme)}
      ${hline(x, y + 46, x + w, theme)}
  `;
}

export function renderKindBadge(centerX, centerY, letter, kind, theme) {
  const map = {
    M: { bg: theme.accentBg, fg: theme.accentText },
    A: { bg: theme.successBg, fg: theme.successText },
    D: { bg: theme.dangerBg, fg: theme.dangerText },
    R: { bg: theme.warnBg, fg: theme.warnText },
  };
  const style = map[kind] ?? map.M;
  const sz = 18;
  const bx = +(centerX - sz / 2).toFixed(1);
  const by = +(centerY - sz / 2).toFixed(1);
  return `
    <rect x="${bx}" y="${by}" width="${sz}" height="${sz}" rx="4.5" fill="${style.bg}"/>
    ${tx(centerX, textY(centerY, 11), letter, { fill: style.fg, size: 11, weight: 600, font: MONO, anchor: 'middle' })}
  `;
}

export function renderDiffStats(rightX, rowCY, addStr, delStr, theme, size = 12) {
  const by = textY(rowCY, size);
  let out = '';
  let cursor = rightX;
  if (delStr) {
    out += tx(cursor, by, delStr, {
      fill: theme.diffDelText,
      size,
      font: MONO,
      weight: 600,
      anchor: 'end',
    });
    cursor -= measureText(delStr, size, 600, true) + 7;
  }
  if (addStr) {
    out += tx(cursor, by, addStr, {
      fill: theme.diffAddText,
      size,
      font: MONO,
      weight: 600,
      anchor: 'end',
    });
  }
  return out;
}

const SEG_WIDTH = {
  text: (seg) => measureText(seg.text, seg.size ?? 13, seg.weight ?? 400, seg.mono ?? false),
  code: (seg) => Math.round(measureText(seg.text, seg.size ?? 12, 400, true) + 12),
  icon: (seg) => seg.size ?? 14,
  dot: (seg) => (seg.r ?? 4) * 2,
  chip: (seg) => {
    const iconW = seg.icon ? (seg.iconSize ?? 12) + 5 : 0;
    const textW = measureText(seg.text, seg.size ?? 11.5, seg.weight ?? 600, seg.mono ?? true);
    return Math.round(iconW + textW + (seg.padX ?? 7) * 2);
  },
  btn: (seg) => {
    const iconW = seg.icon ? (seg.iconSize ?? 14) + 6 : 0;
    const textW = measureText(seg.text, seg.size ?? 12.5, seg.weight ?? 500, seg.mono ?? false);
    return Math.round(iconW + textW + (seg.padX ?? 10) * 2);
  },
  vsep: () => 1,
};

function measureSegWidth(seg) {
  const fn = SEG_WIDTH[seg.type];
  return fn ? fn(seg) : 0;
}

export function measureFlow(items) {
  let w = 0;
  for (const seg of items) {
    if (seg.gap) {
      w += seg.gap;
    }
    w += measureSegWidth(seg);
  }
  return +w.toFixed(1);
}

function renderSegText(cursor, rowCY, seg, theme) {
  const size = seg.size ?? 13;
  const weight = seg.weight ?? 400;
  const isMono = seg.mono ?? false;
  return {
    width: measureText(seg.text, size, weight, isMono),
    svg: tx(cursor, textY(rowCY, size), seg.text, {
      fill: seg.fill ?? theme.text,
      size,
      weight,
      font: isMono ? MONO : SANS,
      opacity: seg.opacity,
    }),
  };
}

function renderSegCode(cursor, rowCY, seg, theme) {
  const size = seg.size ?? 12;
  const h = +(size + 6).toFixed(1);
  const w = Math.round(measureText(seg.text, size, 400, true) + 12);
  const rect = `<rect x="${+cursor.toFixed(1)}" y="${boxY(rowCY, h)}" width="${w}" height="${h}" rx="4.5" fill="${theme.chipBg}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="0.6"/>`;
  return {
    width: w,
    svg:
      rect +
      tx(cursor + 6, textY(rowCY, size), seg.text, {
        fill: seg.fill ?? theme.text,
        size,
        font: MONO,
      }),
  };
}

function renderSegChip(cursor, rowCY, seg, theme) {
  const size = seg.size ?? 11.5;
  const weight = seg.weight ?? 600;
  const isMono = seg.mono ?? true;
  const padX = seg.padX ?? 7;
  const h = seg.h ?? 20;
  const iconSz = seg.iconSize ?? 12;
  const w = SEG_WIDTH.chip(seg);
  const strokeAttr = seg.stroke
    ? ` stroke="${seg.stroke}" stroke-opacity="${seg.strokeOp ?? '0.28'}" stroke-width="0.65"`
    : '';
  let svg = `<rect x="${+cursor.toFixed(1)}" y="${boxY(rowCY, h)}" width="${w}" height="${h}" rx="${seg.rx ?? 4.5}" fill="${seg.bg ?? theme.chipBg}"${strokeAttr}/>`;
  let innerX = cursor + padX;
  if (seg.icon) {
    svg += ic(
      innerX,
      iconY(rowCY, iconSz),
      iconSz,
      seg.iconColor ?? seg.fill ?? theme.textMuted,
      seg.icon,
    );
    innerX += iconSz + 5;
  }
  svg += tx(innerX, textY(rowCY, size), seg.text, {
    fill: seg.fill ?? theme.textMuted,
    size,
    weight,
    font: isMono ? MONO : SANS,
  });
  return { width: w, svg };
}

function renderBtnSurface(cursor, ry, w, h, seg, theme) {
  const rx = seg.rx ?? 6.5;
  if (seg.solid) {
    return `<rect x="${+cursor.toFixed(1)}" y="${ry}" width="${w}" height="${h}" rx="${rx}" fill="${seg.bg ?? theme.actionFill}"/>`;
  }
  if (seg.ringKind) {
    return ringRect(cursor, ry, w, h, rx, seg.bg ?? theme.canvas, theme, seg.ringKind);
  }
  if (seg.bg) {
    const op = seg.bgOp ? ` fill-opacity="${seg.bgOp}"` : '';
    return `<rect x="${+cursor.toFixed(1)}" y="${ry}" width="${w}" height="${h}" rx="${rx}" fill="${seg.bg}"${op}/>`;
  }
  return '';
}

function renderSegBtn(cursor, rowCY, seg, theme) {
  const size = seg.size ?? 12.5;
  const weight = seg.weight ?? 500;
  const padX = seg.padX ?? 10;
  const h = seg.h ?? 26;
  const iconSz = seg.iconSize ?? 14;
  const w = SEG_WIDTH.btn(seg);
  let svg = renderBtnSurface(cursor, boxY(rowCY, h), w, h, seg, theme);
  let innerX = cursor + padX;
  if (seg.icon) {
    svg += ic(
      innerX,
      iconY(rowCY, iconSz),
      iconSz,
      seg.iconColor ?? seg.fill ?? theme.text,
      seg.icon,
    );
    innerX += iconSz + 6;
  }
  const textFill = seg.fill ?? (seg.solid ? theme.actionText : theme.text);
  svg += tx(innerX, textY(rowCY, size), seg.text, {
    fill: textFill,
    size,
    weight,
    font: seg.mono ? MONO : SANS,
  });
  return { width: w, svg };
}

const SEG_RENDER = {
  text: renderSegText,
  code: renderSegCode,
  icon: (cursor, rowCY, seg, theme) => {
    const size = seg.size ?? 14;
    return {
      width: size,
      svg: ic(
        cursor,
        iconY(rowCY, size),
        size,
        seg.color ?? theme.textMuted,
        seg.icon,
        seg.opacity,
      ),
    };
  },
  dot: (cursor, rowCY, seg, theme) => {
    const r = seg.r ?? 4;
    return {
      width: r * 2,
      svg: `<circle cx="${+(cursor + r).toFixed(1)}" cy="${+rowCY.toFixed(1)}" r="${r}" fill="${seg.fill ?? theme.accent}"/>`,
    };
  },
  chip: renderSegChip,
  btn: renderSegBtn,
  vsep: (cursor, rowCY, seg, theme) => {
    const h = seg.h ?? 15;
    return {
      width: 1,
      svg: `<line x1="${+cursor.toFixed(1)}" y1="${+(rowCY - h / 2).toFixed(1)}" x2="${+cursor.toFixed(1)}" y2="${+(rowCY + h / 2).toFixed(1)}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>`,
    };
  },
};

// Optical rowCY-aligned horizontal flow engine (zero baseline drift, zero uneven gaps!)
export function renderFlowCY(startX, rowCY, items, theme) {
  let cursor = startX;
  let svg = '';
  for (const seg of items) {
    if (seg.gap) {
      cursor += seg.gap;
    }
    const fn = SEG_RENDER[seg.type];
    if (fn) {
      const part = fn(cursor, rowCY, seg, theme);
      svg += part.svg;
      cursor += part.width;
    }
  }
  return { endX: +cursor.toFixed(1), width: +(cursor - startX).toFixed(1), svg };
}

// Right-aligned optical flow helper (flush against rightX with zero uneven gaps!)
export function renderFlowRightCY(rightX, rowCY, items, theme) {
  const totalW = measureFlow(items);
  return renderFlowCY(+(rightX - totalW).toFixed(1), rowCY, items, theme);
}

// Centered inline system divider (resting = NO border/bg; hovered = subtle hover pill!)
export function renderCenteredOriginDivider(
  x,
  rowCY,
  w,
  iconDesc,
  iconColor,
  leadText,
  tailText,
  theme,
  hovered = false,
) {
  const textSz = 12;
  const items = [
    { type: 'icon', icon: iconDesc, size: 14, color: iconColor },
    {
      type: 'text',
      gap: 6,
      text: leadText,
      size: textSz,
      weight: hovered ? 600 : 500,
      fill: hovered ? theme.text : theme.textSecondary,
    },
    { type: 'text', gap: 6, text: '·', size: textSz, fill: theme.textFaint },
    {
      type: 'text',
      gap: 6,
      text: tailText,
      size: textSz,
      fill: hovered ? theme.textSecondary : theme.textMuted,
    },
  ];
  const contentW = measureFlow(items);
  const padX = hovered ? 14 : 10;
  const pillW = Math.round(contentW + padX * 2);
  const pillX = Math.round(x + (w - pillW) / 2);
  const flow = renderFlowCY(pillX + padX, rowCY, items, theme);
  const bgPill = hovered
    ? ringRect(pillX, boxY(rowCY, 28), pillW, 28, 14, theme.sidebar, theme, 'control')
    : '';
  const lineGap = hovered ? 10 : 6;
  return `
    <line x1="${x}" y1="${rowCY}" x2="${pillX - lineGap}" y2="${rowCY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${bgPill}
    ${flow.svg}
    <line x1="${pillX + pillW + lineGap}" y1="${rowCY}" x2="${x + w}" y2="${rowCY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
  `;
}

// 20x20 2-letter monogram (10px mono inside 20x20 badge is the single intentional compact exception)
export function renderMonogram(bx, centerY, label, theme) {
  const isDark = theme.slug === 'dark';
  const sz = 20;
  return `
    <rect x="${bx}" y="${boxY(centerY, sz)}" width="${sz}" height="${sz}" rx="5" fill="${isDark ? '#132030' : '#edf7fe'}"/>
    ${tx(bx + sz / 2, textY(centerY, 10), label, { fill: isDark ? '#7dd3fc' : '#0369a1', size: 10, weight: 700, font: MONO, anchor: 'middle' })}
  `;
}

export function renderQuotaRing(cx, cy, ratio, theme, opts = {}) {
  const { r = 7.9, strokeW = 2.2 } = opts;
  const clamped = Math.max(0, Math.min(1, ratio));
  const isDark = theme.slug === 'dark';
  const trackColor = isDark ? '#ffffff' : '#0f1720';
  const trackOp = isDark ? '0.16' : '0.14';
  let arcColor = isDark ? '#c5cdd8' : '#4b5563';
  if (clamped >= 0.9) {
    arcColor = isDark ? '#fb7185' : '#dc2626';
  } else if (clamped >= 0.75) {
    arcColor = isDark ? '#fbbf24' : '#d97706';
  }
  let arc = '';
  if (clamped >= 0.995) {
    arc = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${arcColor}" stroke-width="${strokeW}"/>`;
  } else if (clamped > 0.005) {
    const startAngle = -Math.PI / 2;
    const endAngle = startAngle + clamped * Math.PI * 2;
    const x1 = cx + r * Math.cos(startAngle);
    const y1 = cy + r * Math.sin(startAngle);
    const x2 = cx + r * Math.cos(endAngle);
    const y2 = cy + r * Math.sin(endAngle);
    const largeArc = clamped > 0.5 ? 1 : 0;
    arc = `<path d="M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}" fill="none" stroke="${arcColor}" stroke-width="${strokeW}" stroke-linecap="round"/>`;
  }
  return `
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${trackColor}" stroke-opacity="${trackOp}" stroke-width="${strokeW}"/>
    ${arc}
  `;
}

export function renderTooltip(tipCenterX, arrowTipY, label, theme) {
  const isDark = theme.slug === 'dark';
  const w = Math.round(measureText(label, 11.5, 500, false) + 20);
  const x = Math.round(tipCenterX - w / 2);
  const boxYTop = arrowTipY + 4;
  const boxCY = arrowTipY + 16;
  const sc = theme.shadowColor;
  const ambOp = isDark ? '0.45' : '0.14';
  const keyOp = isDark ? '0.28' : '0.08';
  const ambFilter = isDark ? 'cs-shadow-sm-dark' : 'cs-shadow-sm-light';
  const keyFilter = isDark ? 'cs-shadow-key-dark' : 'cs-shadow-key-light';
  const ringStroke = isDark ? '#ffffff' : '#0f1720';
  const ringOp = isDark ? '0.16' : '0.14';
  return `
    <rect x="${x}" y="${boxYTop + 3.5}" width="${w}" height="24" rx="5.5" fill="${sc}" fill-opacity="${ambOp}" filter="url(#${ambFilter})"/>
    <rect x="${x}" y="${boxYTop + 1}" width="${w}" height="24" rx="5.5" fill="${sc}" fill-opacity="${keyOp}" filter="url(#${keyFilter})"/>
    <rect x="${x}" y="${boxYTop}" width="${w}" height="24" rx="5.5" fill="${theme.tooltipBg}" stroke="${ringStroke}" stroke-opacity="${ringOp}" stroke-width="0.7"/>
    <polygon points="${tipCenterX - 4.5},${boxYTop + 0.8} ${tipCenterX + 4.5},${boxYTop + 0.8} ${tipCenterX},${arrowTipY}" fill="${theme.tooltipBg}"/>
    <path d="M ${tipCenterX - 4.5} ${boxYTop} L ${tipCenterX} ${arrowTipY} L ${tipCenterX + 4.5} ${boxYTop}" fill="none" stroke="${ringStroke}" stroke-opacity="${ringOp}" stroke-width="0.7" stroke-linejoin="round"/>
    ${tx(tipCenterX, textY(boxCY, 11.5), label, { fill: theme.tooltipFg, size: 11.5, weight: 500, anchor: 'middle' })}
  `;
}
