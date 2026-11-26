import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '../..');
const OUT_FILE = path.join(SCRIPT_DIR, 'batonai-task-board-v2-2624x3920.svg');

const SANS = 'Inter, -apple-system, BlinkMacSystemFont, Helvetica Neue, Arial, sans-serif';
const MONO = 'SF Mono, Menlo, Monaco, monospace';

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

const LIGHT = {
  slug: 'light',
  shell: '#eef1f5',
  sidebar: '#f8f9fb',
  canvas: '#ffffff',
  input: '#ffffff',
  surfaceMuted: '#f3f5f8',
  card: '#ffffff',
  popover: '#ffffff',
  composerTray: '#f5f7fa',
  composerInner: '#ffffff',
  selection: '#0f1720',
  selectionOp: '0.055',
  hover: '#0f1720',
  hoverOp: '0.032',
  borderShell: '#0f1720',
  borderShellOp: '0.085',
  borderSubtle: '#0f1720',
  borderSubtleOp: '0.085',
  borderDivider: '#0f1720',
  borderDividerOp: '0.06',
  borderControl: '#0f1720',
  borderControlOp: '0.12',
  text: '#111418',
  textSecondary: '#3b4452',
  textMuted: '#5d6775',
  textFaint: '#8c95a3',
  actionFill: '#111418',
  actionText: '#ffffff',
  accent: '#0369a1',
  accentBg: '#edf7fe',
  accentBorder: '#7dd3fc',
  successText: '#047857',
  successBg: '#eefaf4',
  warningText: '#b45309',
  warningBg: '#fefbf2',
  dangerText: '#c81e1e',
  dangerBg: '#fef6f6',
  purpleText: '#6d28d9',
  purpleBg: '#f3effe',
  badgeTones: [
    { fill: '#edf7fe', text: '#0369a1' },
    { fill: '#eef2ff', text: '#4338ca' },
    { fill: '#f3effe', text: '#6d28d9' },
    { fill: '#fff0f2', text: '#be123c' },
    { fill: '#fef8e6', text: '#b45309' },
    { fill: '#e8f9f1', text: '#047857' },
  ],
  claude: '#D97757',
  openai: '#111418',
  shadowColor: '#0f1720',
};

const DARK = {
  slug: 'dark',
  shell: '#08090c',
  sidebar: '#0f1117',
  canvas: '#151821',
  input: '#171b24',
  surfaceMuted: '#171b24',
  card: '#151821',
  popover: '#1c212c',
  composerTray: '#1b202b',
  composerInner: '#232937',
  selection: '#ffffff',
  selectionOp: '0.06',
  hover: '#ffffff',
  hoverOp: '0.032',
  borderShell: '#ffffff',
  borderShellOp: '0.1',
  borderSubtle: '#ffffff',
  borderSubtleOp: '0.09',
  borderDivider: '#ffffff',
  borderDividerOp: '0.07',
  borderControl: '#ffffff',
  borderControlOp: '0.14',
  text: '#eef1f6',
  textSecondary: '#c2cad6',
  textMuted: '#8b94a3',
  textFaint: '#646d7d',
  actionFill: '#eef1f6',
  actionText: '#0b0d11',
  accent: '#38bdf8',
  accentBg: '#132030',
  accentBorder: '#0284c7',
  successText: '#6ee7b7',
  successBg: '#10241c',
  warningText: '#fbbf24',
  warningBg: '#261e12',
  dangerText: '#fda4af',
  dangerBg: '#271519',
  purpleText: '#c4b5fd',
  purpleBg: '#211a31',
  badgeTones: [
    { fill: '#132030', text: '#7dd3fc' },
    { fill: '#1a1c31', text: '#a5b4fc' },
    { fill: '#211a31', text: '#c4b5fd' },
    { fill: '#2b1620', text: '#fda4af' },
    { fill: '#2a2013', text: '#fcd34d' },
    { fill: '#12261f', text: '#6ee7b7' },
  ],
  claude: '#D97757',
  openai: '#eef1f6',
  shadowColor: '#000000',
};

