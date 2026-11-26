import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '../..');
const OUT_FILE = path.join(SCRIPT_DIR, 'batonai-task-board-v1-2624x4460.svg');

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
  surfaceMuted: '#f4f6f9',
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
  borderDividerOp: '0.065',
  borderControl: '#0f1720',
  borderControlOp: '0.13',
  text: '#111418',
  textSecondary: '#3b4452',
  textMuted: '#646e7c',
  actionFill: '#111418',
  actionText: '#ffffff',
  accent: '#0369a1',
  accentBg: '#edf7fe',
  accentBorder: '#7dd3fc',
  successText: '#047857',
  successBg: '#e8f9f1',
  warningText: '#b45309',
  warningBg: '#fef8e6',
  dangerText: '#dc2626',
  dangerBg: '#fef2f2',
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
  shell: '#090a0d',
  sidebar: '#0d0f13',
  canvas: '#12141a',
  surfaceMuted: '#161922',
  card: '#181c25',
  popover: '#1a1e28',
  composerTray: '#14171f',
  composerInner: '#181c25',
  selection: '#ffffff',
  selectionOp: '0.06',
  hover: '#ffffff',
  hoverOp: '0.036',
  borderShell: '#ffffff',
  borderShellOp: '0.075',
  borderSubtle: '#ffffff',
  borderSubtleOp: '0.08',
  borderDivider: '#ffffff',
  borderDividerOp: '0.06',
  borderControl: '#ffffff',
  borderControlOp: '0.13',
  text: '#eef1f6',
  textSecondary: '#c2cad6',
  textMuted: '#8b94a3',
  actionFill: '#eef1f6',
  actionText: '#0b0d11',
  accent: '#38bdf8',
  accentBg: '#102438',
  accentBorder: '#0284c7',
  successText: '#6ee7b7',
  successBg: '#102920',
  warningText: '#fbbf24',
  warningBg: '#2b2010',
  dangerText: '#f87171',
  dangerBg: '#2d1417',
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