function esc(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function tx(x, y, content, opts = {}) {
  const {
    size = 12,
    fill = '#111418',
    weight = 400,
    font = SANS,
    anchor = 'start',
    opacity,
  } = opts;
  const op = opacity !== undefined ? ` fill-opacity="${opacity}"` : '';
  return `<text x="${x}" y="${y}" fill="${fill}"${op} font-family="${font}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}">${esc(content)}</text>`;
}

const ICONS = {
  chat: '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  inbox:
    '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  tasks:
    '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 7v10"/><path d="M12 7v6"/><path d="M16 7v8"/>',
  listTodo:
    '<rect x="3" y="5" width="6" height="6" rx="1"/><path d="m3 17 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>',
  circleUser:
    '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="10" r="3"/><path d="M7 20.662V19a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1.662"/>',
  bellDot:
    '<path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M13.916 2.314A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.74 7.327A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673 9 9 0 0 1-.585-.665"/><circle cx="18" cy="8" r="3"/>',
  bot: '<rect x="3" y="8" width="18" height="12" rx="3"/><path d="M12 4v4"/><circle cx="9" cy="14" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="14" r="1.2" fill="currentColor" stroke="none"/>',
  skills: '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/>',
  settings:
    '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  sliders:
    '<line x1="21" y1="4" x2="14" y2="4"/><line x1="10" y1="4" x2="3" y2="4"/><line x1="21" y1="12" x2="12" y2="12"/><line x1="8" y1="12" x2="3" y2="12"/><line x1="21" y1="20" x2="16" y2="20"/><line x1="12" y1="20" x2="3" y2="20"/><line x1="14" y1="2" x2="14" y2="6"/><line x1="8" y1="10" x2="8" y2="14"/><line x1="16" y1="18" x2="16" y2="22"/>',
  sidebar: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
  sidebarRight: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>',
  chevLeft: '<path d="m15 18-6-6 6-6"/>',
  chevRight: '<path d="m9 18 6-6-6-6"/>',
  chevDown: '<path d="m6 9 6 6 6-6"/>',
  chevUp: '<path d="m18 15-6-6-6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  ellipsis:
    '<circle cx="5" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.5" fill="currentColor" stroke="none"/>',
  maximize:
    '<polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/>',
  gitBranch:
    '<line x1="6" y1="3" x2="6" y2="15"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  paperclip:
    '<path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m9 12 2 2 4-4"/>',
  circleDashed: '<circle cx="12" cy="12" r="9" stroke-dasharray="3 3"/>',
  circle: '<circle cx="12" cy="12" r="9"/>',
  loader: '<path d="M21 12a9 9 0 1 1-6.22-8.56"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  trash:
    '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  arrowLeft: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  arrowUp: '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
  panelLeftClose:
    '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/><path d="m16 15-3-3 3-3"/>',
  alertCircle:
    '<circle cx="12" cy="12" r="9"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>',
  pin: '<line x1="12" y1="17" x2="12" y2="22"/><path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z"/>',
  filter: '<polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>',
};

function icon(x, y, size, color, name, strokeWidth = 1.85, opacity) {
  const inner = ICONS[name];
  if (!inner) {
    throw new Error(`Unknown icon: ${name}`);
  }
  const scale = size / 24;
  const op = opacity !== undefined ? ` opacity="${opacity}"` : '';
  return `<g transform="translate(${x} ${y}) scale(${scale.toFixed(4)})" fill="none" stroke="${color}" color="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round"${op}>${inner}</g>`;
}

function claudeIcon(x, y, size, fill = '#D97757') {
  const scale = size / 24;
  return `<g transform="translate(${x} ${y}) scale(${scale.toFixed(5)})"><path fill="${fill}" d="${CLAUDE_PATH_D}"/></g>`;
}

function openaiIcon(x, y, size, fill) {
  const scale = size / 358;
  return `<g transform="translate(${x} ${y}) scale(${scale.toFixed(5)}) translate(-179 -179)"><path fill="${fill}" d="${OPENAI_PATH_D}"/></g>`;
}

function priorityGlyph(x, y, level, theme) {
  if (level === 'urgent') {
    return `<rect x="${x}" y="${y}" width="12" height="12" rx="3" fill="${theme.dangerText}"/>
      ${tx(x + 6, y + 9.4, '!', { size: 9, weight: 700, fill: '#ffffff', anchor: 'middle' })}`;
  }
  const activeBars = level === 'high' ? 3 : level === 'medium' ? 2 : level === 'low' ? 1 : 0;
  const activeColor = level === 'high' ? '#f59e0b' : theme.textSecondary;
  const heights = [4, 7, 10];
  return heights
    .map((h, i) => {
      const filled = i < activeBars;
      return `<rect x="${x + i * 4}" y="${y + 11 - h}" width="2.4" height="${h}" rx="1" fill="${filled ? activeColor : theme.textMuted}" fill-opacity="${filled ? '1' : '0.3'}"/>`;
    })
    .join('');
}

function statusDotIcon(x, y, key, theme, size = 13) {
  switch (key) {
    case 'backlog':
      return icon(x, y, size, theme.textMuted, 'circleDashed', 2);
    case 'in_progress':
      return icon(x, y, size, '#f59e0b', 'loader', 2);
    case 'in_review':
      return icon(x, y, size, theme.accent, 'eye', 2);
    case 'done':
      return icon(x, y, size, theme.successText, 'checkCircle', 2);
    default:
      return icon(x, y, size, theme.textMuted, 'circle', 2);
  }
}

function estTextW(text, size, font = SANS, weight = 400) {
  let units = 0;
  for (const ch of text) {
    if (font === MONO) {
      units += 0.64;
    } else if ('ijlI1.,:;|!·/ '.includes(ch)) {
      units += 0.34;
    } else if ('mwMW@%#&'.includes(ch)) {
      units += 0.86;
    } else if (ch >= 'A' && ch <= 'Z') {
      units += 0.68;
    } else {
      units += 0.56;
    }
  }
  const weightBoost = weight >= 600 ? 1.05 : weight >= 500 ? 1.02 : 1;
  return Math.ceil(units * size * weightBoost);
}

function pill(x, y, text, opts = {}) {
  const {
    h = 20,
    px = 8,
    rx = 4,
    bg,
    bgOp,
    textColor,
    borderColor,
    borderOp = '0.1',
    size = 10.5,
    weight = 500,
    dotColor,
    font = SANS,
    minW = 0,
  } = opts;
  const textW = estTextW(text, size, font, weight);
  const estW = Math.max(minW, textW + px * 2 + (dotColor ? 11 : 0) + 2);
  const stroke = borderColor
    ? ` stroke="${borderColor}" stroke-opacity="${borderOp}" stroke-width="0.75"`
    : '';
  const fillOp = bgOp !== undefined ? ` fill-opacity="${bgOp}"` : '';
  const dot = dotColor
    ? `<circle cx="${x + px + 3}" cy="${y + h / 2}" r="3" fill="${dotColor}"/>`
    : '';
  const txX = x + px + (dotColor ? 11 : 0);
  return {
    w: estW,
    svg: `<g>
      <rect x="${x}" y="${y}" width="${estW}" height="${h}" rx="${Math.min(rx, h / 2)}" fill="${bg}"${fillOp}${stroke}/>
      ${dot}
      ${tx(txX, y + h / 2 + size * 0.34, text, { size, weight, fill: textColor, font })}
    </g>`,
  };
}

/**
 * BatonAI Button primitive (`packages/ui/src/components/button/button.tsx`):
 * - default: solid actionFill + actionText
 * - outline: bg-input + border-control + text-foreground
 * - destructive: bg-dangerBg + border-danger/25 + text-dangerText
 * - size xs=24px, sm=28px, rounded-md (rx=6)
 */
function batonBtn(x, y, label, theme, opts = {}) {
  const { variant = 'outline', size = 'xs', iconName, minW = 0, px: padX } = opts;
  const h = size === 'sm' ? 28 : 24;
  const fontSize = size === 'sm' ? 11.5 : 10.5;
  const px = padX ?? (size === 'sm' ? 10 : 8);
  const iconSpace = iconName ? 16 : 0;
  const textW = estTextW(label, fontSize, SANS, 500);
  const w = Math.max(minW, textW + px * 2 + iconSpace + 2);

  let fill = theme.input;
  let textColor = theme.text;
  let stroke = ` stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.85"`;

  if (variant === 'default') {
    fill = theme.actionFill;
    textColor = theme.actionText;
    stroke = '';
  } else if (variant === 'destructive') {
    fill = theme.dangerBg;
    textColor = theme.dangerText;
    stroke = ` stroke="${theme.dangerText}" stroke-opacity="0.26" stroke-width="0.85"`;
  }

  const content = iconName
    ? `${icon(x + px, y + (h - 12) / 2, 12, textColor, iconName, 1.85)}
       ${tx(x + px + 16, y + h / 2 + fontSize * 0.34, label, { size: fontSize, weight: 500, fill: textColor })}`
    : tx(x + w / 2, y + h / 2 + fontSize * 0.34, label, {
        size: fontSize,
        weight: 500,
        fill: textColor,
        anchor: 'middle',
      });

  return {
    w,
    svg: `<g>
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${fill}"${stroke}/>
      ${content}
    </g>`,
  };
}

/**
 * BatonAI Agent GUI MessageComposer (`appearance="dock"`):
 * - Outer tray: rx=16 (--baton-radius-composer-tray), bg-composer-tray
 * - Inner editor: rx=13 (--baton-radius-composer), bg-composer
 * - Bottom toolbar: left file upload icon button only + right 28x28 circular pill ArrowUp send button
 */
function renderCommentComposer(x, y, w, h, placeholder, theme) {
  const innerH = h - 38;
  const sendSize = 26;
  const sendX = x + w - 8 - sendSize;
  const sendY = y + h - 6 - sendSize;
  return `<g>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="16" fill="${theme.composerTray}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.8"/>
    <rect x="${x + 4}" y="${y + 4}" width="${w - 8}" height="${innerH}" rx="13" fill="${theme.composerInner}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.slug === 'dark' ? '0.11' : '0.1'}" stroke-width="0.5"/>
    ${tx(x + 15, y + 25, placeholder, { size: 11.5, fill: theme.textMuted })}
    ${icon(x + 14, y + h - 25.5, 14, theme.textMuted, 'paperclip', 1.75)}
    <circle cx="${sendX + sendSize / 2}" cy="${sendY + sendSize / 2}" r="${sendSize / 2}" fill="${theme.actionFill}"/>
    ${icon(sendX + 6.5, sendY + 6.5, 13, theme.actionText, 'arrowUp', 2.2)}
  </g>`;
}

function panelSurface(x, y, w, h, rx, theme, variant = 'md') {
  const isDark = theme.slug === 'dark';
  const filter =
    variant === 'lg'
      ? isDark
        ? 'shadow-lg-dark'
        : 'shadow-lg-light'
      : isDark
        ? 'shadow-md-dark'
        : 'shadow-md-light';
  const dy = variant === 'lg' ? 12 : 8;
  const op = isDark ? (variant === 'lg' ? '0.6' : '0.46') : variant === 'lg' ? '0.16' : '0.12';
  return `
    <rect x="${x}" y="${y + dy}" width="${w}" height="${h}" rx="${rx}" fill="${theme.shadowColor}" fill-opacity="${op}" filter="url(#${filter})"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${theme.popover}" stroke="${theme.borderControl}" stroke-opacity="${isDark ? '0.14' : '0.12'}" stroke-width="0.85"/>`;
}

/**
 * BatonAI Shell — Notice: NO standalone Projects icon on IconRail.
 * Only Chat / Search / Inbox / Tasks / Agents / Skills (+ Settings at bottom).
 */
function renderShell(theme, opts) {
  const { activeRail = 'tasks', tabs, clipId, bodySvg, showTasksBadge = false } = opts;
  const W = 1280;
  const H = 820;
  const sheetX = 48;
  const sheetY = 40;
  const sheetW = 1226;
  const sheetH = 774;
  const sheetR = 10;

  // Projects removed from IconRail — folded into Tasks WorkPanel!
  const railItems = [
    { key: 'chat', icon: 'chat', y: 54 },
    { key: 'search', icon: 'search', y: 94 },
    { key: 'inbox', icon: 'inbox', y: 134 },
    { key: 'tasks', icon: 'tasks', y: 174 },
    { key: 'agents', icon: 'bot', y: 214 },
    { key: 'skills', icon: 'skills', y: 254 },
  ];

  const railSvg = railItems
    .map((item) => {
      const isActive = item.key === activeRail;
      const bg = isActive
        ? `<rect x="6" y="${item.y - 9}" width="36" height="36" rx="8" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
           <rect x="2" y="${item.y - 1}" width="2" height="20" rx="1" fill="${theme.text}"/>`
        : '';
      const badge =
        item.key === 'tasks' && showTasksBadge
          ? `<circle cx="35" cy="${item.y - 2}" r="3.2" fill="#f59e0b"/>`
          : '';
      return `${bg}${icon(15, item.y, 18, isActive ? theme.text : theme.textMuted, item.icon, isActive ? 2 : 1.75)}${badge}`;
    })
    .join('\n');

  const tabsSvg = tabs
    .map((tab, idx) => {
      const tx0 = 166 + idx * 176;
      const tw = 168;
      if (tab.active) {
        return `<g>
          <path d="M ${tx0} 40 L ${tx0} 13 Q ${tx0} 7 ${tx0 + 6} 7 L ${tx0 + tw - 6} 7 Q ${tx0 + tw} 7 ${tx0 + tw} 13 L ${tx0 + tw} 40 Z" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="0.7"/>
          <rect x="${tx0 + 0.5}" y="38.5" width="${tw - 1}" height="3" fill="${theme.canvas}"/>
          ${icon(tx0 + 10, 17, 13, theme.text, tab.icon, 1.85)}
          ${tx(tx0 + 28, 27.5, tab.title, { size: 11.5, weight: 500, fill: theme.text })}
          ${icon(tx0 + tw - 20, 18, 11, theme.textMuted, 'x', 1.7, 0.7)}
        </g>`;
      }
      return `<g>
        ${icon(tx0 + 10, 17, 13, theme.textMuted, tab.icon, 1.7)}
        ${tx(tx0 + 28, 27.5, tab.title, { size: 11.5, weight: 400, fill: theme.textMuted })}
      </g>`;
    })
    .join('\n');

  return {
    clipDef: `<clipPath id="${clipId}"><rect x="${sheetX}" y="${sheetY}" width="${sheetW}" height="${sheetH}" rx="${sheetR}"/></clipPath>`,
    svg: `<g>
      <rect x="0" y="0" width="${W}" height="${H}" rx="12" fill="${theme.shell}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
      <!-- Traffic lights -->
      <circle cx="20" cy="20" r="5.5" fill="#ff5f57"/>
      <circle cx="38" cy="20" r="5.5" fill="#febc2e"/>
      <circle cx="56" cy="20" r="5.5" fill="#28c840"/>
      <!-- Sidebar toggle & history nav -->
      ${icon(84, 13, 14, theme.textMuted, 'sidebar', 1.75)}
      ${icon(110, 13, 14, theme.textMuted, 'chevLeft', 1.75, 0.7)}
      ${icon(132, 13, 14, theme.textMuted, 'chevRight', 1.75, 0.45)}
      <!-- Tabs -->
      ${tabsSvg}
      ${icon(166 + tabs.length * 176 + 8, 14, 13, theme.textMuted, 'plus', 1.85)}
      <!-- Left IconRail (48px, No Projects Icon; connected daemon is silent per design.md) -->
      ${railSvg}
      ${icon(15, 774, 18, theme.textMuted, 'settings', 1.75)}
      <!-- Main Sheet Container -->
      <rect x="${sheetX}" y="${sheetY}" width="${sheetW}" height="${sheetH}" rx="${sheetR}" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="0.9"/>
      <g clip-path="url(#${clipId})">
        ${bodySvg}
      </g>
    </g>`,
  };
}

/**
 * Single Unified Tasks Left Sidebar — 1:1 modeled after Multica's latest
 * `WorkPanel` (`work-panel.tsx`, `views-section.tsx`, `pinned-section.tsx`, `work-tree.tsx`, `sidebar-tree.tsx`).
 * Width: 240px inside the leading edge of the main sheet.
 */
function workNavRowBg(x, y, rw, rh, theme, active, hovered = false) {
  if (active) {
    return `<rect x="${x}" y="${y}" width="${rw}" height="${rh}" rx="7" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`;
  }
  if (hovered) {
    return `<rect x="${x}" y="${y}" width="${rw}" height="${rh}" rx="7" fill="${theme.hover}" fill-opacity="${theme.hoverOp}"/>`;
  }
  return '';
}

function renderWorkViewsSection(px, startY, w, theme, activeView) {
  let curY = startY;
  const parts = [tx(px + 16, curY + 15, 'Views', { size: 11, weight: 500, fill: theme.textMuted })];
  curY += 24;

  const views = [
    { key: 'all_issues', label: 'All issues', iconName: 'listTodo', count: '14' },
    { key: 'my_issues', label: 'My issues', iconName: 'circleUser', count: '5' },
    { key: 'my_agents', label: 'My agents', iconName: 'bot', count: '3', dot: theme.accent },
    { key: 'unread', label: 'Unread', iconName: 'bellDot', count: '2', accentCount: true },
  ];

  for (const v of views) {
    const isActive = activeView === v.key;
    parts.push(
      workNavRowBg(px + 8, curY, w - 16, 30, theme, isActive),
      icon(
        px + 18,
        curY + 8,
        14,
        isActive ? theme.text : theme.textMuted,
        v.iconName,
        isActive ? 2 : 1.75,
      ),
      tx(px + 40, curY + 19, v.label, {
        size: 12.5,
        weight: isActive ? 500 : 400,
        fill: isActive ? theme.text : theme.textSecondary,
      }),
    );
    if (v.dot) {
      parts.push(`<circle cx="${px + w - 36}" cy="${curY + 15}" r="2.8" fill="${v.dot}"/>`);
    }
    if (v.count) {
      parts.push(
        tx(px + w - 18, curY + 19, v.count, {
          size: 11,
          weight: v.accentCount ? 600 : 400,
          fill: v.accentCount ? theme.accent : theme.textFaint,
          font: MONO,
          anchor: 'end',
        }),
      );
    }
    curY += 32;
  }

  return { endY: curY + 14, svg: parts.join('\n') };
}

function renderWorkCoreChildren(px, startY, w, theme, activeIssueInTree) {
  let curY = startY;
  const childIssues = [
    { key: 'BAT-142', title: 'Consolidate project mo…', status: 'in_progress', runner: 'claude' },
    { key: 'BAT-143', title: 'Wire comment-triggered…', status: 'in_progress', runner: 'codex' },
    { key: 'BAT-145', title: 'Sync Kanban primitives…', status: 'todo' },
  ];
  const treeBottom = curY + childIssues.length * 27 + 22;
  const parts = [
    `<line x1="${px + 25}" y1="${curY}" x2="${px + 25}" y2="${treeBottom}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderControlOp}" stroke-width="1"/>`,
  ];

  for (const ci of childIssues) {
    const isLit = activeIssueInTree === ci.key;
    parts.push(
      workNavRowBg(px + 33, curY, w - 41, 25, theme, isLit),
      statusDotIcon(px + 40, curY + 6.5, ci.status, theme, 12),
      tx(px + 57, curY + 16.5, ci.title, {
        size: 11.5,
        weight: isLit ? 500 : 400,
        fill: isLit ? theme.text : theme.textSecondary,
      }),
    );
    if (ci.runner === 'claude') {
      parts.push(claudeIcon(px + w - 25, curY + 6.5, 12, theme.claude));
    } else if (ci.runner === 'codex') {
      parts.push(openaiIcon(px + w - 25, curY + 6.5, 12, theme.openai));
    }
    curY += 27;
  }
  parts.push(tx(px + 41, curY + 14, 'Show 3 more…', { size: 11, fill: theme.textFaint }));
  return { endY: curY + 26, svg: parts.join('\n') };
}

function renderWorkProjectRow(px, curY, w, theme, proj) {
  const { code, toneIdx, label, count, active, hovered } = proj;
  const tone = theme.badgeTones[toneIdx];
  const leading = hovered
    ? icon(px + 18, curY + 8, 14, theme.textSecondary, 'chevRight', 2)
    : `<rect x="${px + 16}" y="${curY + 6}" width="18" height="18" rx="4.5" fill="${tone.fill}"/>
       ${tx(px + 25, curY + 18.2, code, { size: 8.2, weight: 700, fill: tone.text, anchor: 'middle' })}`;
  const trailing = hovered
    ? `<rect x="${px + w - 33}" y="${curY + 5}" width="20" height="20" rx="5" fill="${theme.canvas}" stroke="${theme.borderControl}" stroke-opacity="0.14" stroke-width="0.7"/>
       ${icon(px + w - 29, curY + 9, 12, theme.textSecondary, 'plus', 1.9)}`
    : tx(px + w - 18, curY + 19, count, {
        size: 11,
        fill: theme.textFaint,
        font: MONO,
        anchor: 'end',
      });
  return [
    workNavRowBg(px + 8, curY, w - 16, 30, theme, active, hovered),
    leading,
    tx(px + 41, curY + 19, label, {
      size: 12.5,
      weight: active ? 600 : proj.bold ? 500 : 400,
      fill: active || hovered ? theme.text : theme.textSecondary,
    }),
    trailing,
  ].join('\n');
}

function renderWorkPanel(sx, sy, sh, theme, opts = {}) {
  const {
    activeView = 'all_issues',
    activeProject = null,
    activeIssueInTree = null,
    coreExpanded = true,
    hoverProject = 'desktop',
  } = opts;

  const w = 240;
  const px = sx;
  const py = sy;
  const parts = [
    `<rect x="${px}" y="${py}" width="${w}" height="${sh}" fill="${theme.sidebar}"/>
    <line x1="${px + w}" y1="${py}" x2="${px + w}" y2="${py + sh}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    <line x1="${px}" y1="${py + 40}" x2="${px + w}" y2="${py + 40}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>`,
    `${tx(px + 16, py + 24.5, 'Tasks', { size: 14, weight: 600, fill: theme.text })}
    <rect x="${px + w - 34}" y="${py + 8}" width="24" height="24" rx="6" fill="${theme.hover}" fill-opacity="${theme.hoverOp}"/>
    ${icon(px + w - 28.5, py + 13.5, 13, theme.textMuted, 'plus', 1.85)}`,
  ];

  const viewsSec = renderWorkViewsSection(px, py + 48, w, theme, activeView);
  parts.push(viewsSec.svg);
  let curY = viewsSec.endY;

  // --- Section 2: Pinned (PinnedSection) ---
  parts.push(
    `${tx(px + 16, curY + 14, 'Pinned', { size: 11, weight: 500, fill: theme.textMuted })}
    ${icon(px + 54, curY + 4.5, 11, theme.textFaint, 'pin', 1.75)}`,
  );
  curY += 23;
  parts.push(
    workNavRowBg(px + 8, curY, w - 16, 28, theme, false),
    statusDotIcon(px + 18, curY + 8, 'in_progress', theme, 12),
    tx(px + 37, curY + 18, 'Consolidate project mod…', { size: 12, fill: theme.textSecondary }),
    `<circle cx="${px + w - 20}" cy="${curY + 14}" r="3" fill="${theme.accent}"/>`,
  );
  curY += 42;

  // --- Section 3: Projects (ProjectsSection + ProjectTreeItem + SidebarIssueList) ---
  parts.push(
    `${tx(px + 16, curY + 14, 'Projects', { size: 11, weight: 500, fill: theme.textMuted })}
    ${icon(px + w - 26, curY + 4, 12, theme.textMuted, 'plus', 1.85)}`,
  );
  curY += 24;

  parts.push(
    renderWorkProjectRow(px, curY, w, theme, {
      code: 'BA',
      toneIdx: 0,
      label: 'Core Engine',
      count: '6',
      active: activeProject === 'core',
      hovered: false,
      bold: true,
    }),
  );
  curY += 32;

  if (coreExpanded) {
    const kids = renderWorkCoreChildren(px, curY, w, theme, activeIssueInTree);
    parts.push(kids.svg);
    curY = kids.endY;
  }

  parts.push(
    renderWorkProjectRow(px, curY, w, theme, {
      code: 'DS',
      toneIdx: 2,
      label: 'Desktop App',
      count: '4',
      active: activeProject === 'desktop',
      hovered: hoverProject === 'desktop' && activeProject !== 'desktop',
    }),
  );
  curY += 32;

  parts.push(
    renderWorkProjectRow(px, curY, w, theme, {
      code: 'DC',
      toneIdx: 4,
      label: 'Docs & Specs',
      count: '2',
      active: activeProject === 'docs',
      hovered: false,
    }),
  );

  return { width: w, svg: parts.join('\n') };
}

function renderCardAgentPill(x, y, w, card, theme, padX = 12) {
  if (card.agentState === 'running') {
    const opts = {
      h: 18,
      px: 6,
      bg: theme.accentBg,
      textColor: theme.accent,
      dotColor: theme.accent,
      size: 9,
      font: MONO,
    };
    const m = pill(0, y, card.agentTimer, opts);
    return pill(x + w - padX - m.w, y, card.agentTimer, opts).svg;
  }
  return '';
}

function renderCardChips(x, chipY, card, theme, padX = 12) {
  let chipX = x + padX;
  const chips = [];
  if (card.project) {
    const tone = theme.badgeTones[card.projectTone ?? 0];
    const p = pill(chipX, chipY, card.project, {
      h: 18,
      px: 6,
      bg: tone.fill,
      textColor: tone.text,
      size: 9.5,
    });
    chips.push(p.svg);
    chipX += p.w + 5;
  }
  for (const lbl of card.labels ?? []) {
    const p = pill(chipX, chipY, lbl.name, {
      h: 18,
      px: 6,
      bg: theme.surfaceMuted,
      textColor: theme.textSecondary,
      borderColor: theme.borderControl,
      borderOp: '0.1',
      dotColor: lbl.color,
      size: 9.5,
    });
    chips.push(p.svg);
    chipX += p.w + 5;
  }
  return chips.join('');
}

function renderProgressRing(cx, cy, progressStr, theme) {
  const [doneStr, totalStr] = progressStr.split('/');
  const done = Number(doneStr) || 0;
  const total = Math.max(1, Number(totalStr) || 1);
  const r = 4.6;
  const circ = 2 * Math.PI * r;
  const dash = (circ * Math.min(done, total)) / total;
  const strokeColor = done >= total ? theme.successText : theme.textSecondary;
  return `<g>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${theme.textMuted}" stroke-opacity="0.28" stroke-width="1.5"/>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${strokeColor}" stroke-width="1.5" stroke-dasharray="${dash.toFixed(2)} ${circ.toFixed(2)}" stroke-linecap="round" transform="rotate(-90 ${cx} ${cy})"/>
  </g>`;
}

function renderCardAssignee(x, footerCy, kind, theme, padX = 12) {
  const avR = 8;
  const avCx = x + padX + avR; // Left edge sits strictly at x + padX
  const labelX = avCx + avR + 6;
  if (kind === 'claude') {
    return `<circle cx="${avCx}" cy="${footerCy}" r="${avR}" fill="${theme.surfaceMuted}"/>
      ${claudeIcon(avCx - 5, footerCy - 5, 10, theme.claude)}
      ${tx(labelX, footerCy + 3.5, 'Claude Code', { size: 10, fill: theme.textSecondary })}`;
  }
  if (kind === 'codex') {
    return `<circle cx="${avCx}" cy="${footerCy}" r="${avR}" fill="${theme.surfaceMuted}"/>
      ${openaiIcon(avCx - 5, footerCy - 5, 10, theme.openai)}
      ${tx(labelX, footerCy + 3.5, 'Codex', { size: 10, fill: theme.textSecondary })}`;
  }
  if (kind === 'user') {
    return `<circle cx="${avCx}" cy="${footerCy}" r="${avR}" fill="${theme.badgeTones[1].fill}"/>
      ${tx(avCx, footerCy + 3, 'C', { size: 8.5, weight: 600, fill: theme.badgeTones[1].text, anchor: 'middle' })}
      ${tx(labelX, footerCy + 3.5, 'Chovy', { size: 10, fill: theme.textSecondary })}`;
  }
  return `<circle cx="${avCx}" cy="${footerCy}" r="${avR - 0.5}" fill="none" stroke="${theme.textMuted}" stroke-opacity="0.4" stroke-dasharray="2 2"/>
    ${tx(labelX, footerCy + 3.5, 'Unassigned', { size: 10, fill: theme.textMuted })}`;
}

function renderBoardCard(x, y, w, card, theme) {
  // Top-down flow matching chovy-multica board-card.tsx:
  // Uniform 12px padding on all sides; Row1(16) -> 8 -> Title -> 10 -> Chips(18) -> 10 -> Footer(16) -> 12
  const padX = 12;
  const padY = 12;

  const row1Top = y + padY; // y + 12
  const row1Cy = row1Top + 8; // y + 20

  const title1Baseline = row1Top + 16 + 8 + 10; // y + 46 (8px gap below Row 1)
  const title2Baseline = title1Baseline + 16; // y + 62 (16px line-height)
  const titleBottom = card.title2 ? title2Baseline + 4 : title1Baseline + 4;

  const hasChips = Boolean(card.project || (card.labels && card.labels.length > 0));
  const chipY = titleBottom + 9;
  const afterChipsY = hasChips ? chipY + 18 : titleBottom;

  const footerTop = afterChipsY + 10;
  const footerCy = footerTop + 8;
  const h = footerTop + 16 + padY - y;

  // Per BatonAI KanbanCard & design.md: selected uses neutral bg-selection + border-control;
  // blue accent is reserved for checkbox & keyboard/peek focus ring.
  const strokeColor = card.peeked
    ? theme.accent
    : card.selected
      ? theme.borderControl
      : theme.borderSubtle;
  const strokeOp = card.peeked
    ? '0.95'
    : card.selected
      ? theme.borderControlOp
      : theme.borderSubtleOp;
  const strokeW = card.peeked ? '1.6' : card.selected ? '1' : '0.8';
  const baseFill = theme.card;
  const selectionOverlay =
    card.selected || card.peeked
      ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
      : '';

  const rightMeta = [];
  let rx = x + w - padX;
  if (card.subProgress) {
    const progTextW = estTextW(card.subProgress, 9.5, MONO, 500);
    rightMeta.push(
      tx(rx, footerCy + 3.2, card.subProgress, {
        size: 9.5,
        weight: 500,
        fill: theme.textMuted,
        font: MONO,
        anchor: 'end',
      }),
    );
    rightMeta.push(renderProgressRing(rx - progTextW - 8, footerCy, card.subProgress, theme));
    rx -= progTextW + 20;
  }
  if (card.due) {
    rightMeta.push(
      tx(rx, footerCy + 3.2, card.due, { size: 9.5, fill: theme.textMuted, anchor: 'end' }),
    );
  }

  const checkBox = card.selected
    ? `<rect x="${x + padX}" y="${row1Cy - 6}" width="12" height="12" rx="3" fill="${theme.accent}"/>
       ${icon(x + padX + 1.25, row1Cy - 4.75, 9.5, '#ffffff', 'check', 2.4)}`
    : priorityGlyph(x + padX, row1Cy - 6, card.priority, theme);

  return {
    h,
    svg: `<g>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${baseFill}" stroke="${strokeColor}" stroke-opacity="${strokeOp}" stroke-width="${strokeW}"/>
    ${selectionOverlay}
    ${checkBox}
    ${tx(x + padX + 18, row1Cy + 3.5, card.key, { size: 10, fill: theme.textMuted, font: MONO })}
    ${renderCardAgentPill(x, row1Cy - 9, w, card, theme, padX)}
    ${tx(x + padX, title1Baseline, card.title, { size: 11.5, weight: 500, fill: theme.text })}
    ${card.title2 ? tx(x + padX, title2Baseline, card.title2, { size: 11.5, weight: 500, fill: theme.text }) : ''}
    ${hasChips ? renderCardChips(x, chipY, card, theme, padX) : ''}
    ${renderCardAssignee(x, footerCy, card.assigneeKind, theme, padX)}
    ${rightMeta.join('')}
  </g>`,
  };
}

function renderKanbanMain(mx, my, mw, mh, theme, opts = {}) {
  const {
    title = 'All issues',
    scopedProject = null,
    showBatchBar = true,
    peekId = null,
    maxCols = 4,
    colStart = 0,
  } = opts;
  const headerH = 40;
  const toolbarH = 40;
  const boardY = my + headerH + toolbarH;

  // Per design.md §列表页: 40px single-line PageHeader with icon + title (no total count),
  // pure icon actions on right (display settings + '+' icon button, NO solid 'New Issue' button).
  const headerLeft = scopedProject
    ? `<rect x="${mx + 16}" y="${my + 11}" width="18" height="18" rx="4.5" fill="${theme.badgeTones[0].fill}"/>
       ${tx(mx + 25, my + 23.2, 'BA', { size: 8.2, weight: 700, fill: theme.badgeTones[0].text, anchor: 'middle' })}
       ${tx(mx + 42, my + 24.5, scopedProject, { size: 13.5, weight: 500, fill: theme.text })}
       ${pill(mx + 42 + estTextW(scopedProject, 13.5, SANS, 500) + 10, my + 10, 'Active', { h: 20, bg: theme.successBg, textColor: theme.successText, dotColor: theme.successText, size: 10 }).svg}`
    : `${icon(mx + 16, my + 12.5, 15, theme.textMuted, 'listTodo', 1.85)}
       ${tx(mx + 38, my + 24.5, title, { size: 13.5, weight: 500, fill: theme.text })}`;

  const headerRight = `
    ${scopedProject ? `<rect x="${mx + mw - 102}" y="${my + 6}" width="28" height="28" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>${icon(mx + mw - 95, my + 13, 14, theme.text, 'sidebarRight', 1.8)}` : ''}
    ${icon(mx + mw - 66, my + 13, 14, theme.textMuted, 'sliders', 1.75)}
    <rect x="${mx + mw - 40}" y="${my + 6}" width="28" height="28" rx="6" fill="${theme.hover}" fill-opacity="${theme.hoverOp}"/>
    ${icon(mx + mw - 33, my + 13, 14, theme.text, 'plus', 1.9)}`;

  const ty = my + headerH;
  const filterPills = [];
  let fx = mx + 196;
  for (const label of ['Priority ▾', 'Assignee ▾', 'Label ▾']) {
    const p = pill(fx, ty + 6, label, {
      h: 28,
      px: 9,
      rx: 6,
      bg: theme.input,
      textColor: theme.text,
      borderColor: theme.borderControl,
      borderOp: theme.borderControlOp,
      size: 11,
    });
    filterPills.push(p.svg);
    fx += p.w + 6;
  }
  if (!scopedProject) {
    // Per FilterChip spec: active chip uses neutral bg-selection + text-foreground (not blue fill)
    filterPills.push(
      pill(fx, ty + 6, 'Agent: Active ×', {
        h: 28,
        px: 9,
        rx: 6,
        bg: theme.selection,
        bgOp: theme.selectionOp,
        textColor: theme.text,
        size: 11,
      }).svg,
    );
  }
  const toolbarSvg = `
    <rect x="${mx}" y="${ty}" width="${mw}" height="${toolbarH}" fill="${theme.sidebar}"/>
    <line x1="${mx}" y1="${ty}" x2="${mx + mw}" y2="${ty}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    <rect x="${mx + 16}" y="${ty + 6}" width="172" height="28" rx="6" fill="${theme.input}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.8"/>
    ${icon(mx + 24, ty + 13.5, 13, theme.textMuted, 'search', 1.75)}
    ${tx(mx + 42, ty + 23.5, 'Search issues…', { size: 11.5, fill: theme.textMuted })}
    ${filterPills.join('\n    ')}
    ${tx(mx + mw - 106, ty + 23.5, 'Sort: Position', { size: 11.5, fill: theme.textSecondary })}
    ${icon(mx + mw - 28, ty + 14, 12, theme.textMuted, 'chevDown', 1.8)}
    <line x1="${mx}" y1="${boardY}" x2="${mx + mw}" y2="${boardY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>`;

  const allCols = [
    {
      key: 'backlog',
      title: 'Backlog',
      count: 2,
      cards: [
        {
          key: 'BAT-148',
          priority: 'low',
          title: 'Add keyboard shortcut cheatsheet',
          project: scopedProject ? null : 'Core',
          projectTone: 0,
          labels: [{ name: 'UI', color: '#8b5cf6' }],
          assigneeKind: 'none',
          due: 'Dec 4',
        },
        {
          key: 'BAT-149',
          priority: 'none',
          title: 'Export weekly task digest metrics',
          project: scopedProject ? null : 'Docs',
          projectTone: 4,
          labels: [{ name: 'Spec', color: '#0ea5e9' }],
          assigneeKind: 'user',
        },
      ],
    },
    {
      key: 'todo',
      title: 'Todo',
      count: 3,
      cards: [
        {
          key: 'BAT-145',
          priority: 'high',
          title: 'Sync Kanban primitives into',
          title2: '@batonai/ui package',
          project: scopedProject ? null : 'Core',
          projectTone: 0,
          labels: [{ name: 'UI', color: '#8b5cf6' }],
          assigneeKind: 'codex',
          due: 'Nov 29',
        },
        {
          key: 'BAT-146',
          priority: 'medium',
          title: 'Expose reusable turn transcript',
          project: scopedProject ? null : 'Core',
          projectTone: 0,
          labels: [{ name: 'Web', color: '#3b82f6' }],
          assigneeKind: 'none',
          subProgress: '1/3',
        },
        {
          key: 'BAT-147',
          priority: 'low',
          title: 'Persist collapsed columns',
          project: scopedProject ? null : 'Desktop',
          projectTone: 2,
          labels: scopedProject ? [{ name: 'UI', color: '#8b5cf6' }] : [],
          assigneeKind: 'user',
        },
      ],
    },
    {
      key: 'in_progress',
      title: 'In Progress',
      count: 2,
      cards: [
        {
          key: 'BAT-142',
          priority: 'urgent',
          selected: showBatchBar,
          peeked: peekId === 'BAT-142',
          agentState: 'running',
          agentTimer: '1m 24s',
          title: 'Consolidate project module',
          title2: 'into issue daemon service',
          project: scopedProject ? null : 'Core',
          projectTone: 0,
          labels: [{ name: 'Go', color: '#10b981' }],
          assigneeKind: 'claude',
          subProgress: '2/3',
        },
        {
          key: 'BAT-143',
          priority: 'high',
          agentState: 'running',
          agentTimer: '42s',
          title: 'Wire comment-triggered rerun',
          title2: 'with live event catch-up',
          project: scopedProject ? null : 'Core',
          projectTone: 0,
          labels: [{ name: 'Daemon', color: '#f59e0b' }],
          assigneeKind: 'codex',
          due: 'Nov 28',
        },
      ],
    },
    {
      key: 'in_review',
      title: 'In Review',
      count: 2,
      cards: [
        {
          key: 'BAT-140',
          priority: 'medium',
          selected: showBatchBar,
          title: 'Auto git worktree isolation',
          project: scopedProject ? null : 'Core',
          projectTone: 0,
          labels: [{ name: 'Git', color: '#ec4899' }],
          assigneeKind: 'claude',
          subProgress: '3/3',
        },
        {
          key: 'BAT-141',
          priority: 'low',
          title: 'Fallback to in-place on non-Git',
          project: scopedProject ? null : 'Core',
          projectTone: 0,
          labels: [{ name: 'Daemon', color: '#f59e0b' }],
          assigneeKind: 'user',
        },
      ],
    },
  ];

  const columnsData = allCols.slice(colStart, colStart + maxCols);
  const colGap = 10;
  const colW = Math.floor((mw - 32 - colGap * (maxCols - 1)) / maxCols);

  const colsSvg = columnsData
    .map((col, idx) => {
      const cx = mx + 16 + idx * (colW + colGap);
      const cy = boardY + 12;
      const ch = mh - headerH - toolbarH - 24;
      let cardY = cy + 36;
      const cardsSvg = col.cards
        .map((c) => {
          const res = renderBoardCard(cx + 8, cardY, colW - 16, c, theme);
          cardY += res.h + 8;
          return res.svg;
        })
        .join('\n');

      return `<g>
        <rect x="${cx}" y="${cy}" width="${colW}" height="${ch}" rx="8" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.75"/>
        ${statusDotIcon(cx + 12, cy + 12, col.key, theme, 13)}
        ${tx(cx + 29, cy + 22.5, col.title, { size: 12, weight: 600, fill: theme.text })}
        ${tx(cx + 29 + estTextW(col.title, 12, SANS, 600) + 7, cy + 22.5, String(col.count), { size: 11, fill: theme.textMuted, font: MONO })}
        ${icon(cx + colW - 44, cy + 12, 13, theme.textMuted, 'plus', 1.85)}
        ${icon(cx + colW - 24, cy + 12, 13, theme.textFaint, 'panelLeftClose', 1.75)}
        ${cardsSvg}
      </g>`;
    })
    .join('\n');

  let batchBarSvg = '';
  if (showBatchBar) {
    // Exact BatonAI SelectionBar (`packages/ui/src/components/selection-bar/selection-bar.tsx`):
    // muted summary on left + Button(size="sm") outline/destructive controls on right
    const btnSpecs = [
      ['Clear', 'outline'],
      ['Status ▾', 'outline'],
      ['Priority ▾', 'outline'],
      ['Assignee ▾', 'outline'],
      ['Delete', 'destructive'],
    ];
    const measured = btnSpecs.map(([lbl, variant]) => ({
      lbl,
      variant,
      w: batonBtn(0, 0, lbl, theme, { variant, size: 'sm', px: 9 }).w,
    }));
    const btnsTotalW = measured.reduce((acc, b) => acc + b.w, 0) + (measured.length - 1) * 6;
    const summaryW = 76;
    const bw = 14 + summaryW + 14 + btnsTotalW + 14;
    const bh = 44;
    const bx = mx + Math.round((mw - bw) / 2);
    const by = my + mh - bh - 14;
    let curBx = bx + 14 + summaryW + 14;
    const btnsSvg = measured
      .map((b) => {
        const res = batonBtn(curBx, by + 8, b.lbl, theme, {
          variant: b.variant,
          size: 'sm',
          px: 9,
        });
        curBx += res.w + 6;
        return res.svg;
      })
      .join('\n      ');
    batchBarSvg = `<g>
      ${panelSurface(bx, by, bw, bh, 10, theme, 'md')}
      ${tx(bx + 14, by + 26, '2 selected', { size: 11.5, weight: 500, fill: theme.textMuted })}
      ${btnsSvg}
    </g>`;
  }

  return `${headerLeft}${headerRight}${toolbarSvg}${colsSvg}${batchBarSvg}`;
}

function renderPeekOverlay(mx, my, mw, mh, theme) {
  const pw = 480;
  const px = mx + mw - pw - 8;
  const py = my + 8;
  const ph = mh - 16;

  const peekMetaPills = [];
  let pmx = px + 20;
  const metaSpecs = [
    [
      'In Progress',
      { h: 21, bg: theme.warningBg, textColor: theme.warningText, dotColor: '#f59e0b', size: 10.5 },
    ],
    ['Urgent', { h: 21, bg: theme.dangerBg, textColor: theme.dangerText, size: 10.5 }],
    [
      'Claude Code',
      {
        h: 21,
        bg: theme.surfaceMuted,
        textColor: theme.text,
        borderColor: theme.borderControl,
        borderOp: '0.1',
        size: 10.5,
      },
    ],
    [
      'Core Engine',
      { h: 21, bg: theme.badgeTones[0].fill, textColor: theme.badgeTones[0].text, size: 10.5 },
    ],
  ];
  for (const [label, opts] of metaSpecs) {
    const p = pill(pmx, py + 82, label, opts);
    peekMetaPills.push(p.svg);
    pmx += p.w + 6;
  }

  const fullPageBtn = batonBtn(0, 0, 'Full page', theme, {
    variant: 'outline',
    size: 'xs',
    iconName: 'maximize',
  });
  const peekStopBtn = batonBtn(0, 0, 'Stop', theme, { variant: 'destructive', size: 'xs' });
  const peekOpenBtn = batonBtn(0, 0, 'Open in Editor', theme, { variant: 'outline', size: 'xs' });

  return `<g>
    ${panelSurface(px, py, pw, ph, 10, theme, 'lg')}
    <!-- Peek Top Bar (40px, Multica IssuePeekNav + IssuePeekTrailingActions) -->
    ${icon(px + 14, py + 13, 14, theme.textMuted, 'chevUp', 1.85)}
    ${icon(px + 34, py + 13, 14, theme.textMuted, 'chevDown', 1.85)}
    ${tx(px + 54, py + 24, '1 / 2', { size: 11, fill: theme.textMuted, font: MONO })}
    <line x1="${px + 94}" y1="${py + 11}" x2="${px + 94}" y2="${py + 29}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderControlOp}"/>
    ${tx(px + 106, py + 24, 'BAT-142', { size: 11.5, weight: 600, fill: theme.textSecondary, font: MONO })}
    <!-- Expand to Full Page (Button variant="outline" size="xs") + Close (X) -->
    ${batonBtn(px + pw - 44 - fullPageBtn.w, py + 8, 'Full page', theme, { variant: 'outline', size: 'xs', iconName: 'maximize' }).svg}
    ${icon(px + pw - 32, py + 13, 14, theme.textMuted, 'x', 1.85)}
    <line x1="${px}" y1="${py + 40}" x2="${px + pw}" y2="${py + 40}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>

    <!-- Title & Compact Properties -->
    ${tx(px + 20, py + 68, 'Consolidate project module into issue daemon', { size: 15.5, weight: 600, fill: theme.text })}
    ${peekMetaPills.join('\n    ')}

    <!-- Worktree Pill -->
    <rect x="${px + 20}" y="${py + 112}" width="${pw - 40}" height="36" rx="8" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.75"/>
    ${icon(px + 30, py + 123.5, 13, theme.textSecondary, 'gitBranch', 1.85)}
    ${tx(px + 48, py + 134, 'baton/issue-142', { size: 11, weight: 500, fill: theme.text, font: MONO })}
    ${pill(px + 162, py + 121, '3 dirty', { h: 18, bg: theme.warningBg, textColor: theme.warningText, size: 9.5, font: MONO }).svg}
    ${batonBtn(px + pw - 26 - peekOpenBtn.w, py + 118, 'Open in Editor', theme, { variant: 'outline', size: 'xs' }).svg}

    <!-- Description -->
    ${tx(px + 20, py + 172, 'Merge daemon/internal/modules/project into modules/issue while keeping', { size: 12, fill: theme.textSecondary })}
    ${tx(px + 20, py + 190, '208xxx status codes, project.proto RPCs, and projects WS topic intact.', { size: 12, fill: theme.textSecondary })}
    <line x1="${px + 20}" y1="${py + 208}" x2="${px + pw - 20}" y2="${py + 208}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>

    <!-- Inline Live Run Card (Reused BatonAI Conversation Turn Stream) -->
    ${tx(px + 20, py + 230, 'Live Execution & Comments', { size: 11.5, weight: 600, fill: theme.text })}
    <rect x="${px + 20}" y="${py + 242}" width="${pw - 40}" height="212" rx="8" fill="${theme.canvas}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.85"/>
    <rect x="${px + 21}" y="${py + 243}" width="${pw - 42}" height="34" rx="7" fill="${theme.sidebar}"/>
    <line x1="${px + 20}" y1="${py + 277}" x2="${px + pw - 20}" y2="${py + 277}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${claudeIcon(px + 32, py + 253, 14, theme.claude)}
    ${tx(px + 51, py + 264, 'Claude Code', { size: 11.5, weight: 600, fill: theme.text })}
    ${icon(px + 136, py + 254, 12, theme.textSecondary, 'loader', 2)}
    ${tx(px + 152, py + 264, 'Running · 1m 24s', { size: 10.5, weight: 500, fill: theme.textSecondary, font: MONO })}
    ${batonBtn(px + pw - 30 - peekStopBtn.w, py + 248, 'Stop', theme, { variant: 'destructive', size: 'xs' }).svg}

    ${icon(px + 32, py + 290, 12, theme.textMuted, 'chevRight', 1.8)}
    ${tx(px + 48, py + 300, 'Thought for 6s', { size: 11, fill: theme.textMuted })}
    ${icon(px + 32, py + 314, 12, theme.successText, 'checkCircle', 1.9)}
    ${tx(px + 48, py + 324, 'Read  daemon/internal/modules/issue/module.go', { size: 11, fill: theme.textSecondary, font: MONO })}
    ${icon(px + 32, py + 338, 12, theme.successText, 'checkCircle', 1.9)}
    ${tx(px + 48, py + 348, 'Edit  daemon/cmd/daemon/wire.go  (+12 -18)', { size: 11, fill: theme.textSecondary, font: MONO })}
    ${icon(px + 32, py + 362, 12, theme.textSecondary, 'loader', 2)}
    ${tx(px + 48, py + 372, 'Bash  go test -race ./daemon/internal/modules/issue/...', { size: 11, fill: theme.text, font: MONO })}
    <line x1="${px + 32}" y1="${py + 392}" x2="${px + pw - 32}" y2="${py + 392}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${tx(px + 32, py + 414, 'Merged project tables and Connect service into modules/issue.', { size: 11.5, fill: theme.text })}
    ${tx(px + 32, py + 432, 'Running race tests to verify projects stream catch-up…', { size: 11.5, fill: theme.text })}

    <!-- Recent Comment Row -->
    <rect x="${px + 20}" y="${py + 468}" width="${pw - 40}" height="74" rx="8" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.75"/>
    <circle cx="${px + 38}" cy="${py + 488}" r="9" fill="${theme.badgeTones[1].fill}"/>
    ${tx(px + 38, py + 491.5, 'C', { size: 9.5, weight: 600, fill: theme.badgeTones[1].text, anchor: 'middle' })}
    ${tx(px + 54, py + 491.5, 'Chovy', { size: 11.5, weight: 600, fill: theme.text })}
    ${tx(px + 96, py + 491.5, '2m ago', { size: 10.5, fill: theme.textMuted })}
    ${tx(px + 32, py + 514, 'Keep the 208xxx error codes unchanged so desktop callers', { size: 11.5, fill: theme.textSecondary })}
    ${tx(px + 32, py + 530, 'remain backwards compatible after the module merge.', { size: 11.5, fill: theme.textSecondary })}

    <!-- Sticky Bottom Comment Composer (Aligned 1:1 with Agent GUI MessageComposer) -->
    ${renderCommentComposer(px + 20, py + ph - 102, pw - 40, 86, 'Reply or @mention Claude Code to steer next turn…', theme)}
  </g>`;
}

function renderIssueDetailMain(mx, my, mw, mh, theme) {
  const headerH = 40;
  const sideW = 276;
  const leftW = mw - sideW;
  const colW = 636;
  const cx = mx + Math.round((leftW - colW) / 2);
  const sideX = mx + leftW;
  const cy0 = my + headerH;

  // Per design.md §详情页: 40px header, left breadcrumb, right = run status + Stop (destructive) + link + ⋯ + right panel toggle
  const headerStopBtn = batonBtn(0, 0, 'Stop', theme, { variant: 'destructive', size: 'xs' });
  const headerStopX = mx + mw - 92 - headerStopBtn.w;
  const headerSvg = `
    ${icon(mx + 16, my + 13, 14, theme.textMuted, 'arrowLeft', 1.8)}
    ${tx(mx + 36, my + 24.5, 'Core Engine', { size: 12.5, fill: theme.textMuted })}
    ${tx(mx + 114, my + 24.5, '/', { size: 12.5, fill: theme.textMuted, opacity: 0.5 })}
    ${tx(mx + 126, my + 24.5, 'BAT-142', { size: 12.5, weight: 600, fill: theme.text, font: MONO })}

    ${icon(headerStopX - 144, my + 14, 12, theme.textSecondary, 'loader', 2)}
    ${tx(headerStopX - 127, my + 24, 'Running · 1m 24s', { size: 11, weight: 500, fill: theme.textSecondary, font: MONO })}
    ${batonBtn(headerStopX, my + 8, 'Stop', theme, { variant: 'destructive', size: 'xs' }).svg}
    ${icon(mx + mw - 78, my + 13, 14, theme.textMuted, 'link', 1.75)}
    ${icon(mx + mw - 54, my + 13, 14, theme.textMuted, 'ellipsis', 1.8)}
    <rect x="${mx + mw - 34}" y="${my + 6}" width="28" height="28" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
    ${icon(mx + mw - 27, my + 13, 14, theme.text, 'sidebarRight', 1.75)}
    <line x1="${mx}" y1="${cy0}" x2="${mx + mw}" y2="${cy0}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>`;

  const attach1 = pill(cx, cy0 + 86, 'task-board-daemon-design.md', {
    h: 21,
    px: 8,
    bg: theme.surfaceMuted,
    textColor: theme.textSecondary,
    borderColor: theme.borderControl,
    borderOp: '0.1',
    size: 10,
    font: MONO,
  });
  const attach2 = pill(cx + attach1.w + 8, cy0 + 86, 'daemon/internal/modules/issue/module.go', {
    h: 21,
    px: 8,
    bg: theme.surfaceMuted,
    textColor: theme.textSecondary,
    borderColor: theme.borderControl,
    borderOp: '0.1',
    size: 10,
    font: MONO,
  });

  const addSubBtn = batonBtn(0, 0, 'Add sub-issue', theme, {
    variant: 'outline',
    size: 'xs',
    iconName: 'plus',
  });

  const leftSvg = `
    ${tx(cx, cy0 + 34, 'Consolidate project module into issue daemon service', { size: 18, weight: 600, fill: theme.text })}
    ${tx(cx, cy0 + 57, 'Embed daemon/internal/modules/project inside modules/issue as a sub-domain while preserving', { size: 12, fill: theme.textSecondary })}
    ${tx(cx, cy0 + 74, '208xxx status codes, project.proto RPCs, and the projects WebSocket topic.', { size: 12, fill: theme.textSecondary })}
    ${attach1.svg}
    ${attach2.svg}

    <!-- Sub-issues -->
    <line x1="${cx}" y1="${cy0 + 118}" x2="${cx + colW}" y2="${cy0 + 118}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${tx(cx, cy0 + 140, 'Sub-issues', { size: 12, weight: 600, fill: theme.text })}
    ${tx(cx + 76, cy0 + 140, '2 / 3 completed', { size: 10.5, fill: theme.textMuted, font: MONO })}
    ${batonBtn(cx + colW - addSubBtn.w, cy0 + 124, 'Add sub-issue', theme, { variant: 'outline', size: 'xs', iconName: 'plus' }).svg}
    <rect x="${cx}" y="${cy0 + 154}" width="${colW}" height="80" rx="8" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.75"/>
    ${statusDotIcon(cx + 12, cy0 + 163, 'done', theme, 12)}
    ${tx(cx + 29, cy0 + 172.5, 'BAT-142.1', { size: 10, fill: theme.textMuted, font: MONO })}
    ${tx(cx + 94, cy0 + 172.5, 'Merge project & project_resource tables into issue sqlc queries', { size: 11.5, fill: theme.textMuted })}
    <line x1="${cx + 10}" y1="${cy0 + 181}" x2="${cx + colW - 10}" y2="${cy0 + 181}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${statusDotIcon(cx + 12, cy0 + 189, 'in_progress', theme, 12)}
    ${tx(cx + 29, cy0 + 198.5, 'BAT-142.2', { size: 10, fill: theme.textMuted, font: MONO })}
    ${tx(cx + 94, cy0 + 198.5, 'Update Wire providers & remove standalone modules/project', { size: 11.5, weight: 500, fill: theme.text })}
    ${claudeIcon(cx + colW - 24, cy0 + 189, 12, theme.claude)}
    <line x1="${cx + 10}" y1="${cy0 + 207}" x2="${cx + colW - 10}" y2="${cy0 + 207}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${statusDotIcon(cx + 12, cy0 + 215, 'todo', theme, 12)}
    ${tx(cx + 29, cy0 + 224.5, 'BAT-142.3', { size: 10, fill: theme.textMuted, font: MONO })}
    ${tx(cx + 94, cy0 + 224.5, 'Verify make check & task_board_test integration suite', { size: 11.5, fill: theme.textSecondary })}

    <!-- Activity & Autonomous Live Turn Stream (Full-access bot execution — no approval prompts) -->
    <line x1="${cx}" y1="${cy0 + 250}" x2="${cx + colW}" y2="${cy0 + 250}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${tx(cx, cy0 + 272, 'Activity & Live Execution', { size: 12, weight: 600, fill: theme.text })}
    <rect x="${cx}" y="${cy0 + 284}" width="${colW}" height="232" rx="8" fill="${theme.canvas}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.85"/>
    <rect x="${cx + 1}" y="${cy0 + 285}" width="${colW - 2}" height="34" rx="7" fill="${theme.sidebar}"/>
    <line x1="${cx}" y1="${cy0 + 319}" x2="${cx + colW}" y2="${cy0 + 319}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${claudeIcon(cx + 12, cy0 + 295, 14, theme.claude)}
    ${tx(cx + 32, cy0 + 306, 'Claude Code · Turn #3', { size: 11.5, weight: 600, fill: theme.text })}
    ${icon(cx + 172, cy0 + 296, 12, theme.textSecondary, 'loader', 2)}
    ${tx(cx + 188, cy0 + 306, 'Streaming', { size: 10.5, weight: 500, fill: theme.textSecondary, font: MONO })}

    ${icon(cx + 14, cy0 + 332, 12, theme.textMuted, 'chevRight', 1.8)}
    ${tx(cx + 30, cy0 + 342, 'Thought for 8s — checking SQLite migration compatibility', { size: 11, fill: theme.textMuted })}
    ${icon(cx + 14, cy0 + 356, 12, theme.successText, 'checkCircle', 1.9)}
    ${tx(cx + 30, cy0 + 366, 'Read  daemon/internal/modules/issue/module.go', { size: 11, fill: theme.textSecondary, font: MONO })}
    ${icon(cx + 14, cy0 + 380, 12, theme.successText, 'checkCircle', 1.9)}
    ${tx(cx + 30, cy0 + 390, 'Edit  daemon/internal/modules/issue/module.go  (+64 -14)', { size: 11, fill: theme.textSecondary, font: MONO })}
    ${icon(cx + 14, cy0 + 404, 12, theme.successText, 'checkCircle', 1.9)}
    ${tx(cx + 30, cy0 + 414, 'Delete  daemon/internal/modules/project/  (15 files)', { size: 11, fill: theme.textSecondary, font: MONO })}
    ${icon(cx + 14, cy0 + 428, 12, theme.textSecondary, 'loader', 2)}
    ${tx(cx + 30, cy0 + 438, 'Bash  make check && go test -race ./daemon/internal/modules/issue/...', { size: 11, fill: theme.text, font: MONO })}
    <line x1="${cx + 14}" y1="${cy0 + 456}" x2="${cx + colW - 14}" y2="${cy0 + 456}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${tx(cx + 14, cy0 + 478, 'Project CRUD and local directory probing now live under modules/issue/internal/biz/project.', { size: 11.5, fill: theme.text })}
    ${tx(cx + 14, cy0 + 498, 'Running make check and Go race tests in isolated worktree baton/issue-142…', { size: 11.5, fill: theme.text })}

    <!-- Comment Row -->
    <rect x="${cx}" y="${cy0 + 530}" width="${colW}" height="72" rx="8" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.75"/>
    <circle cx="${cx + 18}" cy="${cy0 + 550}" r="9" fill="${theme.badgeTones[1].fill}"/>
    ${tx(cx + 18, cy0 + 553.5, 'C', { size: 9.5, weight: 600, fill: theme.badgeTones[1].text, anchor: 'middle' })}
    ${tx(cx + 34, cy0 + 553.5, 'Chovy', { size: 11.5, weight: 600, fill: theme.text })}
    ${tx(cx + 76, cy0 + 553.5, '2m ago', { size: 10.5, fill: theme.textMuted })}
    ${tx(cx + 14, cy0 + 580, 'Keep the 208xxx error codes unchanged so desktop callers remain backwards compatible.', { size: 11.5, fill: theme.textSecondary })}

    <!-- Sticky Bottom Comment Composer (Aligned 1:1 with Agent GUI MessageComposer) -->
    ${renderCommentComposer(cx, my + mh - 102, colW, 86, 'Comment or @mention Claude Code to continue in this worktree…', theme)}`;

  const lbl1 = pill(sideX + 86, cy0 + 151, 'Backend', {
    h: 19,
    px: 7,
    bg: theme.canvas,
    textColor: theme.textSecondary,
    borderColor: theme.borderControl,
    borderOp: '0.1',
    dotColor: '#10b981',
    size: 9.5,
  });
  const lbl2 = pill(sideX + 86 + lbl1.w + 6, cy0 + 151, 'Daemon', {
    h: 19,
    px: 7,
    bg: theme.canvas,
    textColor: theme.textSecondary,
    borderColor: theme.borderControl,
    borderOp: '0.1',
    dotColor: '#f59e0b',
    size: 9.5,
  });

  const sideSvg = `
    <line x1="${sideX}" y1="${cy0}" x2="${sideX}" y2="${my + mh}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    <rect x="${sideX + 0.5}" y="${cy0}" width="${sideW - 0.5}" height="${mh - headerH}" fill="${theme.sidebar}"/>
    ${tx(sideX + 16, cy0 + 26, 'Properties', { size: 11, weight: 600, fill: theme.textMuted })}
    ${tx(sideX + 16, cy0 + 52, 'Status', { size: 11, fill: theme.textMuted })}
    ${pill(sideX + 86, cy0 + 39, 'In Progress', { h: 20, bg: theme.warningBg, textColor: theme.warningText, dotColor: '#f59e0b', size: 10 }).svg}
    ${tx(sideX + 16, cy0 + 80, 'Priority', { size: 11, fill: theme.textMuted })}
    ${priorityGlyph(sideX + 86, cy0 + 70, 'urgent', theme)}
    ${tx(sideX + 104, cy0 + 80, 'Urgent', { size: 11.5, weight: 500, fill: theme.text })}
    ${tx(sideX + 16, cy0 + 108, 'Assignee', { size: 11, fill: theme.textMuted })}
    ${claudeIcon(sideX + 86, cy0 + 97, 13, theme.claude)}
    ${tx(sideX + 104, cy0 + 108, 'Claude Code', { size: 11.5, weight: 500, fill: theme.text })}
    ${tx(sideX + 16, cy0 + 136, 'Project', { size: 11, fill: theme.textMuted })}
    ${pill(sideX + 86, cy0 + 123, 'Core Engine', { h: 20, bg: theme.badgeTones[0].fill, textColor: theme.badgeTones[0].text, size: 10 }).svg}
    ${tx(sideX + 16, cy0 + 164, 'Labels', { size: 11, fill: theme.textMuted })}
    ${lbl1.svg}
    ${lbl2.svg}
    ${tx(sideX + 16, cy0 + 192, 'Due', { size: 11, fill: theme.textMuted })}
    ${tx(sideX + 86, cy0 + 192, 'Nov 28, 2026', { size: 11, fill: theme.textSecondary, font: MONO })}

    <!-- Worktree Card (No built-in DiffViewer) -->
    <line x1="${sideX + 14}" y1="${cy0 + 214}" x2="${sideX + sideW - 14}" y2="${cy0 + 214}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${tx(sideX + 16, cy0 + 236, 'Git Worktree', { size: 11, weight: 600, fill: theme.textMuted })}
    <rect x="${sideX + 14}" y="${cy0 + 246}" width="${sideW - 28}" height="122" rx="8" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.8"/>
    ${icon(sideX + 24, cy0 + 258, 13, theme.textSecondary, 'gitBranch', 1.85)}
    ${tx(sideX + 42, cy0 + 268, 'baton/issue-142', { size: 11, weight: 600, fill: theme.text, font: MONO })}
    ${pill(sideX + 24, cy0 + 279, 'Active · 3 dirty files', { h: 18, bg: theme.warningBg, textColor: theme.warningText, size: 9.5, font: MONO }).svg}
    ${tx(sideX + 24, cy0 + 314, '~/.batonai/worktrees/iss-142', { size: 9.5, fill: theme.textMuted, font: MONO })}
    ${(() => {
      const b1 = batonBtn(sideX + 24, cy0 + 328, 'Open in Editor', theme, {
        variant: 'outline',
        size: 'xs',
      });
      const b2 = batonBtn(sideX + 24 + b1.w + 6, cy0 + 328, 'Copy', theme, {
        variant: 'outline',
        size: 'xs',
      });
      const b3 = batonBtn(sideX + 24 + b1.w + 6 + b2.w + 6, cy0 + 328, 'Clean', theme, {
        variant: 'destructive',
        size: 'xs',
      });
      return `${b1.svg}\n    ${b2.svg}\n    ${b3.svg}`;
    })()}

    <!-- Execution History (Neutral active selection token) -->
    <line x1="${sideX + 14}" y1="${cy0 + 388}" x2="${sideX + sideW - 14}" y2="${cy0 + 388}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${tx(sideX + 16, cy0 + 410, 'Execution Runs (3)', { size: 11, weight: 600, fill: theme.textMuted })}
    <rect x="${sideX + 14}" y="${cy0 + 422}" width="${sideW - 28}" height="48" rx="8" fill="${theme.canvas}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.9"/>
    <rect x="${sideX + 14}" y="${cy0 + 422}" width="${sideW - 28}" height="48" rx="8" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
    ${claudeIcon(sideX + 24, cy0 + 432, 12, theme.claude)}
    ${tx(sideX + 41, cy0 + 441.5, 'Run #3 · Running', { size: 11, weight: 600, fill: theme.text })}
    ${tx(sideX + 41, cy0 + 458, 'Comment trigger · 1m 24s', { size: 10, fill: theme.textSecondary, font: MONO })}
    <rect x="${sideX + 14}" y="${cy0 + 478}" width="${sideW - 28}" height="46" rx="8" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.75"/>
    ${icon(sideX + 24, cy0 + 488, 12, theme.successText, 'checkCircle', 1.9)}
    ${tx(sideX + 41, cy0 + 497.5, 'Run #2 · Succeeded', { size: 11, weight: 500, fill: theme.textSecondary })}
    ${tx(sideX + 41, cy0 + 514, 'Assign trigger · 3m 12s', { size: 10, fill: theme.textMuted, font: MONO })}
  `;

  return `${headerSvg}${leftSvg}${sideSvg}`;
}

function renderProjectScopedMain(mx, my, mw, mh, theme) {
  const drawerW = 292;
  const boardW = mw - drawerW;
  const sideX = mx + boardW;
  const py0 = my + 40;

  const leftBoard = renderKanbanMain(mx, my, boardW, mh, theme, {
    scopedProject: 'Core Engine',
    showBatchBar: false,
    maxCols: 3,
    colStart: 1, // Todo, In Progress, In Review
  });

  const resY = py0 + 216;
  const drawer = `
    <line x1="${sideX}" y1="${my}" x2="${sideX}" y2="${my + mh}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    <rect x="${sideX + 0.5}" y="${my}" width="${drawerW - 0.5}" height="${mh}" fill="${theme.sidebar}"/>
    ${tx(sideX + 16, my + 24.5, 'Project Settings & Directories', { size: 12, weight: 600, fill: theme.textSecondary })}
    ${icon(sideX + drawerW - 28, my + 13, 14, theme.textMuted, 'x', 1.75)}
    <line x1="${sideX}" y1="${py0}" x2="${sideX + drawerW}" y2="${py0}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>

    <rect x="${sideX + 16}" y="${py0 + 14}" width="30" height="30" rx="6" fill="${theme.badgeTones[0].fill}"/>
    ${tx(sideX + 31, py0 + 33.5, 'BA', { size: 11, weight: 700, fill: theme.badgeTones[0].text, anchor: 'middle' })}
    ${tx(sideX + 56, py0 + 27, 'Core Engine', { size: 14, weight: 600, fill: theme.text })}
    ${tx(sideX + 56, py0 + 42, '12 / 18 done · 2 running', { size: 10, fill: theme.textMuted, font: MONO })}

    <rect x="${sideX + 16}" y="${py0 + 54}" width="${drawerW - 32}" height="5" rx="2.5" fill="${theme.canvas}"/>
    <rect x="${sideX + 16}" y="${py0 + 54}" width="${Math.round((drawerW - 32) * 0.67)}" height="5" rx="2.5" fill="${theme.actionFill}"/>

    ${tx(sideX + 16, py0 + 82, 'Status', { size: 11, fill: theme.textMuted })}
    ${pill(sideX + 86, py0 + 69, 'Active', { h: 19, bg: theme.successBg, textColor: theme.successText, dotColor: theme.successText, size: 10 }).svg}
    ${tx(sideX + 16, py0 + 108, 'Priority', { size: 11, fill: theme.textMuted })}
    ${priorityGlyph(sideX + 86, py0 + 98, 'high', theme)}
    ${tx(sideX + 104, py0 + 108, 'High', { size: 11.5, weight: 500, fill: theme.text })}
    ${tx(sideX + 16, py0 + 134, 'Lead', { size: 11, fill: theme.textMuted })}
    ${tx(sideX + 86, py0 + 134, 'Chovy', { size: 11.5, weight: 500, fill: theme.text })}
    ${tx(sideX + 16, py0 + 160, 'Target', { size: 11, fill: theme.textMuted })}
    ${tx(sideX + 86, py0 + 160, 'Nov 20 → Dec 15', { size: 10.5, fill: theme.textSecondary, font: MONO })}
    ${tx(sideX + 16, py0 + 186, 'Daemon backend, SQLite store & isolated', { size: 11, fill: theme.textSecondary })}
    ${tx(sideX + 16, py0 + 201, 'Git worktree execution.', { size: 11, fill: theme.textSecondary })}

    <!-- Local Directories -->
    <line x1="${sideX + 14}" y1="${resY}" x2="${sideX + drawerW - 14}" y2="${resY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${tx(sideX + 16, resY + 20, 'Local Directories', { size: 11.5, weight: 600, fill: theme.text })}
    ${tx(sideX + drawerW - 16, resY + 20, '2 bound', { size: 10, fill: theme.textMuted, font: MONO, anchor: 'end' })}

    <!-- Dir 1: Git Worktree -->
    <rect x="${sideX + 14}" y="${resY + 32}" width="${drawerW - 28}" height="94" rx="8" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.8"/>
    ${icon(sideX + 24, resY + 42, 13, theme.textSecondary, 'gitBranch', 1.85)}
    ${tx(sideX + 42, resY + 52, 'main-repo', { size: 11.5, weight: 600, fill: theme.text })}
    ${pill(sideX + 112, resY + 40, 'Git · HEAD', { h: 17, bg: theme.successBg, textColor: theme.successText, size: 9 }).svg}
    ${icon(sideX + drawerW - 34, resY + 42, 12, theme.textMuted, 'trash', 1.7)}
    ${tx(sideX + 24, resY + 72, '~/Desktop/new-multica', { size: 10, fill: theme.textMuted, font: MONO })}
    <!-- Segmented execution_mode toggle -->
    <rect x="${sideX + 24}" y="${resY + 86}" width="${drawerW - 48}" height="26" rx="6" fill="${theme.surfaceMuted}"/>
    <rect x="${sideX + 26}" y="${resY + 88}" width="${Math.floor((drawerW - 52) / 2)}" height="22" rx="5" fill="${theme.canvas}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.75"/>
    ${tx(sideX + 26 + (drawerW - 52) / 4, resY + 102.5, 'Git Worktree', { size: 10.5, weight: 600, fill: theme.text, anchor: 'middle' })}
    ${tx(sideX + 26 + ((drawerW - 52) * 3) / 4, resY + 102.5, 'In-place', { size: 10.5, fill: theme.textMuted, anchor: 'middle' })}

    <!-- Dir 2: Non-Git In-place -->
    <rect x="${sideX + 14}" y="${resY + 136}" width="${drawerW - 28}" height="82" rx="8" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.8"/>
    ${icon(sideX + 24, resY + 146, 13, theme.textMuted, 'folder', 1.8)}
    ${tx(sideX + 42, resY + 156, 'docs-notes', { size: 11.5, weight: 600, fill: theme.text })}
    ${pill(sideX + 114, resY + 144, 'Non-Git', { h: 17, bg: theme.surfaceMuted, textColor: theme.textMuted, size: 9 }).svg}
    ${tx(sideX + 24, resY + 176, '~/Documents/baton-specs', { size: 10, fill: theme.textMuted, font: MONO })}
    ${pill(sideX + 24, resY + 188, 'In-place only (auto-detected)', { h: 18, bg: theme.surfaceMuted, textColor: theme.textSecondary, size: 9.5 }).svg}

    <!-- Add Local Directory CTA (BatonAI Button variant="outline" size="sm" full-width) -->
    <rect x="${sideX + 14}" y="${resY + 230}" width="${drawerW - 28}" height="28" rx="6" fill="${theme.input}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.85"/>
    ${icon(sideX + 74, resY + 237.5, 13, theme.text, 'plus', 1.9)}
    ${tx(sideX + 92, resY + 247.5, 'Bind Local Directory…', { size: 11.5, weight: 500, fill: theme.text })}
  `;

  return `${leftBoard}${drawer}`;
}

function renderSpecRow(x, y, w, h, theme) {
  const colW = Math.floor((w - 24) / 2);
  const rx = x + colW + 24;

  const gestureRows = [
    ['Plain Click', 'Default openMode (Full Page /tasks/:id, or Peek if set in Preferences)'],
    ['Shift + Click', 'Opposite target (Full Page ↔ Floating Peek; toggles closed if open)'],
    ['⌘ / Ctrl + Click', 'Native link — opens Full-Page Issue Detail in a new Desktop tab'],
    ['↑ / ↓ Header Nav', 'Step prev/next issue inside the current board column in Peek'],
    ['↗ Full page', 'Promote current floating Peek directly to Full-Page /tasks/:id'],
    ['× / Backdrop', 'Dismiss floating Peek (keyboard shortcuts Space / J/K/H/L deferred)'],
  ];

  const leftRowsSvg = gestureRows
    .map(([keys, desc], i) => {
      const ry = y + 66 + i * 28;
      return `
        <rect x="${x + 18}" y="${ry - 13}" width="112" height="20" rx="4" fill="${theme.surfaceMuted}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.75"/>
        ${tx(x + 74, ry + 0.5, keys, { size: 10, weight: 600, fill: theme.text, font: MONO, anchor: 'middle' })}
        ${tx(x + 142, ry + 0.5, desc, { size: 11, fill: theme.textSecondary })}`;
    })
    .join('\n');

  const panelRules = [
    [
      'No Projects Rail',
      'IconRail drops standalone Projects icon; all task & project nav lives in Tasks',
    ],
    ['240px WorkPanel', 'Single panel on sheet left edge (collapsible + rail-hover floating peek)'],
    [
      '3 Tree Sections',
      'Views (All/My/Agents/Unread) → Pinned (auto-hide if empty) → Projects tree',
    ],
    ['Hover Swap', 'Hovering any tree row swaps icon → chevron (▸/▾) and count → + (zero reflow)'],
    [
      '1px Tree Guide',
      'Expanded project lists child issues with 1px connector under parent icon center',
    ],
    [
      'Active Issue Hold',
      'Editing an open issue keeps its sidebar row lit until you navigate away',
    ],
  ];

  const rightRowsSvg = panelRules
    .map(([label, desc], i) => {
      const ry = y + 66 + i * 28;
      return `
        <rect x="${rx + 18}" y="${ry - 13}" width="118" height="20" rx="4" fill="${theme.surfaceMuted}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.75"/>
        ${tx(rx + 77, ry + 0.5, label, { size: 10, weight: 600, fill: theme.text, anchor: 'middle' })}
        ${tx(rx + 148, ry + 0.5, desc, { size: 11, fill: theme.textSecondary })}`;
    })
    .join('\n');

  return `<g>
    <!-- Card 1: Peek vs Full Page -->
    <rect x="${x}" y="${y}" width="${colW}" height="${h}" rx="10" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
    ${tx(x + 18, y + 28, 'A. Floating Peek vs Full-Page Trigger Matrix (Multica 1:1)', { size: 13.5, weight: 600, fill: theme.text })}
    <line x1="${x + 18}" y1="${y + 42}" x2="${x + colW - 18}" y2="${y + 42}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${leftRowsSvg}

    <!-- Card 2: Unified Tasks Left Sidebar -->
    <rect x="${rx}" y="${y}" width="${colW}" height="${h}" rx="10" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
    ${tx(rx + 18, y + 28, 'B. Unified Tasks WorkPanel Spec (Multica work-panel.tsx 1:1)', { size: 13.5, weight: 600, fill: theme.text })}
    <line x1="${rx + 18}" y1="${y + 42}" x2="${rx + colW - 18}" y2="${y + 42}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${rightRowsSvg}
  </g>`;
}

function buildRow(rowIndex, label, subtitle, renderBodyFn) {
  const rowY = 120 + rowIndex * 880;
  const lightX = 24;
  const darkX = 1320;
  const y = rowY + 34;

  const lightRes = renderBodyFn(LIGHT, `clip-r${rowIndex}-light`);
  const darkRes = renderBodyFn(DARK, `clip-r${rowIndex}-dark`);

  return {
    clipDefs: `${lightRes.clipDef}\n${darkRes.clipDef}`,
    svg: `<g>
      ${tx(lightX, rowY + 14, label, { size: 14, weight: 700, fill: '#111418' })}
      ${tx(lightX + label.length * 7.6 + 14, rowY + 14, subtitle, { size: 12, fill: '#646e7c' })}
      ${tx(darkX, rowY + 14, `${label} · Dark`, { size: 14, weight: 700, fill: '#111418' })}
      <g transform="translate(${lightX} ${y})">${lightRes.svg}</g>
      <g transform="translate(${darkX} ${y})">${darkRes.svg}</g>
    </g>`,
  };
}

function renderWithWorkPanel(theme, clipId, opts) {
  const sx = 48;
  const sy = 40;
  const sw = 1226;
  const sh = 774;
  const wp = renderWorkPanel(sx, sy, sh, theme, opts.workPanel);
  const mx = sx + wp.width;
  const mw = sw - wp.width;
  const mainSvg = opts.renderMain(mx, sy, mw, sh, theme);
  return renderShell(theme, {
    activeRail: 'tasks',
    tabs: opts.tabs,
    clipId,
    bodySvg: `${wp.svg}${mainSvg}`,
  });
}

function generate() {
  const rows = [
    buildRow(
      0,
      '01 · Tasks Board + Unified WorkPanel',
      'Single 240px left panel (Views / Pinned / Projects tree) · No separate Projects rail icon',
      (theme, clipId) =>
        renderWithWorkPanel(theme, clipId, {
          tabs: [
            { title: 'All issues', icon: 'tasks', active: true },
            { title: 'BatonAI Chat', icon: 'chat', active: false },
          ],
          workPanel: {
            activeView: 'all_issues',
            activeProject: null,
            activeIssueInTree: null,
            coreExpanded: true,
            hoverProject: 'desktop',
          },
          renderMain: (mx, my, mw, mh, t) =>
            renderKanbanMain(mx, my, mw, mh, t, {
              title: 'All issues',
              showBatchBar: true,
              maxCols: 4,
              colStart: 0,
            }),
        }),
    ),
    buildRow(
      1,
      '02 · Floating Peek Preview (480px–520px)',
      'Shift+Click (or openMode=peek) previews over board · ↑↓ step · ↗ promotes to Full Page',
      (theme, clipId) =>
        renderWithWorkPanel(theme, clipId, {
          tabs: [
            { title: 'All issues', icon: 'tasks', active: true },
            { title: 'BatonAI Chat', icon: 'chat', active: false },
          ],
          workPanel: {
            activeView: 'all_issues',
            activeProject: null,
            activeIssueInTree: null,
            coreExpanded: true,
            hoverProject: null,
          },
          renderMain: (mx, my, mw, mh, t) =>
            `${renderKanbanMain(mx, my, mw, mh, t, {
              title: 'All issues',
              showBatchBar: false,
              peekId: 'BAT-142',
              maxCols: 4,
              colStart: 1, // Todo + In Progress sit cleanly left of the 510px floating Peek!
            })}${renderPeekOverlay(mx, my, mw, mh, t)}`,
        }),
    ),
    buildRow(
      2,
      '03 · Full-Page Issue Detail (/tasks/:id)',
      'Default click (or ↗ from Peek) · Tree highlights BAT-142 · 2-col detail + Worktree card',
      (theme, clipId) =>
        renderWithWorkPanel(theme, clipId, {
          tabs: [
            { title: 'All issues', icon: 'tasks', active: false },
            { title: 'BAT-142 · Consolid...', icon: 'tasks', active: true },
          ],
          workPanel: {
            activeView: null,
            activeProject: null,
            activeIssueInTree: 'BAT-142',
            coreExpanded: true,
            hoverProject: null,
          },
          renderMain: (mx, my, mw, mh, t) => renderIssueDetailMain(mx, my, mw, mh, t),
        }),
    ),
    buildRow(
      3,
      '04 · Project Scoped Board (via WorkPanel Projects Tree)',
      'Click project in left panel → scoped board + collapsible Local Directories & Git Worktree drawer',
      (theme, clipId) =>
        renderWithWorkPanel(theme, clipId, {
          tabs: [
            { title: 'Core Engine', icon: 'tasks', active: true },
            { title: 'BAT-142 · Consolid...', icon: 'tasks', active: false },
          ],
          workPanel: {
            activeView: null,
            activeProject: 'core',
            activeIssueInTree: null,
            coreExpanded: true,
            hoverProject: null,
          },
          renderMain: (mx, my, mw, mh, t) => renderProjectScopedMain(mx, my, mw, mh, t),
        }),
    ),
  ];

  const specY = 120 + 4 * 880 + 8;
  const specH = 236;
  const totalH = specY + specH + 36;

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="2624" height="${totalH}" viewBox="0 0 2624 ${totalH}">
  <title>BatonAI Task Board v2 — Unified Multica WorkPanel Sidebar &amp; Peek vs Full-Page Spec (Light &amp; Dark)</title>
  <defs>
    <filter id="shadow-md-light" x="-20%" y="-20%" width="140%" height="160%">
      <feGaussianBlur stdDeviation="10"/>
    </filter>
    <filter id="shadow-lg-light" x="-20%" y="-20%" width="140%" height="160%">
      <feGaussianBlur stdDeviation="18"/>
    </filter>
    <filter id="shadow-md-dark" x="-20%" y="-20%" width="140%" height="160%">
      <feGaussianBlur stdDeviation="12"/>
    </filter>
    <filter id="shadow-lg-dark" x="-20%" y="-20%" width="140%" height="160%">
      <feGaussianBlur stdDeviation="20"/>
    </filter>
    ${rows.map((r) => r.clipDefs).join('\n    ')}
  </defs>

  <!-- Artboard Backdrop -->
  <rect x="0" y="0" width="2624" height="${totalH}" fill="#e6eaef"/>

  <!-- Top Board Title Banner -->
  <rect x="24" y="20" width="2576" height="82" rx="12" fill="#ffffff" stroke="#0f1720" stroke-opacity="0.08" stroke-width="1"/>
  ${tx(46, 52, 'BatonAI Task Board v2 · Unified Tasks Left Sidebar (Multica WorkPanel 1:1) & Peek vs Full-Page Spec', { size: 20, weight: 700, fill: '#111418' })}
  ${tx(46, 78, 'Left: Light Mode (1280×820)   ·   Right: Dark Mode (1280×820)   ·   Single Tasks panel (Views / Pinned / Projects tree), standalone Projects rail removed', { size: 12.5, fill: '#646e7c' })}
  ${pill(2320, 40, 'v2 · Additive · Affinity Editable', { h: 28, px: 12, bg: '#edf7fe', textColor: '#0369a1', size: 11.5, weight: 600 }).svg}

  ${rows.map((r) => r.svg).join('\n\n  ')}

  <!-- Row 5: Interaction Spec Cards (Light left / Dark right) -->
  ${renderSpecRow(24, specY, 1280, specH, LIGHT)}
  ${renderSpecRow(1320, specY, 1280, specH, DARK)}
</svg>
`;

  fs.writeFileSync(OUT_FILE, svg, 'utf8');
  process.stdout.write(
    `Generated ${OUT_FILE} (${(svg.length / 1024).toFixed(1)} KB, height=${totalH})\n`,
  );
}

generate();