// Crisp 24x24 Lucide-aligned inline vector icons (zero external dependencies)
const ICONS = {
  chat: '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  inbox:
    '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  tasks: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="m9 12 2 2 4-4"/>',
  bot: '<rect x="3" y="8" width="18" height="12" rx="3"/><path d="M12 8V4H9"/><circle cx="9" cy="14" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="14" r="1.2" fill="currentColor" stroke="none"/>',
  skills:
    '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  folder:
    '<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/>',
  settings:
    '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/>',
  sidebar: '<rect x="3" y="3" width="18" height="18" rx="2"/><line x1="9" y1="3" x2="9" y2="21"/>',
  sidebarRight:
    '<rect x="3" y="3" width="18" height="18" rx="2"/><line x1="15" y1="3" x2="15" y2="21"/>',
  chevLeft: '<path d="m15 18-6-6 6-6"/>',
  chevRight: '<path d="m9 18 6-6-6-6"/>',
  chevDown: '<path d="m6 9 6 6 6-6"/>',
  chevUp: '<path d="m18 15-6-6-6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  ellipsis:
    '<circle cx="6" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="18" cy="12" r="1.4" fill="currentColor" stroke="none"/>',
  maximize:
    '<polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/>',
  gitBranch:
    '<line x1="6" y1="3" x2="6" y2="15"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  paperclip:
    '<path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
  terminal: '<polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/>',
  fileText:
    '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m9 12 2 2 4-4"/>',
  circleDashed: '<circle cx="12" cy="12" r="9" stroke-dasharray="3 3"/>',
  circle: '<circle cx="12" cy="12" r="9"/>',
  loader: '<path d="M21 12a9 9 0 1 1-6.22-8.56"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/>',
  trash:
    '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  folderOpen:
    '<path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"/>',
  calendar:
    '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  arrowLeft: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  alertCircle:
    '<circle cx="12" cy="12" r="9"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>',
  sparkles: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/>',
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

function statusDotIcon(x, y, key, theme) {
  switch (key) {
    case 'backlog':
      return icon(x, y, 13, theme.textMuted, 'circleDashed', 2);
    case 'in_progress':
      return icon(x, y, 13, '#f59e0b', 'loader', 2);
    case 'in_review':
      return icon(x, y, 13, theme.accent, 'eye', 2);
    case 'done':
      return icon(x, y, 13, theme.successText, 'checkCircle', 2);
    default:
      return icon(x, y, 13, theme.textMuted, 'circle', 2);
  }
}

function pill(x, y, text, opts = {}) {
  const {
    h = 20,
    px = 7,
    bg,
    textColor,
    borderColor,
    borderOp = '0.1',
    size = 10.5,
    weight = 500,
    dotColor,
    font = SANS,
  } = opts;
  const estW = Math.round(text.length * size * 0.56 + px * 2 + (dotColor ? 10 : 0));
  const stroke = borderColor
    ? ` stroke="${borderColor}" stroke-opacity="${borderOp}" stroke-width="0.7"`
    : '';
  const dot = dotColor
    ? `<circle cx="${x + px + 3}" cy="${y + h / 2}" r="3" fill="${dotColor}"/>`
    : '';
  const txX = x + px + (dotColor ? 10 : 0);
  return {
    w: estW,
    svg: `<g>
      <rect x="${x}" y="${y}" width="${estW}" height="${h}" rx="${Math.min(6, h / 2)}" fill="${bg}"${stroke}/>
      ${dot}
      ${tx(txX, y + h / 2 + size * 0.34, text, { size, weight, fill: textColor, font })}
    </g>`,
  };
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
  const op = isDark ? (variant === 'lg' ? '0.58' : '0.46') : variant === 'lg' ? '0.16' : '0.12';
  return `
    <rect x="${x}" y="${y + dy}" width="${w}" height="${h}" rx="${rx}" fill="${theme.shadowColor}" fill-opacity="${op}" filter="url(#${filter})"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${theme.popover}" stroke="${theme.borderControl}" stroke-opacity="${isDark ? '0.13' : '0.11'}" stroke-width="0.8"/>`;
}

function renderShell(theme, opts) {
  const { activeRail = 'tasks', tabs, clipId, bodySvg, showTasksBadge = true } = opts;
  const W = 1280;
  const H = 820;
  const sheetX = 52;
  const sheetY = 40;
  const sheetW = 1222;
  const sheetH = 774;
  const sheetR = 10;

  const railItems = [
    { key: 'chat', icon: 'chat', y: 54 },
    { key: 'search', icon: 'search', y: 94 },
    { key: 'inbox', icon: 'inbox', y: 134 },
    { key: 'tasks', icon: 'tasks', y: 174 },
    { key: 'agents', icon: 'bot', y: 214 },
    { key: 'skills', icon: 'skills', y: 254 },
    { key: 'projects', icon: 'folder', y: 294 },
  ];

  const railSvg = railItems
    .map((item) => {
      const isActive = item.key === activeRail;
      const bg = isActive
        ? `<rect x="7" y="${item.y - 8}" width="34" height="34" rx="8" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
           <rect x="0" y="${item.y - 1}" width="2.5" height="20" rx="1.25" fill="${theme.accent}"/>`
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
      <!-- History nav -->
      ${icon(84, 13, 14, theme.textMuted, 'sidebar', 1.75)}
      ${icon(110, 13, 14, theme.textMuted, 'chevLeft', 1.8)}
      ${icon(134, 13, 14, theme.textMuted, 'chevRight', 1.8, 0.4)}
      <!-- Tabs -->
      ${tabsSvg}
      ${icon(166 + tabs.length * 176 + 8, 14, 13, theme.textMuted, 'plus', 1.8)}
      <!-- Left Icon Rail -->
      ${railSvg}
      ${icon(15, H - 34, 18, theme.textMuted, 'settings', 1.75)}
      <!-- Inner Elevated Workspace Canvas -->
      <rect x="${sheetX}" y="${sheetY}" width="${sheetW}" height="${sheetH}" rx="${sheetR}" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
      <g clip-path="url(#${clipId})">
        ${bodySvg(sheetX, sheetY, sheetW, sheetH)}
      </g>
    </g>`,
  };
}

function renderCardAgentRight(x, y, w, card, theme) {
  if (card.agentState === 'running') {
    const label = card.agentTimer ?? '1m 24s';
    const estW = Math.round(label.length * 10 * 0.56 + 12 + 10);
    return pill(x + w - estW - 10, y + 9, label, {
      h: 18,
      px: 6,
      bg: theme.accentBg,
      textColor: theme.accent,
      dotColor: theme.accent,
      size: 10,
      font: MONO,
    }).svg;
  }
  if (card.agentState === 'pending') {
    const label = 'Needs input';
    const estW = Math.round(label.length * 9.5 * 0.56 + 12 + 10);
    return pill(x + w - estW - 10, y + 9, label, {
      h: 18,
      px: 6,
      bg: theme.warningBg,
      textColor: theme.warningText,
      dotColor: '#f59e0b',
      size: 9.5,
    }).svg;
  }
  return '';
}

function renderCardChips(x, y, card, theme) {
  let chipX = x + 11;
  const chipY = y + (card.title2 ? 62 : 54);
  const chips = [];
  if (card.project) {
    const tone = theme.badgeTones[card.projectTone ?? 0];
    const p = pill(chipX, chipY, card.project, {
      h: 18,
      px: 6,
      bg: tone.fill,
      textColor: tone.text,
      size: 10,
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
      dotColor: lbl.color,
      size: 10,
    });
    chips.push(p.svg);
    chipX += p.w + 5;
  }
  return chips.join('');
}

function renderCardAssignee(x, metaY, card, theme) {
  if (card.assigneeKind === 'claude') {
    return `${claudeIcon(x + 11, metaY - 9, 13, theme.claude)}
      ${tx(x + 28, metaY + 1, 'Claude Code', { size: 10.5, fill: theme.textSecondary })}`;
  }
  if (card.assigneeKind === 'codex') {
    return `${openaiIcon(x + 11, metaY - 9, 13, theme.openai)}
      ${tx(x + 28, metaY + 1, 'Codex', { size: 10.5, fill: theme.textSecondary })}`;
  }
  if (card.assigneeKind === 'user') {
    return `<circle cx="${x + 17}" cy="${metaY - 3}" r="6.5" fill="${theme.badgeTones[1].fill}"/>
      ${tx(x + 17, metaY, 'C', { size: 8.5, weight: 600, fill: theme.badgeTones[1].text, anchor: 'middle' })}
      ${tx(x + 28, metaY + 1, 'Chovy', { size: 10.5, fill: theme.textSecondary })}`;
  }
  return tx(x + 11, metaY + 1, 'Unassigned', { size: 10.5, fill: theme.textMuted });
}

function renderBoardCard(x, y, w, card, theme) {
  const h = card.h ?? 108;
  const strokeColor = card.peeked || card.selected ? theme.accent : theme.borderControl;
  const strokeOp = card.peeked ? '0.85' : card.selected ? '0.55' : theme.borderSubtleOp;
  const strokeW = card.peeked ? '1.6' : card.selected ? '1.2' : '0.8';
  const fillBg = card.selected ? theme.accentBg : theme.card;
  const metaY = y + h - 18;
  const agentRight = renderCardAgentRight(x, y, w, card, theme);
  const chipsSvg = renderCardChips(x, y, card, theme);
  const assigneeSvg = renderCardAssignee(x, metaY, card, theme);

  const rightMeta = [];
  let rxCursor = x + w - 11;
  if (card.subProgress) {
    rightMeta.push(
      tx(rxCursor, metaY + 1, card.subProgress, {
        size: 10,
        fill: theme.textMuted,
        font: MONO,
        anchor: 'end',
      }),
    );
    rxCursor -= 28;
    rightMeta.push(`<circle cx="${rxCursor}" cy="${metaY - 2.5}" r="4.5" fill="none" stroke="${theme.borderControl}" stroke-opacity="0.35" stroke-width="1.6"/>
      <path d="M ${rxCursor} ${metaY - 7} A 4.5 4.5 0 1 1 ${rxCursor - 3.9} ${metaY - 0.3}" fill="none" stroke="${theme.accent}" stroke-width="1.6" stroke-linecap="round"/>`);
    rxCursor -= 10;
  }
  if (card.due) {
    rightMeta.push(
      tx(rxCursor, metaY + 1, card.due, {
        size: 10,
        fill: card.overdue ? theme.dangerText : theme.textMuted,
        anchor: 'end',
      }),
    );
  }

  const checkBox = card.selected
    ? `<rect x="${x + 10}" y="${y + 11}" width="13" height="13" rx="3" fill="${theme.accent}"/>
       ${icon(x + 11.5, y + 12.5, 10, '#ffffff', 'check', 2.4)}`
    : priorityGlyph(x + 11, y + 11, card.priority, theme);

  return `<g>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${fillBg}" stroke="${strokeColor}" stroke-opacity="${strokeOp}" stroke-width="${strokeW}"/>
    ${checkBox}
    ${tx(x + 28, y + 21, card.key, { size: 10.5, fill: theme.textMuted, font: MONO })}
    ${agentRight}
    ${tx(x + 11, y + 40, card.title, { size: 12, weight: 500, fill: theme.text })}
    ${card.title2 ? tx(x + 11, y + 53, card.title2, { size: 12, weight: 500, fill: theme.text }) : ''}
    ${chipsSvg}
    ${assigneeSvg}
    ${rightMeta.join('')}
  </g>`;
}

function renderKanbanBoardBody(sx, sy, sw, sh, theme, opts = {}) {
  const { showBatchBar = true, peekId = null, scopedProject = null, maxCols = 4 } = opts;
  const headerH = 40;
  const toolbarH = 40;
  const boardY = sy + headerH + toolbarH;

  // Header
  const headerLeft = scopedProject
    ? `${icon(sx + 16, sy + 13, 14, theme.textMuted, 'arrowLeft', 1.8)}
       ${tx(sx + 36, sy + 24, 'Projects', { size: 12.5, fill: theme.textMuted })}
       ${tx(sx + 88, sy + 24, '/', { size: 12.5, fill: theme.textMuted, opacity: 0.5 })}
       <rect x="${sx + 98}" y="${sy + 11}" width="18" height="18" rx="4" fill="${theme.badgeTones[0].fill}"/>
       ${tx(sx + 107, sy + 23.5, 'BA', { size: 8.5, weight: 700, fill: theme.badgeTones[0].text, anchor: 'middle' })}
       ${tx(sx + 122, sy + 24, scopedProject, { size: 13.5, weight: 600, fill: theme.text })}
       ${pill(sx + 212, sy + 10, 'Active', { h: 20, bg: theme.successBg, textColor: theme.successText, dotColor: theme.successText, size: 10.5 }).svg}`
    : `${tx(sx + 18, sy + 24.5, 'Tasks', { size: 14, weight: 600, fill: theme.text })}
       <rect x="${sx + 68}" y="${sy + 9}" width="114" height="22" rx="6" fill="${theme.surfaceMuted}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.7"/>
       ${tx(sx + 78, sy + 23.5, 'All Projects', { size: 11.5, weight: 500, fill: theme.textSecondary })}
       ${icon(sx + 162, sy + 14, 12, theme.textMuted, 'chevDown', 1.8)}
       ${pill(sx + 190, sy + 10, 'Board', { h: 20, bg: theme.selection, textColor: theme.text, borderColor: theme.borderControl, borderOp: '0.09', size: 10.5 }).svg.replace(`fill="${theme.selection}"`, `fill="${theme.selection}" fill-opacity="${theme.selectionOp}"`)}`;

  const headerRight = `
    <rect x="${sx + sw - 110}" y="${sy + 7}" width="94" height="26" rx="6" fill="${theme.actionFill}"/>
    ${icon(sx + sw - 101, sy + 13.5, 13, theme.actionText, 'plus', 2)}
    ${tx(sx + sw - 84, sy + 24, 'New Issue', { size: 11.5, weight: 500, fill: theme.actionText })}`;

  // Toolbar
  const ty = sy + headerH;
  const toolbarSvg = `
    <line x1="${sx}" y1="${ty}" x2="${sx + sw}" y2="${ty}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    <rect x="${sx + 16}" y="${ty + 7}" width="196" height="26" rx="6" fill="${theme.surfaceMuted}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.7"/>
    ${icon(sx + 24, ty + 13.5, 13, theme.textMuted, 'search', 1.75)}
    ${tx(sx + 42, ty + 23.5, 'Search issues…', { size: 11.5, fill: theme.textMuted })}
    ${pill(sx + 220, ty + 9, 'Priority ▾', { h: 22, bg: theme.canvas, textColor: theme.textSecondary, borderColor: theme.borderControl, borderOp: '0.14', size: 11 }).svg}
    ${pill(sx + 292, ty + 9, 'Assignee ▾', { h: 22, bg: theme.canvas, textColor: theme.textSecondary, borderColor: theme.borderControl, borderOp: '0.14', size: 11 }).svg}
    ${pill(sx + 374, ty + 9, 'Label ▾', { h: 22, bg: theme.canvas, textColor: theme.textSecondary, borderColor: theme.borderControl, borderOp: '0.14', size: 11 }).svg}
    ${pill(sx + 436, ty + 9, 'Sub-issues: Off', { h: 22, bg: theme.surfaceMuted, textColor: theme.textMuted, size: 10.5 }).svg}
    ${scopedProject ? '' : pill(sx + 536, ty + 9, 'Agent: Active ×', { h: 22, bg: theme.accentBg, textColor: theme.accent, size: 10.5 }).svg}
    ${tx(sx + sw - 118, ty + 24, 'Sort: Position', { size: 11.5, fill: theme.textSecondary })}
    ${icon(sx + sw - 34, ty + 14, 12, theme.textMuted, 'chevDown', 1.8)}
    <line x1="${sx}" y1="${boardY}" x2="${sx + sw}" y2="${boardY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>`;

  const columnsData = [
    {
      key: 'backlog',
      title: 'Backlog',
      count: 2,
      cards: [
        {
          key: 'BAT-148',
          priority: 'low',
          title: 'Add keyboard shortcut cheatsheet',
          project: 'Core Engine',
          projectTone: 0,
          labels: [{ name: 'UI', color: '#8b5cf6' }],
          assigneeKind: 'none',
          due: 'Dec 4',
        },
        {
          key: 'BAT-149',
          priority: 'none',
          title: 'Export task metrics for weekly digest',
          project: 'Docs',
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
          title: 'Sync Kanban primitives into shared',
          title2: '@batonai/ui package',
          h: 122,
          project: 'Core Engine',
          projectTone: 0,
          labels: [{ name: 'UI', color: '#8b5cf6' }],
          assigneeKind: 'codex',
          due: 'Nov 29',
        },
        {
          key: 'BAT-146',
          priority: 'medium',
          title: 'Expose reusable turn transcript view',
          project: 'Core Engine',
          projectTone: 0,
          labels: [{ name: 'Frontend', color: '#3b82f6' }],
          assigneeKind: 'none',
          subProgress: '1/3',
        },
        {
          key: 'BAT-147',
          priority: 'low',
          title: 'Persist collapsed columns per project',
          project: 'Desktop',
          projectTone: 2,
          labels: [],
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
          title: 'Consolidate project module into',
          title2: 'issue daemon service',
          h: 122,
          project: 'Core Engine',
          projectTone: 0,
          labels: [{ name: 'Backend', color: '#10b981' }],
          assigneeKind: 'claude',
          subProgress: '2/3',
        },
        {
          key: 'BAT-143',
          priority: 'high',
          agentState: 'pending',
          title: 'Wire comment-triggered agent rerun',
          title2: 'with live event catch-up',
          h: 122,
          project: 'Core Engine',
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
          title: 'Auto git worktree isolation per issue',
          project: 'Core Engine',
          projectTone: 0,
          labels: [{ name: 'Git', color: '#ec4899' }],
          assigneeKind: 'claude',
          subProgress: '3/3',
        },
        {
          key: 'BAT-141',
          priority: 'low',
          title: 'Fallback to in-place on non-Git dirs',
          project: 'Core Engine',
          projectTone: 0,
          labels: [{ name: 'Daemon', color: '#f59e0b' }],
          assigneeKind: 'user',
        },
      ],
    },
  ].slice(0, maxCols);

  const colW = scopedProject ? 276 : 272;
  const colGap = 12;
  const colsSvg = columnsData
    .map((col, idx) => {
      const cx = sx + 16 + idx * (colW + colGap);
      const cy = boardY + 12;
      const ch = sh - headerH - toolbarH - 24;
      let cardY = cy + 38;
      const cardsSvg = col.cards
        .map((c) => {
          const out = renderBoardCard(cx + 8, cardY, colW - 16, c, theme);
          cardY += (c.h ?? 108) + 8;
          return out;
        })
        .join('\n');
      return `<g>
        <rect x="${cx}" y="${cy}" width="${colW}" height="${ch}" rx="10" fill="${theme.surfaceMuted}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="0.7"/>
        ${statusDotIcon(cx + 12, cy + 12, col.key, theme)}
        ${tx(cx + 30, cy + 23, col.title, { size: 12, weight: 600, fill: theme.text })}
        <rect x="${cx + 36 + col.title.length * 6.5}" y="${cy + 11}" width="20" height="16" rx="8" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="0.6"/>
        ${tx(cx + 46 + col.title.length * 6.5, cy + 22.5, String(col.count), { size: 10, weight: 600, fill: theme.textMuted, anchor: 'middle', font: MONO })}
        ${icon(cx + colW - 44, cy + 12, 13, theme.textMuted, 'plus', 1.8)}
        ${icon(cx + colW - 24, cy + 12, 13, theme.textMuted, 'ellipsis', 1.8)}
        ${cardsSvg}
      </g>`;
    })
    .join('\n');

  // Collapsed Done column rail
  const railX = sx + 16 + columnsData.length * (colW + colGap);
  const railSvg =
    railX + 38 < sx + sw
      ? `<g>
          <rect x="${railX}" y="${boardY + 12}" width="38" height="${sh - headerH - toolbarH - 24}" rx="10" fill="${theme.surfaceMuted}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="0.7"/>
          ${statusDotIcon(railX + 12.5, boardY + 24, 'done', theme)}
          <g transform="translate(${railX + 23} ${boardY + 54}) rotate(90)">
            ${tx(0, 0, 'Done · 12', { size: 11.5, weight: 600, fill: theme.textMuted })}
          </g>
        </g>`
      : '';

  // Floating Batch Action Bar
  const batchW = 486;
  const batchX = sx + Math.round((sw - batchW) / 2);
  const batchY = sy + sh - 58;
  const batchSvg = showBatchBar
    ? `<g>
        ${panelSurface(batchX, batchY, batchW, 40, 10, theme, 'md')}
        <rect x="${batchX + 10}" y="${batchY + 10}" width="72" height="20" rx="6" fill="${theme.accentBg}"/>
        ${tx(batchX + 46, batchY + 23.5, '2 selected', { size: 11, weight: 600, fill: theme.accent, anchor: 'middle' })}
        ${tx(batchX + 96, batchY + 24, 'Status ▾', { size: 11.5, weight: 500, fill: theme.textSecondary })}
        ${tx(batchX + 160, batchY + 24, 'Priority ▾', { size: 11.5, weight: 500, fill: theme.textSecondary })}
        ${tx(batchX + 228, batchY + 24, 'Project ▾', { size: 11.5, weight: 500, fill: theme.textSecondary })}
        ${tx(batchX + 296, batchY + 24, 'Assignee ▾', { size: 11.5, weight: 500, fill: theme.textSecondary })}
        <line x1="${batchX + 372}" y1="${batchY + 10}" x2="${batchX + 372}" y2="${batchY + 30}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderControlOp}"/>
        ${tx(batchX + 384, batchY + 24, 'Archive', { size: 11.5, weight: 500, fill: theme.dangerText })}
        ${tx(batchX + 440, batchY + 24, 'Clear', { size: 11.5, fill: theme.textMuted })}
      </g>`
    : '';

  return `${headerLeft}${headerRight}${toolbarSvg}${colsSvg}${railSvg}${batchSvg}`;
}

function renderPeekOverlay(sx, sy, sw, sh, theme) {
  const pw = 520;
  const px = sx + sw - pw;
  const py = sy + 80;
  const ph = sh - 80;

  return `<g>
    ${panelSurface(px, py, pw, ph, 0, theme, 'lg')}
    <line x1="${px}" y1="${py}" x2="${px}" y2="${py + ph}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}"/>
    <!-- Peek Top Bar -->
    <rect x="${px + 1}" y="${py + 1}" width="${pw - 2}" height="38" fill="${theme.canvas}"/>
    <line x1="${px}" y1="${py + 39}" x2="${px + pw}" y2="${py + 39}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    <rect x="${px + 12}" y="${py + 8}" width="22" height="22" rx="5" fill="${theme.surfaceMuted}"/>
    ${icon(px + 17, py + 13, 12, theme.textSecondary, 'chevUp', 1.9)}
    <rect x="${px + 38}" y="${py + 8}" width="22" height="22" rx="5" fill="${theme.surfaceMuted}"/>
    ${icon(px + 43, py + 13, 12, theme.textSecondary, 'chevDown', 1.9)}
    ${tx(px + 72, py + 23, 'BAT-142', { size: 12, weight: 600, fill: theme.textSecondary, font: MONO })}
    ${pill(px + 132, py + 10, 'K / J step', { h: 18, bg: theme.surfaceMuted, textColor: theme.textMuted, size: 9.5, font: MONO }).svg}
    ${icon(px + pw - 58, py + 12, 14, theme.textSecondary, 'maximize', 1.75)}
    ${icon(px + pw - 30, py + 12, 14, theme.textSecondary, 'x', 1.85)}

    <!-- Peek Body -->
    ${tx(px + 20, py + 66, 'Consolidate project module into issue daemon', { size: 15.5, weight: 600, fill: theme.text })}
    <!-- Inline Property Pills -->
    ${pill(px + 20, py + 78, 'In Progress', { h: 21, bg: theme.warningBg, textColor: theme.warningText, dotColor: '#f59e0b', size: 10.5 }).svg}
    ${pill(px + 108, py + 78, 'Urgent', { h: 21, bg: theme.dangerBg, textColor: theme.dangerText, size: 10.5 }).svg}
    ${pill(px + 162, py + 78, 'Claude Code', { h: 21, bg: theme.surfaceMuted, textColor: theme.textSecondary, size: 10.5 }).svg}
    ${pill(px + 244, py + 78, 'Core Engine', { h: 21, bg: theme.badgeTones[0].fill, textColor: theme.badgeTones[0].text, size: 10.5 }).svg}
    ${pill(px + 324, py + 78, 'Backend', { h: 21, bg: theme.surfaceMuted, textColor: theme.textSecondary, dotColor: '#10b981', size: 10.5 }).svg}

    <!-- Compact Worktree Pill -->
    <rect x="${px + 20}" y="${py + 108}" width="${pw - 40}" height="28" rx="7" fill="${theme.surfaceMuted}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="0.7"/>
    ${icon(px + 30, py + 116, 12, theme.successText, 'gitBranch', 1.9)}
    ${tx(px + 47, py + 126, 'baton/issue-142', { size: 11, weight: 500, fill: theme.text, font: MONO })}
    ${tx(px + 162, py + 126, '·  Worktree  ·  2 dirty files', { size: 10.5, fill: theme.textMuted })}
    ${tx(px + pw - 32, py + 126, 'Copy path', { size: 10.5, weight: 500, fill: theme.accent, anchor: 'end' })}

    <!-- Description -->
    ${tx(px + 20, py + 158, 'Embed project storage, service, and directory probe into modules/issue so', { size: 12, fill: theme.textSecondary })}
    ${tx(px + 20, py + 175, 'projects act as a first-class category without cross-module coupling.', { size: 12, fill: theme.textSecondary })}
    <line x1="${px + 20}" y1="${py + 194}" x2="${px + pw - 20}" y2="${py + 194}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>

    <!-- Sub-issues summary -->
    ${icon(px + 20, py + 206, 12, theme.textMuted, 'chevRight', 1.8)}
    ${tx(px + 36, py + 216, 'Sub-issues', { size: 11.5, weight: 600, fill: theme.textSecondary })}
    ${tx(px + 104, py + 216, '2 / 3 done', { size: 11, fill: theme.textMuted, font: MONO })}

    <!-- Comment + Inline Live Run -->
    <rect x="${px + 20}" y="${py + 234}" width="${pw - 40}" height="64" rx="8" fill="${theme.surfaceMuted}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="0.7"/>
    <circle cx="${px + 36}" cy="${py + 252}" r="8" fill="${theme.badgeTones[1].fill}"/>
    ${tx(px + 36, py + 255, 'C', { size: 9, weight: 600, fill: theme.badgeTones[1].text, anchor: 'middle' })}
    ${tx(px + 50, py + 255, 'Chovy', { size: 11.5, weight: 600, fill: theme.text })}
    ${tx(px + 92, py + 255, '6m ago', { size: 10.5, fill: theme.textMuted })}
    ${tx(px + 32, py + 278, 'Keep 208xxx error codes & projects WS topic unchanged.', { size: 11.5, fill: theme.textSecondary })}

    <!-- Inline Live Run Card (Reused BatonAI Turn Stream) -->
    <rect x="${px + 20}" y="${py + 308}" width="${pw - 40}" height="248" rx="9" fill="${theme.canvas}" stroke="${theme.accent}" stroke-opacity="0.35" stroke-width="1"/>
    <rect x="${px + 21}" y="${py + 309}" width="${pw - 42}" height="34" rx="8" fill="${theme.accentBg}"/>
    ${claudeIcon(px + 32, py + 319, 14, theme.claude)}
    ${tx(px + 51, py + 330, 'Claude Code', { size: 11.5, weight: 600, fill: theme.text })}
    ${tx(px + 132, py + 330, '● Running · 1m 24s', { size: 10.5, weight: 500, fill: theme.accent, font: MONO })}
    <rect x="${px + pw - 78}" y="${py + 316}" width="48" height="20" rx="5" fill="${theme.canvas}" stroke="${theme.borderControl}" stroke-opacity="0.16" stroke-width="0.7"/>
    ${tx(px + pw - 54, py + 329.5, 'Stop', { size: 10.5, weight: 500, fill: theme.dangerText, anchor: 'middle' })}

    <!-- Reused Conversation Turn Items inside Run -->
    ${icon(px + 32, py + 354, 12, theme.textMuted, 'chevRight', 1.8)}
    ${tx(px + 48, py + 364, 'Thought for 6s', { size: 11, fill: theme.textMuted })}
    ${icon(px + 32, py + 378, 12, theme.successText, 'checkCircle', 1.9)}
    ${tx(px + 48, py + 388, 'Read  daemon/internal/modules/issue/module.go', { size: 11, fill: theme.textSecondary, font: MONO })}
    ${icon(px + 32, py + 402, 12, theme.successText, 'checkCircle', 1.9)}
    ${tx(px + 48, py + 412, 'Edit  daemon/cmd/daemon/wire.go  (+12 -18)', { size: 11, fill: theme.textSecondary, font: MONO })}
    ${icon(px + 32, py + 426, 12, theme.accent, 'loader', 2)}
    ${tx(px + 48, py + 436, 'Bash  go test -race ./daemon/internal/modules/issue/...', { size: 11, fill: theme.text, font: MONO })}
    <line x1="${px + 32}" y1="${py + 454}" x2="${px + pw - 32}" y2="${py + 454}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${tx(px + 32, py + 474, 'Merged project tables and Connect service into modules/issue.', { size: 11.5, fill: theme.text })}
    ${tx(px + 32, py + 492, 'Running race tests now to verify projects stream replay…', { size: 11.5, fill: theme.text })}
    <rect x="${px + 32}" y="${py + 510}" width="134" height="28" rx="6" fill="${theme.surfaceMuted}"/>
    ${tx(px + 99, py + 528, 'Open full transcript ↗', { size: 10.5, weight: 500, fill: theme.textSecondary, anchor: 'middle' })}

    <!-- Sticky Bottom Comment Composer -->
    <rect x="${px + 20}" y="${py + ph - 98}" width="${pw - 40}" height="82" rx="10" fill="${theme.composerTray}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.8"/>
    <rect x="${px + 24}" y="${py + ph - 94}" width="${pw - 48}" height="46" rx="7" fill="${theme.composerInner}"/>
    ${tx(px + 34, py + ph - 72, 'Reply or @mention Claude Code to steer next turn…', { size: 11.5, fill: theme.textMuted })}
    ${icon(px + 34, py + ph - 38, 13, theme.textMuted, 'paperclip', 1.75)}
    ${icon(px + 58, py + ph - 38, 13, theme.textMuted, 'folder', 1.75)}
    <rect x="${px + pw - 108}" y="${py + ph - 43}" width="80" height="22" rx="6" fill="${theme.actionFill}"/>
    ${tx(px + pw - 68, py + ph - 28.5, 'Comment ⌘↵', { size: 10.5, weight: 500, fill: theme.actionText, anchor: 'middle' })}
  </g>`;
}

function renderIssueDetailBody(sx, sy, sw, sh, theme) {
  const headerH = 40;
  const sideW = 304;
  const mainW = sw - sideW;
  const colW = 720;
  const cx = sx + Math.round((mainW - colW) / 2);
  const sideX = sx + mainW;
  const cy0 = sy + headerH;

  // Top Header
  const headerSvg = `
    ${icon(sx + 16, sy + 13, 14, theme.textMuted, 'arrowLeft', 1.8)}
    ${tx(sx + 36, sy + 24.5, 'Tasks', { size: 12.5, fill: theme.textMuted })}
    ${tx(sx + 74, sy + 24.5, '/', { size: 12.5, fill: theme.textMuted, opacity: 0.5 })}
    <rect x="${sx + 84}" y="${sy + 11}" width="18" height="18" rx="4" fill="${theme.badgeTones[0].fill}"/>
    ${tx(sx + 93, sy + 23.5, 'BA', { size: 8.5, weight: 700, fill: theme.badgeTones[0].text, anchor: 'middle' })}
    ${tx(sx + 108, sy + 24.5, 'Core Engine', { size: 12.5, fill: theme.textSecondary })}
    ${tx(sx + 186, sy + 24.5, '/', { size: 12.5, fill: theme.textMuted, opacity: 0.5 })}
    ${tx(sx + 198, sy + 24.5, 'BAT-142', { size: 12.5, weight: 600, fill: theme.text, font: MONO })}
    <!-- Right Header Controls -->
    <rect x="${sx + sw - 332}" y="${sy + 8}" width="184" height="24" rx="12" fill="${theme.accentBg}" stroke="${theme.accent}" stroke-opacity="0.3" stroke-width="0.8"/>
    ${claudeIcon(sx + sw - 324, sy + 13.5, 13, theme.claude)}
    ${tx(sx + sw - 306, sy + 23.5, 'Running 1m 24s', { size: 11, weight: 500, fill: theme.accent, font: MONO })}
    <line x1="${sx + sw - 196}" y1="${sy + 13}" x2="${sx + sw - 196}" y2="${sy + 27}" stroke="${theme.accent}" stroke-opacity="0.3"/>
    ${tx(sx + sw - 186, sy + 23.5, 'Stop', { size: 11, weight: 600, fill: theme.dangerText })}
    <rect x="${sx + sw - 138}" y="${sy + 8}" width="58" height="24" rx="6" fill="${theme.surfaceMuted}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.7"/>
    ${tx(sx + sw - 109, sy + 23.5, 'Rerun', { size: 11.5, weight: 500, fill: theme.textSecondary, anchor: 'middle' })}
    ${icon(sx + sw - 68, sy + 13, 14, theme.textMuted, 'link', 1.75)}
    ${icon(sx + sw - 44, sy + 13, 14, theme.text, 'sidebarRight', 1.75)}
    ${icon(sx + sw - 22, sy + 13, 14, theme.textMuted, 'ellipsis', 1.8)}
    <line x1="${sx}" y1="${cy0}" x2="${sx + sw}" y2="${cy0}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>`;

  // Left Reading Column
  const leftSvg = `
    ${tx(cx, cy0 + 36, 'Consolidate project module into issue daemon service', { size: 19, weight: 600, fill: theme.text })}
    ${tx(cx, cy0 + 60, 'Embed daemon/internal/modules/project inside modules/issue as a sub-domain while preserving', { size: 12.5, fill: theme.textSecondary })}
    ${tx(cx, cy0 + 78, '208xxx status codes, project.proto RPCs, and the projects WebSocket topic.', { size: 12.5, fill: theme.textSecondary })}
    <!-- Attachment Chips -->
    ${pill(cx, cy0 + 90, 'task-board-daemon-design.md', { h: 22, bg: theme.surfaceMuted, textColor: theme.textSecondary, borderColor: theme.borderControl, borderOp: '0.1', size: 10.5, font: MONO }).svg}
    ${pill(cx + 216, cy0 + 90, 'daemon/internal/modules/issue/module.go', { h: 22, bg: theme.surfaceMuted, textColor: theme.textSecondary, borderColor: theme.borderControl, borderOp: '0.1', size: 10.5, font: MONO }).svg}

    <!-- Sub-issues -->
    <line x1="${cx}" y1="${cy0 + 124}" x2="${cx + colW}" y2="${cy0 + 124}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${tx(cx, cy0 + 144, 'Sub-issues', { size: 12, weight: 600, fill: theme.text })}
    ${tx(cx + 76, cy0 + 144, '2 / 3 completed', { size: 11, fill: theme.textMuted, font: MONO })}
    ${tx(cx + colW, cy0 + 144, '+ Add sub-issue', { size: 11, weight: 500, fill: theme.accent, anchor: 'end' })}
    <rect x="${cx}" y="${cy0 + 154}" width="${colW}" height="82" rx="8" fill="${theme.surfaceMuted}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="0.7"/>
    ${statusDotIcon(cx + 12, cy0 + 163, 'done', theme)}
    ${tx(cx + 30, cy0 + 173, 'BAT-142.1', { size: 10.5, fill: theme.textMuted, font: MONO })}
    ${tx(cx + 98, cy0 + 173, 'Merge project & project_resource tables into issue sqlc queries', { size: 11.5, fill: theme.textMuted })}
    <line x1="${cx + 10}" y1="${cy0 + 182}" x2="${cx + colW - 10}" y2="${cy0 + 182}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${statusDotIcon(cx + 12, cy0 + 190, 'in_progress', theme)}
    ${tx(cx + 30, cy0 + 200, 'BAT-142.2', { size: 10.5, fill: theme.textMuted, font: MONO })}
    ${tx(cx + 98, cy0 + 200, 'Update Wire providers & remove standalone modules/project', { size: 11.5, weight: 500, fill: theme.text })}
    ${claudeIcon(cx + colW - 26, cy0 + 190, 13, theme.claude)}
    <line x1="${cx + 10}" y1="${cy0 + 209}" x2="${cx + colW - 10}" y2="${cy0 + 209}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${statusDotIcon(cx + 12, cy0 + 217, 'todo', theme)}
    ${tx(cx + 30, cy0 + 227, 'BAT-142.3', { size: 10.5, fill: theme.textMuted, font: MONO })}
    ${tx(cx + 98, cy0 + 227, 'Verify make check & task_board_test integration suite', { size: 11.5, fill: theme.textSecondary })}

    <!-- Activity & Comments -->
    ${tx(cx, cy0 + 258, 'Activity', { size: 12, weight: 600, fill: theme.text })}
    ${icon(cx + 58, cy0 + 249, 12, theme.textMuted, 'chevRight', 1.8)}
    ${tx(cx + 74, cy0 + 258, '3 activities · Chovy moved to In Progress · assigned Claude Code · 8m ago', { size: 11, fill: theme.textMuted })}

    <!-- User Comment -->
    <rect x="${cx}" y="${cy0 + 270}" width="${colW}" height="62" rx="8" fill="${theme.surfaceMuted}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="0.7"/>
    <circle cx="${cx + 18}" cy="${cy0 + 288}" r="8.5" fill="${theme.badgeTones[1].fill}"/>
    ${tx(cx + 18, cy0 + 291.5, 'C', { size: 9, weight: 700, fill: theme.badgeTones[1].text, anchor: 'middle' })}
    ${tx(cx + 33, cy0 + 292, 'Chovy', { size: 12, weight: 600, fill: theme.text })}
    ${tx(cx + 78, cy0 + 292, '6m ago', { size: 11, fill: theme.textMuted })}
    ${tx(cx + colW - 76, cy0 + 292, 'Resolve   Reply', { size: 10.5, fill: theme.textMuted, anchor: 'end' })}
    ${tx(cx + 33, cy0 + 314, 'Keep 208xxx error codes and the projects stream topic name intact for frontend compatibility.', { size: 12, fill: theme.textSecondary })}

    <!-- Inline Comment Run (Reused BatonAI Conversation Turn View) -->
    <rect x="${cx}" y="${cy0 + 342}" width="${colW}" height="278" rx="10" fill="${theme.canvas}" stroke="${theme.accent}" stroke-opacity="0.4" stroke-width="1"/>
    <rect x="${cx + 1}" y="${cy0 + 343}" width="${colW - 2}" height="34" rx="9" fill="${theme.accentBg}"/>
    ${claudeIcon(cx + 14, cy0 + 353, 14, theme.claude)}
    ${tx(cx + 34, cy0 + 364, 'Claude Code', { size: 12, weight: 600, fill: theme.text })}
    ${tx(cx + 114, cy0 + 364, '● Running · 1m 24s', { size: 11, weight: 500, fill: theme.accent, font: MONO })}
    ${pill(cx + 244, cy0 + 351, 'Triggered by comment', { h: 18, bg: theme.canvas, textColor: theme.textSecondary, size: 10 }).svg}
    ${tx(cx + colW - 14, cy0 + 364, 'Full transcript ↗', { size: 11, weight: 500, fill: theme.accent, anchor: 'end' })}

    <!-- Reused Turn Stream Elements -->
    ${icon(cx + 16, cy0 + 388, 12, theme.textMuted, 'chevRight', 1.8)}
    ${tx(cx + 32, cy0 + 398, 'Thought for 6s  ·  Verified project_repo.go queries and 208xxx error mapping', { size: 11, fill: theme.textMuted })}
    ${icon(cx + 16, cy0 + 412, 12, theme.successText, 'checkCircle', 1.9)}
    ${tx(cx + 32, cy0 + 422, 'Read   daemon/internal/modules/issue/module.go', { size: 11, fill: theme.textSecondary, font: MONO })}
    ${icon(cx + 16, cy0 + 434, 12, theme.successText, 'checkCircle', 1.9)}
    ${tx(cx + 32, cy0 + 444, 'Edit   daemon/cmd/daemon/wire.go   (+12 -18)', { size: 11, fill: theme.textSecondary, font: MONO })}
    ${icon(cx + 16, cy0 + 456, 12, theme.accent, 'loader', 2)}
    ${tx(cx + 32, cy0 + 466, 'Bash   go test -race ./daemon/internal/modules/issue/...', { size: 11, fill: theme.text, font: MONO })}
    <line x1="${cx + 16}" y1="${cy0 + 480}" x2="${cx + colW - 16}" y2="${cy0 + 480}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${tx(cx + 16, cy0 + 499, 'Consolidated project sub-domain into modules/issue and regenerated sqlc + wire.', { size: 12, fill: theme.text })}

    <!-- Inline Pending Interaction (Reused Question Card) -->
    <rect x="${cx + 16}" y="${cy0 + 514}" width="${colW - 32}" height="92" rx="8" fill="${theme.warningBg}" stroke="#f59e0b" stroke-opacity="0.4" stroke-width="0.9"/>
    ${icon(cx + 28, cy0 + 526, 14, theme.warningText, 'alertCircle', 2)}
    ${tx(cx + 48, cy0 + 537, 'Waiting for your answer · Claude Code', { size: 11.5, weight: 600, fill: theme.warningText })}
    ${tx(cx + 28, cy0 + 557, 'Keep WebSocket stream topic as "projects" or namespace under "issue.projects"?', { size: 12, fill: theme.text })}
    <rect x="${cx + 28}" y="${cy0 + 569}" width="132" height="26" rx="6" fill="${theme.actionFill}"/>
    ${tx(cx + 94, cy0 + 586, "Keep 'projects'", { size: 11, weight: 500, fill: theme.actionText, anchor: 'middle' })}
    <rect x="${cx + 168}" y="${cy0 + 569}" width="144" height="26" rx="6" fill="${theme.canvas}" stroke="${theme.borderControl}" stroke-opacity="0.2" stroke-width="0.8"/>
    ${tx(cx + 240, cy0 + 586, "Use 'issue.projects'", { size: 11, weight: 500, fill: theme.text, anchor: 'middle' })}

    <!-- Sticky Bottom Comment Composer -->
    <rect x="${cx}" y="${cy0 + sh - headerH - 96}" width="${colW}" height="82" rx="12" fill="${theme.composerTray}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.8"/>
    <rect x="${cx + 4}" y="${cy0 + sh - headerH - 92}" width="${colW - 8}" height="44" rx="9" fill="${theme.composerInner}"/>
    ${tx(cx + 16, cy0 + sh - headerH - 68, 'Write a comment… (@mention or attach files/paths to guide the agent)', { size: 12, fill: theme.textMuted })}
    ${icon(cx + 16, cy0 + sh - headerH - 37, 13, theme.textMuted, 'paperclip', 1.75)}
    ${icon(cx + 40, cy0 + sh - headerH - 37, 13, theme.textMuted, 'folder', 1.75)}
    ${tx(cx + 64, cy0 + sh - headerH - 26, 'Comment triggers follow-up turn on Claude Code', { size: 10.5, fill: theme.textMuted })}
    <rect x="${cx + colW - 96}" y="${cy0 + sh - headerH - 42}" width="86" height="24" rx="6" fill="${theme.actionFill}"/>
    ${tx(cx + colW - 53, cy0 + sh - headerH - 26.5, 'Comment ⌘↵', { size: 11, weight: 500, fill: theme.actionText, anchor: 'middle' })}`;

  // Right Sidebar (Properties + Worktree Card without DiffViewer + Execution Log)
  const propRows = [
    ['Status', 'In Progress', theme.warningText, '#f59e0b'],
    ['Priority', 'Urgent', theme.dangerText, theme.dangerText],
    ['Assignee', 'Claude Code', theme.text, theme.claude],
    ['Project', 'Core Engine', theme.badgeTones[0].text, theme.accent],
    ['Labels', 'Backend, Daemon', theme.textSecondary, '#10b981'],
    ['Due date', 'Nov 30, 2026', theme.textSecondary, null],
  ];
  const propsSvg = propRows
    .map(([k, v, color, dot], i) => {
      const ry = cy0 + 42 + i * 26;
      return `${tx(sideX + 18, ry, k, { size: 11.5, fill: theme.textMuted })}
        ${dot ? `<circle cx="${sideX + 104}" cy="${ry - 3.5}" r="3.2" fill="${dot}"/>` : ''}
        ${tx(sideX + (dot ? 114 : 100), ry, v, { size: 11.5, weight: 500, fill: color })}`;
    })
    .join('\n');

  const wtY = cy0 + 210;
  const logY = cy0 + 382;
  const sidebarSvg = `
    <line x1="${sideX}" y1="${cy0}" x2="${sideX}" y2="${sy + sh}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    <rect x="${sideX + 0.5}" y="${cy0}" width="${sideW - 0.5}" height="${sh - headerH}" fill="${theme.sidebar}"/>
    ${tx(sideX + 18, cy0 + 22, 'Properties', { size: 11.5, weight: 600, fill: theme.textSecondary })}
    ${propsSvg}

    <!-- Worktree Card (Phase 1: No DiffViewer) -->
    <line x1="${sideX + 16}" y1="${wtY - 12}" x2="${sideX + sideW - 16}" y2="${wtY - 12}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${tx(sideX + 18, wtY + 6, 'Worktree', { size: 11.5, weight: 600, fill: theme.textSecondary })}
    ${pill(sideX + sideW - 102, wtY - 8, 'Git Worktree', { h: 19, bg: theme.successBg, textColor: theme.successText, size: 10 }).svg}
    <rect x="${sideX + 16}" y="${wtY + 18}" width="${sideW - 32}" height="134" rx="8" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.8"/>
    ${icon(sideX + 26, wtY + 30, 12, theme.accent, 'gitBranch', 1.9)}
    ${tx(sideX + 43, wtY + 40, 'baton/issue-142', { size: 11.5, weight: 600, fill: theme.text, font: MONO })}
    ${icon(sideX + sideW - 38, wtY + 30, 12, theme.textMuted, 'copy', 1.75)}
    ${tx(sideX + 26, wtY + 62, '~/.batonai/worktrees/issue-142', { size: 10.5, fill: theme.textMuted, font: MONO })}
    <rect x="${sideX + 26}" y="${wtY + 74}" width="${sideW - 52}" height="24" rx="6" fill="${theme.surfaceMuted}"/>
    <circle cx="${sideX + 38}" cy="${wtY + 86}" r="3.2" fill="#f59e0b"/>
    ${tx(sideX + 47, wtY + 90, 'Active · 2 dirty files', { size: 10.5, weight: 500, fill: theme.textSecondary })}
    ${tx(sideX + sideW - 34, wtY + 90, 'Open', { size: 10.5, weight: 500, fill: theme.accent, anchor: 'end' })}
    <line x1="${sideX + 26}" y1="${wtY + 110}" x2="${sideX + sideW - 26}" y2="${wtY + 110}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${icon(sideX + 28, wtY + 122, 12, theme.dangerText, 'trash', 1.75)}
    ${tx(sideX + 46, wtY + 132, 'Remove worktree', { size: 11, weight: 500, fill: theme.dangerText })}
    ${tx(sideX + sideW - 26, wtY + 132, 'Phase 1 · No diff', { size: 9.5, fill: theme.textMuted, anchor: 'end' })}

    <!-- Execution Log -->
    <line x1="${sideX + 16}" y1="${logY - 12}" x2="${sideX + sideW - 16}" y2="${logY - 12}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${tx(sideX + 18, logY + 6, 'Execution Log', { size: 11.5, weight: 600, fill: theme.textSecondary })}
    ${tx(sideX + sideW - 18, logY + 6, '3 runs', { size: 10.5, fill: theme.textMuted, font: MONO, anchor: 'end' })}

    <!-- Run #3 (Active) -->
    <rect x="${sideX + 16}" y="${logY + 18}" width="${sideW - 32}" height="60" rx="8" fill="${theme.accentBg}" stroke="${theme.accent}" stroke-opacity="0.45" stroke-width="0.9"/>
    ${icon(sideX + 26, logY + 29, 12, theme.accent, 'loader', 2)}
    ${tx(sideX + 43, logY + 39, 'Run #3 · Running', { size: 11.5, weight: 600, fill: theme.text })}
    ${tx(sideX + sideW - 26, logY + 39, '1m 24s', { size: 10.5, fill: theme.accent, font: MONO, anchor: 'end' })}
    ${tx(sideX + 26, logY + 58, 'Comment trigger · Claude Code', { size: 10.5, fill: theme.textSecondary })}

    <!-- Run #2 (Completed) -->
    <rect x="${sideX + 16}" y="${logY + 86}" width="${sideW - 32}" height="62" rx="8" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.7"/>
    ${icon(sideX + 26, logY + 97, 12, theme.successText, 'checkCircle', 1.9)}
    ${tx(sideX + 43, logY + 107, 'Run #2 · Completed', { size: 11.5, weight: 500, fill: theme.text })}
    ${tx(sideX + sideW - 26, logY + 107, '2m 10s', { size: 10.5, fill: theme.textMuted, font: MONO, anchor: 'end' })}
    ${tx(sideX + 26, logY + 125, 'Assign trigger · Migrated sqlc queries', { size: 10.5, fill: theme.textMuted })}

    <!-- Run #1 (Failed) -->
    <rect x="${sideX + 16}" y="${logY + 156}" width="${sideW - 32}" height="62" rx="8" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.7"/>
    ${icon(sideX + 26, logY + 167, 12, theme.dangerText, 'alertCircle', 1.9)}
    ${tx(sideX + 43, logY + 177, 'Run #1 · Failed', { size: 11.5, weight: 500, fill: theme.text })}
    ${tx(sideX + sideW - 26, logY + 177, '18s', { size: 10.5, fill: theme.textMuted, font: MONO, anchor: 'end' })}
    ${tx(sideX + 26, logY + 195, 'Manual trigger · Dirty worktree branch', { size: 10.5, fill: theme.dangerText })}

    <!-- Rerun actions -->
    <rect x="${sideX + 16}" y="${logY + 230}" width="130" height="28" rx="6" fill="${theme.canvas}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.8"/>
    ${tx(sideX + 81, logY + 248, 'Rerun (Resume)', { size: 11, weight: 500, fill: theme.text, anchor: 'middle' })}
    <rect x="${sideX + 154}" y="${logY + 230}" width="134" height="28" rx="6" fill="${theme.canvas}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.8"/>
    ${tx(sideX + 221, logY + 248, 'Fresh Session', { size: 11, weight: 500, fill: theme.textSecondary, anchor: 'middle' })}`;

  return `${headerSvg}${leftSvg}${sidebarSvg}`;
}

function renderProjectsListBody(sx, sy, sw, sh, theme) {
  const headerH = 40;
  const toolbarH = 40;
  const tableY = sy + headerH + toolbarH;

  const rows = [
    {
      code: 'BA',
      tone: 0,
      title: 'Core Engine',
      desc: 'Go daemon, SQLite storage & worktree isolation',
      status: 'Active',
      statusColor: theme.successText,
      statusBg: theme.successBg,
      priority: 'high',
      lead: 'Chovy',
      leadKind: 'user',
      done: 12,
      total: 18,
      activeRuns: 2,
      dir: '~/Desktop/new-multica',
      mode: 'Worktree',
      modeBg: theme.successBg,
      modeText: theme.successText,
      updated: '4m ago',
    },
    {
      code: 'DT',
      tone: 2,
      title: 'Desktop App',
      desc: 'Electron shell, MobX stores & Kanban UI',
      status: 'Active',
      statusColor: theme.successText,
      statusBg: theme.successBg,
      priority: 'medium',
      lead: 'Claude Code',
      leadKind: 'claude',
      done: 7,
      total: 11,
      activeRuns: 1,
      dir: '~/Desktop/baton-desktop',
      mode: 'Worktree',
      modeBg: theme.successBg,
      modeText: theme.successText,
      updated: '22m ago',
    },
    {
      code: 'DC',
      tone: 4,
      title: 'Docs & Specs',
      desc: 'Architecture RFCs, UI design boards & release notes',
      status: 'Planned',
      statusColor: theme.accent,
      statusBg: theme.accentBg,
      priority: 'low',
      lead: 'Chovy',
      leadKind: 'user',
      done: 2,
      total: 6,
      activeRuns: 0,
      dir: '~/Documents/baton-specs',
      mode: 'In-place · Non-Git',
      modeBg: theme.warningBg,
      modeText: theme.warningText,
      updated: '2h ago',
    },
    {
      code: 'LG',
      tone: 3,
      title: 'Legacy CLI',
      desc: 'Maintenance tasks & migration scripts',
      status: 'Paused',
      statusColor: theme.warningText,
      statusBg: theme.warningBg,
      priority: 'none',
      lead: 'Unassigned',
      leadKind: 'none',
      done: 4,
      total: 4,
      activeRuns: 0,
      dir: 'No local directory bound',
      mode: '',
      updated: '3d ago',
    },
  ];

  const rowsSvg = rows
    .map((r, i) => {
      const ry = tableY + 38 + i * 64;
      const pct = Math.round((r.done / r.total) * 100);
      const barW = 92;
      const fillW = Math.round((barW * pct) / 100);
      const tone = theme.badgeTones[r.tone];

      let leadSvg = tx(sx + 548, ry + 35, 'Unassigned', { size: 11.5, fill: theme.textMuted });
      if (r.leadKind === 'user') {
        leadSvg = `<circle cx="${sx + 556}" cy="${ry + 31}" r="8" fill="${theme.badgeTones[1].fill}"/>
          ${tx(sx + 556, ry + 34.5, 'C', { size: 9, weight: 600, fill: theme.badgeTones[1].text, anchor: 'middle' })}
          ${tx(sx + 570, ry + 35, r.lead, { size: 11.5, fill: theme.text })}`;
      } else if (r.leadKind === 'claude') {
        leadSvg = `${claudeIcon(sx + 548, ry + 24, 14, theme.claude)}
          ${tx(sx + 568, ry + 35, r.lead, { size: 11.5, fill: theme.text })}`;
      }

      return `<g>
        <line x1="${sx}" y1="${ry}" x2="${sx + sw}" y2="${ry}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
        <rect x="${sx + 20}" y="${ry + 18}" width="28" height="28" rx="7" fill="${tone.fill}"/>
        ${tx(sx + 34, ry + 36, r.code, { size: 10.5, weight: 700, fill: tone.text, anchor: 'middle' })}
        ${tx(sx + 58, ry + 28, r.title, { size: 12.5, weight: 600, fill: theme.text })}
        ${tx(sx + 58, ry + 45, r.desc, { size: 11, fill: theme.textMuted })}

        ${pill(sx + 360, ry + 21, r.status, { h: 21, bg: r.statusBg, textColor: r.statusColor, dotColor: r.statusColor, size: 10.5 }).svg}
        ${priorityGlyph(sx + 462, ry + 25, r.priority, theme)}
        ${tx(sx + 480, ry + 35, r.priority === 'none' ? 'None' : r.priority[0].toUpperCase() + r.priority.slice(1), { size: 11.5, fill: theme.textSecondary })}
        ${leadSvg}

        <!-- Progress bar + active runs -->
        <rect x="${sx + 676}" y="${ry + 25}" width="${barW}" height="6" rx="3" fill="${theme.surfaceMuted}"/>
        <rect x="${sx + 676}" y="${ry + 25}" width="${fillW}" height="6" rx="3" fill="${theme.accent}"/>
        ${tx(sx + 776, ry + 32, `${r.done}/${r.total}`, { size: 11, fill: theme.textSecondary, font: MONO })}
        ${r.activeRuns > 0 ? tx(sx + 676, ry + 47, `● ${r.activeRuns} agent running`, { size: 10, fill: theme.accent }) : tx(sx + 676, ry + 47, 'Idle', { size: 10, fill: theme.textMuted })}

        <!-- Directory & Mode -->
        ${tx(sx + 840, ry + 28, r.dir, { size: 11, fill: r.mode ? theme.text : theme.textMuted, font: r.mode ? MONO : SANS })}
        ${r.mode ? pill(sx + 840, ry + 35, r.mode, { h: 18, bg: r.modeBg, textColor: r.modeText, size: 9.5 }).svg : ''}

        ${tx(sx + sw - 62, ry + 35, r.updated, { size: 11, fill: theme.textMuted, anchor: 'end', font: MONO })}
        ${icon(sx + sw - 34, ry + 25, 14, theme.textMuted, 'ellipsis', 1.8)}
      </g>`;
    })
    .join('\n');

  const archivedY = tableY + 38 + rows.length * 64 + 12;

  return `
    ${tx(sx + 18, sy + 24.5, 'Projects', { size: 14, weight: 600, fill: theme.text })}
    ${pill(sx + 84, sy + 10, '4 active', { h: 20, bg: theme.surfaceMuted, textColor: theme.textMuted, size: 10.5 }).svg}
    <rect x="${sx + sw - 122}" y="${sy + 7}" width="106" height="26" rx="6" fill="${theme.actionFill}"/>
    ${icon(sx + sw - 113, sy + 13.5, 13, theme.actionText, 'plus', 2)}
    ${tx(sx + sw - 96, sy + 24, 'New Project', { size: 11.5, weight: 500, fill: theme.actionText })}

    <line x1="${sx}" y1="${sy + headerH}" x2="${sx + sw}" y2="${sy + headerH}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    <rect x="${sx + 18}" y="${sy + headerH + 7}" width="240" height="26" rx="6" fill="${theme.surfaceMuted}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.7"/>
    ${icon(sx + 26, sy + headerH + 13.5, 13, theme.textMuted, 'search', 1.75)}
    ${tx(sx + 44, sy + headerH + 23.5, 'Search projects or directory path…', { size: 11.5, fill: theme.textMuted })}
    ${pill(sx + 268, sy + headerH + 9, 'Status: All ▾', { h: 22, bg: theme.canvas, textColor: theme.textSecondary, borderColor: theme.borderControl, borderOp: '0.14', size: 11 }).svg}
    ${pill(sx + 362, sy + headerH + 9, 'Show archived (1)', { h: 22, bg: theme.surfaceMuted, textColor: theme.textMuted, size: 10.5 }).svg}

    <line x1="${sx}" y1="${tableY}" x2="${sx + sw}" y2="${tableY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    <rect x="${sx}" y="${tableY + 0.5}" width="${sw}" height="36" fill="${theme.surfaceMuted}"/>
    ${tx(sx + 20, tableY + 22, 'Project', { size: 11, weight: 600, fill: theme.textMuted })}
    ${tx(sx + 360, tableY + 22, 'Status', { size: 11, weight: 600, fill: theme.textMuted })}
    ${tx(sx + 462, tableY + 22, 'Priority', { size: 11, weight: 600, fill: theme.textMuted })}
    ${tx(sx + 548, tableY + 22, 'Lead', { size: 11, weight: 600, fill: theme.textMuted })}
    ${tx(sx + 676, tableY + 22, 'Issues', { size: 11, weight: 600, fill: theme.textMuted })}
    ${tx(sx + 840, tableY + 22, 'Local Directory & Isolation', { size: 11, weight: 600, fill: theme.textMuted })}
    ${tx(sx + sw - 62, tableY + 22, 'Updated', { size: 11, weight: 600, fill: theme.textMuted, anchor: 'end' })}

    ${rowsSvg}
    <line x1="${sx}" y1="${archivedY - 12}" x2="${sx + sw}" y2="${archivedY - 12}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${icon(sx + 20, archivedY + 2, 12, theme.textMuted, 'chevRight', 1.8)}
    ${tx(sx + 36, archivedY + 12, 'Archived projects (1)', { size: 11.5, weight: 500, fill: theme.textMuted })}

    <!-- Architectural Note Banner inside Projects Canvas -->
    <rect x="${sx + 20}" y="${sy + sh - 78}" width="${sw - 40}" height="56" rx="10" fill="${theme.surfaceMuted}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="0.7"/>
    ${icon(sx + 34, sy + sh - 58, 16, theme.accent, 'folderOpen', 1.8)}
    ${tx(sx + 58, sy + sh - 52, 'Project = Issue Category & Local Directory Isolation Scope', { size: 12, weight: 600, fill: theme.text })}
    ${tx(sx + 58, sy + sh - 34, 'Clicking any project opens its scoped Kanban board + right sidebar with Git Worktree / In-place directory resource binding.', { size: 11, fill: theme.textMuted })}`;
}

function renderProjectDetailBody(sx, sy, sw, sh, theme) {
  const sideW = 336;
  const leftW = sw - sideW;
  const sideX = sx + leftW;

  const leftBoard = renderKanbanBoardBody(sx, sy, leftW, sh, theme, {
    showBatchBar: false,
    scopedProject: 'Core Engine',
    maxCols: 3,
  });

  const py0 = sy + 40;
  const resY = py0 + 236;

  const sidebar = `
    <line x1="${sideX}" y1="${sy}" x2="${sideX}" y2="${sy + sh}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    <rect x="${sideX + 0.5}" y="${sy}" width="${sideW - 0.5}" height="${sh}" fill="${theme.sidebar}"/>
    <!-- Sidebar Header -->
    ${tx(sideX + 18, sy + 24.5, 'Project Details', { size: 12, weight: 600, fill: theme.textSecondary })}
    ${icon(sideX + sideW - 30, sy + 13, 14, theme.textMuted, 'sidebarRight', 1.75)}
    <line x1="${sideX}" y1="${py0}" x2="${sideX + sideW}" y2="${py0}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>

    <!-- Identity & Properties -->
    <rect x="${sideX + 18}" y="${py0 + 16}" width="32" height="32" rx="8" fill="${theme.badgeTones[0].fill}"/>
    ${tx(sideX + 34, py0 + 36.5, 'BA', { size: 12, weight: 700, fill: theme.badgeTones[0].text, anchor: 'middle' })}
    ${tx(sideX + 60, py0 + 30, 'Core Engine', { size: 15, weight: 600, fill: theme.text })}
    ${tx(sideX + 60, py0 + 46, '12 / 18 issues done · 2 running', { size: 10.5, fill: theme.textMuted, font: MONO })}

    <rect x="${sideX + 18}" y="${py0 + 60}" width="${sideW - 36}" height="6" rx="3" fill="${theme.canvas}"/>
    <rect x="${sideX + 18}" y="${py0 + 60}" width="${Math.round((sideW - 36) * 0.67)}" height="6" rx="3" fill="${theme.accent}"/>

    ${tx(sideX + 18, py0 + 88, 'Status', { size: 11, fill: theme.textMuted })}
    ${pill(sideX + 100, py0 + 75, 'Active', { h: 19, bg: theme.successBg, textColor: theme.successText, dotColor: theme.successText, size: 10 }).svg}
    ${tx(sideX + 18, py0 + 114, 'Priority', { size: 11, fill: theme.textMuted })}
    ${priorityGlyph(sideX + 100, py0 + 104, 'high', theme)}
    ${tx(sideX + 118, py0 + 114, 'High', { size: 11.5, weight: 500, fill: theme.text })}
    ${tx(sideX + 18, py0 + 140, 'Lead', { size: 11, fill: theme.textMuted })}
    ${tx(sideX + 100, py0 + 140, 'Chovy', { size: 11.5, weight: 500, fill: theme.text })}
    ${tx(sideX + 18, py0 + 166, 'Target', { size: 11, fill: theme.textMuted })}
    ${tx(sideX + 100, py0 + 166, 'Nov 20 → Dec 15', { size: 11, fill: theme.textSecondary, font: MONO })}

    ${tx(sideX + 18, py0 + 194, 'Daemon backend, SQLite task persistence, and', { size: 11.5, fill: theme.textSecondary })}
    ${tx(sideX + 18, py0 + 210, 'isolated Git worktree execution.', { size: 11.5, fill: theme.textSecondary })}

    <!-- Resources: Local Directories -->
    <line x1="${sideX + 16}" y1="${resY - 12}" x2="${sideX + sideW - 16}" y2="${resY - 12}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${tx(sideX + 18, resY + 6, 'Local Directories', { size: 12, weight: 600, fill: theme.text })}
    ${tx(sideX + sideW - 18, resY + 6, '2 bound', { size: 10.5, fill: theme.textMuted, font: MONO, anchor: 'end' })}

    <!-- Resource 1: Git Repo (Worktree) -->
    <rect x="${sideX + 16}" y="${resY + 18}" width="${sideW - 32}" height="96" rx="8" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.8"/>
    ${icon(sideX + 26, resY + 29, 13, theme.accent, 'gitBranch', 1.85)}
    ${tx(sideX + 44, resY + 39, 'main-repo', { size: 11.5, weight: 600, fill: theme.text })}
    ${pill(sideX + 114, resY + 26, 'Git · HEAD ready', { h: 18, bg: theme.successBg, textColor: theme.successText, size: 9.5 }).svg}
    ${icon(sideX + sideW - 36, resY + 29, 12, theme.textMuted, 'trash', 1.7)}
    ${tx(sideX + 26, resY + 58, '~/Desktop/new-multica', { size: 10.5, fill: theme.textMuted, font: MONO })}
    <!-- Execution Mode Switcher -->
    <rect x="${sideX + 26}" y="${resY + 72}" width="${sideW - 52}" height="28" rx="6" fill="${theme.surfaceMuted}"/>
    <rect x="${sideX + 29}" y="${resY + 75}" width="${Math.round((sideW - 58) / 2)}" height="22" rx="5" fill="${theme.canvas}" stroke="${theme.borderControl}" stroke-opacity="0.14" stroke-width="0.6"/>
    ${tx(sideX + 29 + Math.round((sideW - 58) / 4), resY + 89.5, 'Worktree (Default)', { size: 10.5, weight: 600, fill: theme.text, anchor: 'middle' })}
    ${tx(sideX + 29 + Math.round(((sideW - 58) * 3) / 4), resY + 89.5, 'In-place', { size: 10.5, fill: theme.textMuted, anchor: 'middle' })}

    <!-- Resource 2: Non-Git Directory (In-place fallback) -->
    <rect x="${sideX + 16}" y="${resY + 124}" width="${sideW - 32}" height="94" rx="8" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.8"/>
    ${icon(sideX + 26, resY + 135, 13, theme.warningText, 'folderOpen', 1.85)}
    ${tx(sideX + 44, resY + 145, 'product-notes', { size: 11.5, weight: 600, fill: theme.text })}
    ${pill(sideX + 138, resY + 132, 'Non-Git', { h: 18, bg: theme.warningBg, textColor: theme.warningText, size: 9.5 }).svg}
    ${icon(sideX + sideW - 36, resY + 135, 12, theme.textMuted, 'trash', 1.7)}
    ${tx(sideX + 26, resY + 164, '~/Documents/baton-notes', { size: 10.5, fill: theme.textMuted, font: MONO })}
    ${tx(sideX + 26, resY + 186, 'Runs execute in-place (Worktree unavailable)', { size: 10, fill: theme.warningText })}
    ${pill(sideX + 26, resY + 194, 'Mode: In-place', { h: 18, bg: theme.surfaceMuted, textColor: theme.textSecondary, size: 9.5 }).svg}

    <!-- Bind New Local Directory + Live Probe -->
    <rect x="${sideX + 16}" y="${resY + 230}" width="${sideW - 32}" height="154" rx="9" fill="${theme.canvas}" stroke="${theme.accent}" stroke-opacity="0.4" stroke-width="0.9"/>
    ${tx(sideX + 26, resY + 250, 'Bind local directory', { size: 11.5, weight: 600, fill: theme.text })}
    <rect x="${sideX + 26}" y="${resY + 260}" width="${sideW - 110}" height="28" rx="6" fill="${theme.surfaceMuted}" stroke="${theme.borderControl}" stroke-opacity="0.14" stroke-width="0.7"/>
    ${tx(sideX + 34, resY + 278, '~/workspace/baton-sdk', { size: 10.5, fill: theme.text, font: MONO })}
    <rect x="${sideX + sideW - 78}" y="${resY + 260}" width="52" height="28" rx="6" fill="${theme.surfaceMuted}" stroke="${theme.borderControl}" stroke-opacity="0.14" stroke-width="0.7"/>
    ${tx(sideX + sideW - 52, resY + 278, 'Browse', { size: 10.5, weight: 500, fill: theme.textSecondary, anchor: 'middle' })}

    <!-- Live Directory Probe Output -->
    <rect x="${sideX + 26}" y="${resY + 296}" width="${sideW - 52}" height="40" rx="6" fill="${theme.successBg}"/>
    ${icon(sideX + 34, resY + 305, 12, theme.successText, 'checkCircle', 1.9)}
    ${tx(sideX + 51, resY + 315, 'Git repository detected · HEAD ready', { size: 10.5, weight: 600, fill: theme.successText })}
    ${tx(sideX + 51, resY + 329, 'Recommended isolation: Git Worktree', { size: 10, fill: theme.successText })}

    <rect x="${sideX + 26}" y="${resY + 346}" width="${sideW - 52}" height="28" rx="6" fill="${theme.actionFill}"/>
    ${tx(sideX + sideW / 2, resY + 364, 'Add Directory Resource', { size: 11, weight: 500, fill: theme.actionText, anchor: 'middle' })}`;

  return `${leftBoard}${sidebar}`;
}

const ARTBOARDS = [
  {
    id: '01_Tasks_Kanban',
    title:
      '01 · /tasks — Kanban Board (Phase 1 Board View Only · Multica 1:1 Cards · Multi-Select Batch Bar)',
    activeRail: 'tasks',
    tabs: [
      { title: 'Conversations', icon: 'chat', active: false },
      { title: 'Tasks', icon: 'tasks', active: true },
    ],
    renderBody: (sx, sy, sw, sh, theme) =>
      renderKanbanBoardBody(sx, sy, sw, sh, theme, { showBatchBar: true }),
  },
  {
    id: '02_Tasks_Peek',
    title:
      '02 · /tasks — Card Peek Floating Drawer (520px · Header/Toolbar Usable · K/J Step · Inline Live Run)',
    activeRail: 'tasks',
    tabs: [
      { title: 'Conversations', icon: 'chat', active: false },
      { title: 'Tasks', icon: 'tasks', active: true },
    ],
    renderBody: (sx, sy, sw, sh, theme) =>
      `${renderKanbanBoardBody(sx, sy, sw, sh, theme, { showBatchBar: false, peekId: 'BAT-142' })}${renderPeekOverlay(sx, sy, sw, sh, theme)}`,
  },
  {
    id: '03_Issue_Detail',
    title:
      '03 · /tasks/:id — Full Issue Detail (Reused Live Transcript + Pending Question + Worktree Card w/o DiffViewer + Execution Log)',
    activeRail: 'tasks',
    tabs: [
      { title: 'Tasks', icon: 'tasks', active: false },
      { title: 'BAT-142 · Consolidate…', icon: 'tasks', active: true },
    ],
    renderBody: renderIssueDetailBody,
  },
  {
    id: '04_Projects_List',
    title:
      '04 · /projects — Project Categories Directory (Issue Progress Stats · Local Directory & Isolation Mode Badges)',
    activeRail: 'projects',
    tabs: [
      { title: 'Tasks', icon: 'tasks', active: false },
      { title: 'Projects', icon: 'folder', active: true },
    ],
    renderBody: renderProjectsListBody,
  },
  {
    id: '05_Project_Detail',
    title:
      '05 · /projects/:id — Scoped Kanban + Local Directory Resource Binding (Live Git Probe · Worktree vs Non-Git In-place)',
    activeRail: 'projects',
    tabs: [
      { title: 'Projects', icon: 'folder', active: false },
      { title: 'Core Engine', icon: 'folder', active: true },
    ],
    renderBody: renderProjectDetailBody,
  },
];

function buildSvg() {
  const W = 2624;
  const rowH = 870;
  const headerTop = 76;
  const H = headerTop + ARTBOARDS.length * rowH + 34;

  const defs = [];
  const rows = [];

  ARTBOARDS.forEach((board, idx) => {
    const ry = headerTop + idx * rowH;
    const lightWin = renderShell(LIGHT, {
      activeRail: board.activeRail,
      tabs: board.tabs,
      clipId: `clip_${board.id}_light`,
      bodySvg: (sx, sy, sw, sh) => board.renderBody(sx, sy, sw, sh, LIGHT),
    });
    const darkWin = renderShell(DARK, {
      activeRail: board.activeRail,
      tabs: board.tabs,
      clipId: `clip_${board.id}_dark`,
      bodySvg: (sx, sy, sw, sh) => board.renderBody(sx, sy, sw, sh, DARK),
    });
    defs.push(lightWin.clipDef, darkWin.clipDef);

    rows.push(`
    <g id="${board.id}">
      ${tx(20, ry + 20, board.title, { size: 13.5, weight: 600, fill: '#1e293b' })}
      ${tx(1292, ry + 20, 'LIGHT · 1280×820', { size: 10.5, weight: 600, fill: '#64748b', font: MONO, anchor: 'end' })}
      ${tx(2604, ry + 20, 'DARK · 1280×820', { size: 10.5, weight: 600, fill: '#64748b', font: MONO, anchor: 'end' })}
      <g transform="translate(16 ${ry + 32})">
        ${lightWin.svg}
      </g>
      <g transform="translate(1328 ${ry + 32})">
        ${darkWin.svg}
      </g>
    </g>`);
  });

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <title>BatonAI Task Board &amp; Projects 1:1 Interaction Design Board (v1)</title>
  <defs>
    <filter id="shadow-md-light" x="-25%" y="-25%" width="150%" height="150%"><feGaussianBlur stdDeviation="10"/></filter>
    <filter id="shadow-md-dark" x="-25%" y="-25%" width="150%" height="150%"><feGaussianBlur stdDeviation="12"/></filter>
    <filter id="shadow-lg-light" x="-25%" y="-25%" width="150%" height="150%"><feGaussianBlur stdDeviation="16"/></filter>
    <filter id="shadow-lg-dark" x="-25%" y="-25%" width="150%" height="150%"><feGaussianBlur stdDeviation="18"/></filter>
    ${defs.join('\n    ')}
  </defs>
  <rect x="0" y="0" width="${W}" height="${H}" fill="#e5e8ee"/>
  <g id="Board_Header">
    ${tx(20, 32, 'BatonAI · Task Board & Projects 1:1 Interaction Design Board (v1)', { size: 18, weight: 700, fill: '#0f172a' })}
    ${tx(20, 52, 'Multica 1:1 Layout & Flows  ·  BatonAI Light/Dark Visual Tokens  ·  Phase 1 Kanban Only  ·  Reused Live Conversation Transcript  ·  Worktree Card (No DiffViewer)', { size: 11.5, fill: '#475569' })}
  </g>
  ${rows.join('\n')}
</svg>
`;
}

const svg = buildSvg();
fs.writeFileSync(OUT_FILE, svg, 'utf8');
process.stdout.write(
  `Generated ${path.relative(REPO_ROOT, OUT_FILE)} (${(svg.length / 1024).toFixed(1)} KB)\n`,
);
