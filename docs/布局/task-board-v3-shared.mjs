import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { batonIcon, renderBatonIcon } from './baton-icons-svg.mjs';

export const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(SCRIPT_DIR, '../..');

export const WIN_W = 1440;
export const WIN_H = 900;
export const RAIL_W = 48;
export const TOP_H = 40;
export const SHEET_PAD = 6;
export const SHEET_X = RAIL_W;
export const SHEET_Y = TOP_H;
export const SHEET_W = WIN_W - RAIL_W - SHEET_PAD; // 1386
export const SHEET_H = WIN_H - TOP_H - SHEET_PAD; // 854
export const WORK_PANEL_W = 256;

export const CANVAS_PAD = 24;
export const COL_GAP = 16;
export const LIGHT_X = CANVAS_PAD;
export const DARK_X = CANVAS_PAD + WIN_W + COL_GAP; // 1480
export const CANVAS_W = CANVAS_PAD + WIN_W + COL_GAP + WIN_W + CANVAS_PAD; // 2944
export const ROW_START_Y = 128;
export const ROW_PITCH = 964;
export const ROW_COUNT = 5;
export const SPEC_Y = ROW_START_Y + ROW_COUNT * ROW_PITCH + 12; // 4960
export const SPEC_H = 324;
export const TOTAL_H = SPEC_Y + SPEC_H + 36; // 5320

export const SANS = 'Inter, -apple-system, BlinkMacSystemFont, Helvetica Neue, Arial, sans-serif';
export const MONO = 'SF Mono, Menlo, Monaco, monospace';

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

export const LIGHT = {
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
  kbdFill: '#f1f3f6',
  progressTrack: '#e5e9f0',
  bubbleBg: '#f3f6f9',
  codeBg: '#f8fafc',
  diffAdd: '#15803d',
  diffDel: '#c81e1e',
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

export const DARK = {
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
  kbdFill: '#232936',
  progressTrack: '#232937',
  bubbleBg: '#1a1f2a',
  codeBg: '#0e1117',
  diffAdd: '#6ee7b7',
  diffDel: '#fda4af',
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

export function esc(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function tx(x, y, content, opts = {}) {
  const {
    size = 13,
    fill = '#111418',
    weight = 400,
    font = SANS,
    anchor = 'start',
    opacity,
  } = opts;
  const op = opacity !== undefined ? ` fill-opacity="${opacity}"` : '';
  return `<text x="${x}" y="${y}" fill="${fill}"${op} font-family="${font}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}">${esc(content)}</text>`;
}

const BATON_ICON_MAP = {
  chat: 'MessageSquare',
  search: 'Search',
  inbox: 'Inbox',
  tasks: 'SquareKanban',
  listTodo: 'ListTodo',
  listFilter: 'ListFilter',
  circleUser: 'CircleUser',
  bellDot: 'BellDot',
  bot: 'Bot',
  skills: 'BookOpen',
  folder: 'Folder',
  folderPlus: 'FolderPlus',
  settings: 'Settings',
  sliders: 'SlidersHorizontal',
  sidebar: 'PanelLeft',
  sidebarRight: 'PanelRight',
  chevLeft: 'ChevronLeft',
  chevRight: 'ChevronRight',
  chevDown: 'ChevronDown',
  chevUp: 'ChevronUp',
  plus: 'Plus',
  x: 'X',
  ellipsis: 'Ellipsis',
  maximize: 'Maximize2',
  gitBranch: 'GitBranch',
  gitPr: 'GitPullRequest',
  copy: 'Copy',
  paperclip: 'Paperclip',
  check: 'Check',
  checkCircle: 'TaskCircleCheck',
  circleDashed: 'CircleDashed',
  circle: 'TaskCircle',
  loader: 'LoaderCircle',
  eye: 'TaskEye',
  trash: 'Trash',
  link: 'Link',
  arrowLeft: 'ArrowLeft',
  arrowUp: 'ArrowUp',
  pin: 'TaskPin',
  sparkle: 'Sparkle',
  fileText: 'FileText',
  atSign: 'AtSign',
  gitFork: 'GitFork',
  stop: 'Square',
  smilePlus: 'SmilePlus',
};

// Local 24x24 Lucide/Multica paths for icons not yet added to packages/ui/src/icons/sets/
const LOCAL_ICONS = {
  filter: '<polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>',
  tag: '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".8" fill="currentColor"/>',
  arrowLeftRight:
    '<path d="m16 3 4 4-4 4"/><path d="M20 7H4"/><path d="m8 21-4-4 4-4"/><path d="M4 17h16"/>',
  columns3:
    '<path d="M3 10 C3 6.5 3 5.05 4.02 4.02 C5.05 3 6.5 3 10 3 L14 3 C17.5 3 18.95 3 19.98 4.02 C21 5.05 21 6.5 21 10 L21 14 C21 17.5 21 18.95 19.98 19.98 C18.95 21 17.5 21 14 21 L10 21 C6.5 21 5.05 21 4.02 19.98 C3 18.95 3 17.5 3 14 Z"/><path d="M9 3v18M15 3v18"/>',
  squarePen:
    '<path d="M11 3.25 L7.13 3.25 C5.19 3.25 4.39 3.25 3.82 3.82 C3.25 4.39 3.25 5.19 3.25 7.13 L3.25 13.75 C3.25 17.25 3.25 18.7 4.27 19.73 C5.3 20.75 6.75 20.75 10.25 20.75 L16.88 20.75 C18.81 20.75 19.61 20.75 20.18 20.18 C20.75 19.61 20.75 18.81 20.75 16.88 L20.75 13"/><path d="M17.9 3.6a2.05 2.05 0 0 1 2.9 2.9l-7.35 7.35-3.7.85.85-3.7Z"/>',
};

export function icon(x, y, size, color, name, strokeWidth, opacity, weight = 'regular') {
  const batonName = BATON_ICON_MAP[name];
  if (batonName) {
    return renderBatonIcon(
      x,
      y,
      size,
      color,
      batonIcon(batonName, { weight, strokeWidth }),
      opacity,
    );
  }
  const inner = LOCAL_ICONS[name];
  if (!inner) {
    throw new Error(`Unknown icon: ${name}`);
  }
  const scale = size / 24;
  const op = opacity !== undefined ? ` opacity="${opacity}"` : '';
  return `<g transform="translate(${x} ${y}) scale(${scale.toFixed(4)})" fill="none" stroke="${color}" color="${color}" stroke-width="${strokeWidth ?? 1.85}" stroke-linecap="round" stroke-linejoin="round"${op}>${inner}</g>`;
}

export function claudeIcon(x, y, size, fill = '#D97757') {
  const scale = size / 24;
  return `<g transform="translate(${x} ${y}) scale(${scale.toFixed(5)})"><path fill="${fill}" d="${CLAUDE_PATH_D}"/></g>`;
}

export function openaiIcon(x, y, size, fill) {
  const scale = size / 358;
  return `<g transform="translate(${x} ${y}) scale(${scale.toFixed(5)}) translate(-179 -179)"><path fill="${fill}" d="${OPENAI_PATH_D}"/></g>`;
}

export function priorityGlyph(x, y, level, theme) {
  if (level === 'urgent') {
    const urgentFill = theme.slug === 'dark' ? '#dc2626' : theme.dangerText;
    return `<rect x="${x}" y="${y}" width="14" height="14" rx="3.5" fill="${urgentFill}"/>
      ${tx(x + 7, y + 11, '!', { size: 11, weight: 700, fill: '#ffffff', anchor: 'middle' })}`;
  }
  const activeBars = level === 'high' ? 3 : level === 'medium' ? 2 : level === 'low' ? 1 : 0;
  const activeColor = level === 'high' ? '#f59e0b' : theme.textSecondary;
  const heights = [5, 8.5, 12];
  return heights
    .map((h, i) => {
      const filled = i < activeBars;
      return `<rect x="${x + 1 + i * 4.6}" y="${y + 13 - h}" width="2.8" height="${h}" rx="1" fill="${filled ? activeColor : theme.textMuted}" fill-opacity="${filled ? '1' : '0.3'}"/>`;
    })
    .join('');
}

export function statusDotIcon(x, y, key, theme, size = 14) {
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

function sansCharUnit(ch) {
  if ('ijlI1.,:;|!·/ '.includes(ch)) {
    return 0.32;
  }
  if ('frt()-'.includes(ch)) {
    return 0.4;
  }
  if ('mwMW@%#&+×"'.includes(ch)) {
    return 0.84;
  }
  if (ch >= '0' && ch <= '9') {
    return 0.62;
  }
  if (ch >= 'A' && ch <= 'Z') {
    return 0.68;
  }
  return 0.54;
}

export function estTextW(text, size, font = SANS, weight = 400) {
  let units = 0;
  for (const ch of text) {
    units += font === MONO ? 0.61 : sansCharUnit(ch);
  }
  const weightBoost = weight >= 700 ? 1.09 : weight >= 600 ? 1.06 : weight >= 500 ? 1.03 : 1;
  return Math.ceil(units * size * weightBoost);
}

export function pill(x, y, text, opts = {}) {
  const {
    h = 22,
    px = 8,
    rx = 5,
    bg,
    bgOp,
    textColor,
    borderColor,
    borderOp = '0.1',
    size = 11.5,
    weight = 500,
    dotColor,
    leadingIcon,
    leadingIconSize = 14,
    leadingIconColor,
    trailingIcon,
    trailingIconSize = 12,
    trailingIconColor,
    font = SANS,
    minW = 0,
  } = opts;
  const textW = estTextW(text, size, font, weight);
  const dotW = dotColor ? 11 : 0;
  const leadW = leadingIcon ? leadingIconSize + 5 : 0;
  const trailW = trailingIcon ? trailingIconSize + 6 : 0;
  const estW = Math.max(minW, textW + px * 2 + dotW + leadW + trailW);
  const stroke = borderColor
    ? ` stroke="${borderColor}" stroke-opacity="${borderOp}" stroke-width="0.8"`
    : '';
  const fillOp = bgOp !== undefined ? ` fill-opacity="${bgOp}"` : '';

  const parts = [
    `<rect x="${x}" y="${y}" width="${estW}" height="${h}" rx="${Math.min(rx, h / 2)}" fill="${bg}"${fillOp}${stroke}/>`,
  ];
  let cursorX = x + px;
  if (dotColor) {
    parts.push(`<circle cx="${cursorX + 3.2}" cy="${y + h / 2}" r="3.2" fill="${dotColor}"/>`);
    cursorX += 11;
  }
  if (leadingIcon) {
    parts.push(
      icon(
        cursorX,
        y + (h - leadingIconSize) / 2,
        leadingIconSize,
        leadingIconColor ?? textColor,
        leadingIcon,
        1.8,
      ),
    );
    cursorX += leadingIconSize + 5;
  }
  parts.push(tx(cursorX, y + h / 2 + size * 0.34, text, { size, weight, fill: textColor, font }));
  if (trailingIcon) {
    parts.push(
      icon(
        x + estW - px - trailingIconSize,
        y + (h - trailingIconSize) / 2,
        trailingIconSize,
        trailingIconColor ?? textColor,
        trailingIcon,
        1.85,
      ),
    );
  }
  return {
    w: estW,
    svg: `<g>${parts.join('')}</g>`,
  };
}

export function batonBtn(x, y, label, theme, opts = {}) {
  const { variant = 'outline', size = 'xs', iconName, trailingIcon, minW = 0, px: padX } = opts;
  const h = size === 'sm' ? 30 : 28;
  const fontSize = size === 'sm' ? 12.5 : 12;
  const px = padX ?? (size === 'sm' ? 11 : 10);
  const iconSize = 14;
  const trailSize = 12;
  const leadSpace = iconName ? iconSize + 5 : 0;
  const trailSpace = trailingIcon ? trailSize + 5 : 0;
  const textW = estTextW(label, fontSize, SANS, 500);
  const w = Math.max(minW, textW + px * 2 + leadSpace + trailSpace + 2);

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

  const parts = [
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${fill}"${stroke}/>`,
  ];
  if (iconName || trailingIcon) {
    let curX = x + px;
    if (iconName) {
      parts.push(icon(curX, y + (h - iconSize) / 2, iconSize, textColor, iconName, 1.85));
      curX += iconSize + 5;
    }
    parts.push(
      tx(curX, y + h / 2 + fontSize * 0.34, label, {
        size: fontSize,
        weight: 500,
        fill: textColor,
      }),
    );
    if (trailingIcon) {
      parts.push(
        icon(
          x + w - px - trailSize,
          y + (h - trailSize) / 2,
          trailSize,
          theme.textMuted,
          trailingIcon,
          1.85,
        ),
      );
    }
  } else {
    parts.push(
      tx(x + w / 2, y + h / 2 + fontSize * 0.34, label, {
        size: fontSize,
        weight: 500,
        fill: textColor,
        anchor: 'middle',
      }),
    );
  }

  return {
    w,
    svg: `<g>${parts.join('')}</g>`,
  };
}

/**
 * Single-layer unified task comment composer (zero two-tone tray, zero focus outline).
 * Optionally shows Multica's live CommentTriggerChips bottom-left (e.g. "Add to current run v").
 */
export function renderCommentComposer(x, y, w, h, placeholder, theme, opts = {}) {
  const isDark = theme.slug === 'dark';
  const filter = isDark ? 'shadow-md-dark' : 'shadow-md-light';
  const shadowOp = isDark ? '0.32' : '0.075';
  const toolY = y + h - 38;
  const actionSize = 30;
  const actionX = x + w - 12 - actionSize;
  const actionY = toolY;

  let leftControls = `${icon(x + 16, toolY + 7, 16, theme.textMuted, 'paperclip', 1.8)}
    ${icon(x + 42, toolY + 7, 16, theme.textMuted, 'atSign', 1.8)}`;
  let rightUtility = '';

  if (opts.triggerChip) {
    const chipLabel = opts.triggerChip.label;
    const chipTextW = estTextW(chipLabel, 11.5, SANS, 500);
    const chipW = 8 + 13 + 6 + chipTextW + 7 + 12 + 7;
    const chipY = toolY + 3;
    leftControls = `
      <rect x="${x + 12}" y="${chipY}" width="${chipW}" height="24" rx="6" fill="${theme.accentBg}" stroke="${theme.accent}" stroke-opacity="0.28" stroke-width="0.8"/>
      ${claudeIcon(x + 20, chipY + 5.5, 13, theme.claude)}
      ${tx(x + 39, chipY + 15.8, chipLabel, { size: 11.5, weight: 500, fill: theme.accent })}
      ${icon(x + 12 + chipW - 19, chipY + 6, 12, theme.accent, 'chevDown', 1.85)}`;
    rightUtility = `
      ${icon(actionX - 54, toolY + 7, 16, theme.textMuted, 'paperclip', 1.8)}
      ${icon(actionX - 28, toolY + 7, 16, theme.textMuted, 'atSign', 1.8)}`;
  }

  const sendBtn = `<circle cx="${actionX + actionSize / 2}" cy="${actionY + actionSize / 2}" r="${actionSize / 2}" fill="${theme.actionFill}"/>
    ${icon(actionX + 7, actionY + 7, 16, theme.actionText, 'arrowUp', 2.2)}`;
  const sendMarkup = opts.hasDraft ? sendBtn : `<g opacity="0.4">${sendBtn}</g>`;

  return `<g>
    <rect x="${x}" y="${y + 4}" width="${w}" height="${h}" rx="15" fill="${theme.shadowColor}" fill-opacity="${shadowOp}" filter="url(#${filter})"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="15" fill="${theme.composerInner}" stroke="${theme.borderSubtle}" stroke-opacity="${isDark ? '0.11' : '0.1'}" stroke-width="0.75"/>
    ${tx(x + 16, y + 28, placeholder, { size: 14, fill: theme.textMuted, opacity: 0.78 })}
    ${leftControls}
    ${rightUtility}
    ${sendMarkup}
  </g>`;
}

/**
 * Task comment card where a user @mentions an agent to trigger an execution reply.
 * Mirrors Multica's CommentCard (author header + hover action bar + @mention chip + optional reaction pill).
 */
export function renderMentionComment(x, y, w, theme, cfg) {
  const {
    author = 'Chovy',
    time = '2m ago',
    mention = '@Claude Code',
    line1,
    line2,
    showHoverActions = true,
    reaction = null,
  } = cfg;
  const baseH = line2 ? 84 : 64;
  const h = reaction ? baseH + 22 : baseH;
  const mentionPill = pill(x + 12, y + 36, mention, {
    h: 21,
    px: 7,
    rx: 5,
    bg: theme.accentBg,
    textColor: theme.accent,
    size: 12,
    weight: 600,
  });

  const hoverBar = showHoverActions
    ? `
      <rect x="${x + w - 82}" y="${y + 9}" width="72" height="22" rx="6" fill="${theme.canvas}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.75"/>
      ${icon(x + w - 75, y + 13.5, 13, theme.textMuted, 'smilePlus', 1.75)}
      ${icon(x + w - 53, y + 13.5, 13, theme.textMuted, 'link', 1.75)}
      ${icon(x + w - 31, y + 13.5, 13, theme.textMuted, 'ellipsis', 1.75)}`
    : '';

  const reactY = line2 ? y + 79 : y + 59;
  const reactionSvg = reaction
    ? `<rect x="${x + 12}" y="${reactY}" width="42" height="20" rx="10" fill="${theme.accentBg}" stroke="${theme.accent}" stroke-opacity="0.3" stroke-width="0.75"/>
       ${tx(x + 33, reactY + 13.8, reaction, { size: 11.5, weight: 500, fill: theme.accent, anchor: 'middle' })}`
    : '';

  return {
    h,
    svg: `<g>
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.75"/>
      <circle cx="${x + 21}" cy="${y + 20}" r="9" fill="${theme.badgeTones[1].fill}"/>
      ${tx(x + 21, y + 23.8, author.slice(0, 1), { size: 11, weight: 600, fill: theme.badgeTones[1].text, anchor: 'middle' })}
      ${tx(x + 37, y + 24, author, { size: 13, weight: 600, fill: theme.text })}
      ${tx(x + 37 + estTextW(author, 13, SANS, 600) + 8, y + 24, time, { size: 12, fill: theme.textMuted })}
      ${hoverBar}
      ${mentionPill.svg}
      ${tx(x + 12 + mentionPill.w + 7, y + 50.5, line1, { size: 13.5, fill: theme.text })}
      ${line2 ? tx(x + 12, y + 71.5, line2, { size: 13.5, fill: theme.text }) : ''}
      ${reactionSvg}
    </g>`,
  };
}

/**
 * Borderless Agent Conversation reply stream reused verbatim when an agent responds inside a Task.
 */
export function renderAgentStreamTimeline(x, y, w, theme, cfg) {
  const {
    thoughtText,
    thoughtTime,
    readPath,
    editPath,
    editAdd,
    editDel,
    bashCmd,
    bashTimer,
    outLine1,
    outLine1Pass = true,
    outLine2,
  } = cfg;
  const rx = x + w;
  const padX = x + 14;
  const r1 = y + 12;
  const r2 = y + 40;
  const r3 = y + 68;
  const r4 = y + 96;
  const boxY = y + 112;
  const boxH = 54;

  const delW = estTextW(editDel, 12, MONO, 500);
  const addX = rx - 16 - delW - 8;
  const thoughtTextX = padX + 20 + estTextW('Thought', 13, SANS, 400) + 10;
  const readPathX = padX + 20 + estTextW('Read', 13, SANS, 400) + 10;

  return `<g>
    <line x1="${x + 1}" y1="${y + 4}" x2="${x + 1}" y2="${boxY + boxH}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderControlOp}" stroke-width="1"/>

    ${icon(padX, r1 - 7, 14, theme.textMuted, 'sparkle', 1.8)}
    ${tx(padX + 20, r1 + 4, 'Thought', { size: 13, fill: theme.textMuted })}
    ${tx(thoughtTextX, r1 + 4, thoughtText, { size: 12.5, fill: theme.textMuted })}
    ${tx(rx - 16, r1 + 4, thoughtTime, { size: 12, fill: theme.textMuted, font: MONO, anchor: 'end' })}
    ${icon(rx - 12, r1 - 6, 12, theme.textMuted, 'chevRight', 1.8)}

    ${icon(padX, r2 - 7, 14, theme.textMuted, 'fileText', 1.8)}
    ${tx(padX + 20, r2 + 4, 'Read', { size: 13, fill: theme.textMuted })}
    ${tx(readPathX, r2 + 4, readPath, { size: 12.5, fill: theme.textMuted, font: MONO })}
    ${tx(rx - 16, r2 + 4, '2 files', { size: 12, fill: theme.textMuted, font: MONO, anchor: 'end' })}
    ${icon(rx - 12, r2 - 6, 12, theme.textMuted, 'chevRight', 1.8)}

    <rect x="${padX - 1}" y="${r3 - 8}" width="16" height="16" rx="4" fill="${theme.accentBg}"/>
    ${tx(padX + 7, r3 + 3.8, 'M', { size: 11, weight: 600, fill: theme.accent, font: MONO, anchor: 'middle' })}
    ${tx(padX + 20, r3 + 4, editPath, { size: 12.5, fill: theme.textMuted, font: MONO })}
    ${tx(addX, r3 + 4, editAdd, { size: 12, weight: 500, fill: theme.diffAdd, font: MONO, anchor: 'end' })}
    ${tx(rx - 16, r3 + 4, editDel, { size: 12, weight: 500, fill: theme.diffDel, font: MONO, anchor: 'end' })}
    ${icon(rx - 12, r3 - 6, 12, theme.textMuted, 'chevRight', 1.8)}

    <circle cx="${padX + 7}" cy="${r4}" r="3.4" fill="${theme.accent}"/>
    ${tx(padX + 20, r4 + 4, bashCmd, { size: 12.5, fill: theme.textMuted, font: MONO })}
    ${tx(rx, r4 + 4, `Running · ${bashTimer}`, { size: 12, weight: 500, fill: theme.accent, font: MONO, anchor: 'end' })}

    <rect x="${padX + 18}" y="${boxY}" width="${w - 32}" height="${boxH}" rx="8" fill="${theme.codeBg}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.75"/>
    ${tx(padX + 30, boxY + 22, outLine1, { size: 12, fill: outLine1Pass ? theme.diffAdd : theme.textMuted, font: MONO })}
    ${tx(padX + 30, boxY + 41, outLine2, { size: 12, fill: theme.textMuted, font: MONO })}
  </g>`;
}

export function renderMergedTabFill(tabX, tabY, tabW, sheetY, fill, opts = {}) {
  const rt = opts.topRadius ?? 8;
  const rb = opts.flareRadius ?? 9;
  const tx1 = tabX + 0.5;
  const tx2 = tabX + tabW - 0.5;
  const ty = tabY + 0.5;
  const sy = sheetY + 0.5;
  const bottomY = sheetY + 1.5;
  const d = [
    `M ${tx1 - rb} ${bottomY}`,
    `L ${tx1 - rb} ${sy}`,
    `A ${rb} ${rb} 0 0 0 ${tx1} ${sy - rb}`,
    `L ${tx1} ${ty + rt}`,
    `A ${rt} ${rt} 0 0 1 ${tx1 + rt} ${ty}`,
    `L ${tx2 - rt} ${ty}`,
    `A ${rt} ${rt} 0 0 1 ${tx2} ${ty + rt}`,
    `L ${tx2} ${sy - rb}`,
    `A ${rb} ${rb} 0 0 0 ${tx2 + rb} ${sy}`,
    `L ${tx2 + rb} ${bottomY}`,
    'Z',
  ].join(' ');
  return `<path d="${d}" fill="${fill}"/>`;
}

export function renderMergedSheetOutline(
  sheetX,
  sheetY,
  sheetW,
  sheetH,
  sheetR,
  tabX,
  tabY,
  tabW,
  theme,
  opts = {},
) {
  const rt = opts.topRadius ?? 8;
  const rb = opts.flareRadius ?? 9;
  const sx = sheetX + 0.5;
  const sy = sheetY + 0.5;
  const ex = sheetX + sheetW - 0.5;
  const ey = sheetY + sheetH - 0.5;
  const sr = sheetR - 0.5;
  const tx1 = tabX + 0.5;
  const tx2 = tabX + tabW - 0.5;
  const ty = tabY + 0.5;
  const d = [
    `M ${sx + sr} ${sy}`,
    `L ${tx1 - rb} ${sy}`,
    `A ${rb} ${rb} 0 0 0 ${tx1} ${sy - rb}`,
    `L ${tx1} ${ty + rt}`,
    `A ${rt} ${rt} 0 0 1 ${tx1 + rt} ${ty}`,
    `L ${tx2 - rt} ${ty}`,
    `A ${rt} ${rt} 0 0 1 ${tx2} ${ty + rt}`,
    `L ${tx2} ${sy - rb}`,
    `A ${rb} ${rb} 0 0 0 ${tx2 + rb} ${sy}`,
    `L ${ex - sr} ${sy}`,
    `A ${sr} ${sr} 0 0 1 ${ex} ${sy + sr}`,
    `L ${ex} ${ey - sr}`,
    `A ${sr} ${sr} 0 0 1 ${ex - sr} ${ey}`,
    `L ${sx + sr} ${ey}`,
    `A ${sr} ${sr} 0 0 1 ${sx} ${ey - sr}`,
    `L ${sx} ${sy + sr}`,
    `A ${sr} ${sr} 0 0 1 ${sx + sr} ${sy}`,
    'Z',
  ].join(' ');
  return `<path d="${d}" fill="none" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>`;
}

export function panelSurface(x, y, w, h, rx, theme, variant = 'md') {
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

export function renderShell(theme, opts) {
  const { activeRail = 'tasks', tabs, clipId, bodySvg, showTasksBadge = false } = opts;
  const sheetR = 10;

  const railItems = [
    { key: 'chat', icon: 'chat' },
    { key: 'search', icon: 'search' },
    { key: 'inbox', icon: 'inbox' },
    { key: 'tasks', icon: 'tasks' },
    { key: 'agents', icon: 'bot' },
    { key: 'skills', icon: 'skills' },
  ];

  const railSvg = railItems
    .map((item, idx) => {
      const y = TOP_H + 10 + idx * 44;
      const isActive = item.key === activeRail;
      const bg = isActive
        ? `<rect x="2" y="${y + 8}" width="2.5" height="20" rx="1.25" fill="${theme.text}"/>
           <rect x="6" y="${y}" width="36" height="36" rx="8" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
        : '';
      const badge =
        item.key === 'tasks' && showTasksBadge
          ? `<circle cx="36" cy="${y + 7}" r="3.4" fill="#f59e0b"/>`
          : '';
      return `${bg}${icon(14, y + 8, 20, isActive ? theme.text : theme.textMuted, item.icon, undefined, undefined, isActive ? 'duotone' : 'regular')}${badge}`;
    })
    .join('\n');

  const tabStartX = 174;
  const tabY = 5;
  const tabW = 196;
  const tabStep = 212;
  const activeTabIdx = Math.max(
    0,
    tabs.findIndex((t) => t.active),
  );
  const activeTabX = tabStartX + activeTabIdx * tabStep;

  const tabsSvg = tabs
    .map((tab, idx) => {
      const tx0 = tabStartX + idx * tabStep;
      if (tab.active) {
        return `<g>
          ${renderMergedTabFill(tx0, tabY, tabW, SHEET_Y, theme.canvas, { topRadius: 8, flareRadius: 9 })}
          ${icon(tx0 + 11, tabY + 10, 15, theme.text, tab.icon, undefined, 0.94, 'duotone')}
          ${tx(tx0 + 32, tabY + 22, tab.title, { size: 13, weight: 500, fill: theme.text })}
          ${icon(tx0 + tabW - 22, tabY + 11.5, 12, theme.textMuted, 'x', undefined, 0.8)}
        </g>`;
      }
      return `<g>
        ${icon(tx0 + 11, tabY + 10, 15, theme.textMuted, tab.icon, undefined, 0.8)}
        ${tx(tx0 + 32, tabY + 22, tab.title, { size: 13, weight: 400, fill: theme.textMuted })}
      </g>`;
    })
    .join('\n');

  const plusX = tabStartX + (tabs.length - 1) * tabStep + tabW + 14;

  return {
    clipDef: `<clipPath id="${clipId}"><rect x="${SHEET_X}" y="${SHEET_Y}" width="${SHEET_W}" height="${SHEET_H}" rx="${sheetR}"/></clipPath>`,
    svg: `<g>
      <rect x="0" y="0" width="${WIN_W}" height="${WIN_H}" rx="12" fill="${theme.shell}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
      <circle cx="20" cy="20" r="6" fill="#ff5f57"/>
      <circle cx="40" cy="20" r="6" fill="#febc2e"/>
      <circle cx="60" cy="20" r="6" fill="#28c840"/>
      ${icon(84, 12, 16, theme.textMuted, 'sidebar')}
      ${icon(114, 12, 16, theme.textMuted, 'chevLeft')}
      ${icon(142, 12, 16, theme.textMuted, 'chevRight', undefined, 0.4)}
      ${tabsSvg}
      ${icon(plusX, 12, 16, theme.textMuted, 'plus')}
      ${railSvg}
      ${icon(15, WIN_H - 34, 18, theme.textMuted, 'settings')}
      <rect x="${SHEET_X}" y="${SHEET_Y}" width="${SHEET_W}" height="${SHEET_H}" rx="${sheetR}" fill="${theme.canvas}"/>
      <g clip-path="url(#${clipId})">
        ${bodySvg}
      </g>
      ${renderMergedSheetOutline(SHEET_X, SHEET_Y, SHEET_W, SHEET_H, sheetR, activeTabX, tabY, tabW, theme, { topRadius: 8, flareRadius: 9 })}
    </g>`,
  };
}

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
  const parts = [tx(px + 16, curY + 15, 'Views', { size: 12, weight: 500, fill: theme.textMuted })];
  curY += 26;

  const views = [
    { key: 'all_issues', label: 'All issues', iconName: 'listTodo', count: '14' },
    { key: 'my_issues', label: 'My issues', iconName: 'circleUser', count: '5' },
    { key: 'my_agents', label: 'My agents', iconName: 'bot', count: '3', dot: theme.accent },
    { key: 'unread', label: 'Unread', iconName: 'bellDot', count: '2', accentCount: true },
  ];

  for (const v of views) {
    const isActive = activeView === v.key;
    parts.push(
      workNavRowBg(px + 8, curY, w - 16, 34, theme, isActive),
      icon(
        px + 18,
        curY + 9,
        16,
        isActive ? theme.text : theme.textMuted,
        v.iconName,
        isActive ? 2 : 1.75,
      ),
      tx(px + 42, curY + 21.8, v.label, {
        size: 14,
        weight: isActive ? 500 : 400,
        fill: isActive ? theme.text : theme.textSecondary,
      }),
    );
    if (v.dot) {
      parts.push(`<circle cx="${px + w - 38}" cy="${curY + 17}" r="3" fill="${v.dot}"/>`);
    }
    if (v.count) {
      parts.push(
        tx(px + w - 18, curY + 21.2, v.count, {
          size: 12,
          weight: v.accentCount ? 600 : 400,
          fill: v.accentCount ? theme.accent : theme.textMuted,
          font: MONO,
          anchor: 'end',
        }),
      );
    }
    curY += 36;
  }

  return { endY: curY + 16, svg: parts.join('\n') };
}

function renderWorkCoreChildren(px, startY, w, theme, activeIssueInTree) {
  let curY = startY;
  const childIssues = [
    { key: 'BAT-142', title: 'Consolidate project…', status: 'in_progress', runner: 'claude' },
    { key: 'BAT-143', title: 'Wire comment rerun…', status: 'in_progress', runner: 'codex' },
    { key: 'BAT-145', title: 'Sync Kanban primitives…', status: 'todo' },
  ];
  const treeBottom = curY + childIssues.length * 32 + 24;
  const parts = [
    `<line x1="${px + 26}" y1="${curY}" x2="${px + 26}" y2="${treeBottom}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderControlOp}" stroke-width="1"/>`,
  ];

  for (const ci of childIssues) {
    const isLit = activeIssueInTree === ci.key;
    parts.push(
      workNavRowBg(px + 34, curY, w - 42, 30, theme, isLit),
      statusDotIcon(px + 41, curY + 8, ci.status, theme, 14),
      tx(px + 60, curY + 19.5, ci.title, {
        size: 13,
        weight: isLit ? 500 : 400,
        fill: isLit ? theme.text : theme.textSecondary,
      }),
    );
    if (ci.runner === 'claude') {
      parts.push(claudeIcon(px + w - 28, curY + 8, 14, theme.claude));
    } else if (ci.runner === 'codex') {
      parts.push(openaiIcon(px + w - 28, curY + 8, 14, theme.openai));
    }
    curY += 32;
  }
  parts.push(tx(px + 42, curY + 17, 'Show 3 more…', { size: 12, fill: theme.textMuted }));
  return { endY: curY + 30, svg: parts.join('\n') };
}

function renderWorkProjectRow(px, curY, w, theme, proj) {
  const { code, toneIdx, label, count, active, hovered } = proj;
  const tone = theme.badgeTones[toneIdx];
  const leading = hovered
    ? icon(px + 18, curY + 9, 16, theme.textSecondary, 'chevRight', 2)
    : `<rect x="${px + 16}" y="${curY + 7}" width="20" height="20" rx="5" fill="${tone.fill}"/>
       ${tx(px + 26, curY + 20.5, code, { size: 10, weight: 700, fill: tone.text, anchor: 'middle' })}`;
  const trailing = hovered
    ? `<rect x="${px + w - 35}" y="${curY + 6}" width="22" height="22" rx="5" fill="${theme.canvas}" stroke="${theme.borderControl}" stroke-opacity="0.14" stroke-width="0.75"/>
       ${icon(px + w - 31, curY + 10, 14, theme.textSecondary, 'plus', 1.9)}`
    : tx(px + w - 18, curY + 21.2, count, {
        size: 12,
        fill: theme.textMuted,
        font: MONO,
        anchor: 'end',
      });
  return [
    workNavRowBg(px + 8, curY, w - 16, 34, theme, active, hovered),
    leading,
    tx(px + 44, curY + 21.8, label, {
      size: 14,
      weight: active ? 600 : proj.bold ? 500 : 400,
      fill: active || hovered ? theme.text : theme.textSecondary,
    }),
    trailing,
  ].join('\n');
}

export function renderWorkPanel(sx, sy, sh, theme, opts = {}) {
  const {
    activeView = 'all_issues',
    activeProject = null,
    activeIssueInTree = null,
    coreExpanded = true,
    hoverProject = 'desktop',
    hasDraft = false,
  } = opts;

  const w = WORK_PANEL_W;
  const px = sx;
  const py = sy;
  const draftDotSvg = hasDraft
    ? `<circle cx="${px + w - 12}" cy="${py + 10}" r="4.2" fill="${theme.sidebar}"/>
       <circle cx="${px + w - 12}" cy="${py + 10}" r="3" fill="${theme.accent}"/>`
    : '';
  const parts = [
    `<rect x="${px}" y="${py}" width="${w}" height="${sh}" fill="${theme.sidebar}"/>
    <line x1="${px + w}" y1="${py}" x2="${px + w}" y2="${py + sh}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    <line x1="${px}" y1="${py + 44}" x2="${px + w}" y2="${py + 44}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>`,
    `${tx(px + 16, py + 27.5, 'Tasks', { size: 15, weight: 600, fill: theme.text })}
    <rect x="${px + w - 38}" y="${py + 8}" width="28" height="28" rx="6" fill="${theme.hover}" fill-opacity="${theme.hoverOp}"/>
    ${icon(px + w - 32, py + 14, 16, theme.textMuted, 'squarePen', 1.8)}
    ${draftDotSvg}`,
  ];

  const viewsSec = renderWorkViewsSection(px, py + 54, w, theme, activeView);
  parts.push(viewsSec.svg);
  let curY = viewsSec.endY;

  parts.push(
    `${tx(px + 16, curY + 15, 'Pinned', { size: 12, weight: 500, fill: theme.textMuted })}
    ${icon(px + 62, curY + 3.5, 14, theme.textMuted, 'pin', 1.75)}`,
  );
  curY += 26;
  parts.push(
    workNavRowBg(px + 8, curY, w - 16, 30, theme, false),
    statusDotIcon(px + 18, curY + 8, 'in_progress', theme, 14),
    tx(px + 39, curY + 19.5, 'Consolidate project…', { size: 13, fill: theme.textSecondary }),
    `<circle cx="${px + w - 20}" cy="${curY + 15}" r="3.2" fill="${theme.accent}"/>`,
  );
  curY += 46;

  parts.push(
    `${tx(px + 16, curY + 15, 'Projects', { size: 12, weight: 500, fill: theme.textMuted })}
    ${icon(px + w - 28, curY + 3.5, 14, theme.textMuted, 'plus', 1.85)}`,
  );
  curY += 26;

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
  curY += 36;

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
  curY += 36;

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
      h: 20,
      px: 7,
      bg: theme.accentBg,
      textColor: theme.accent,
      dotColor: theme.accent,
      size: 11,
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
      h: 21,
      px: 7,
      bg: tone.fill,
      textColor: tone.text,
      size: 11.5,
    });
    chips.push(p.svg);
    chipX += p.w + 6;
  }
  for (const lbl of card.labels ?? []) {
    const p = pill(chipX, chipY, lbl.name, {
      h: 21,
      px: 7,
      bg: theme.surfaceMuted,
      textColor: theme.textSecondary,
      borderColor: theme.borderControl,
      borderOp: '0.1',
      dotColor: lbl.color,
      size: 11.5,
    });
    chips.push(p.svg);
    chipX += p.w + 6;
  }
  return chips.join('');
}

export function renderProgressRing(cx, cy, progressStr, theme) {
  const [doneStr, totalStr] = progressStr.split('/');
  const done = Number(doneStr) || 0;
  const total = Math.max(1, Number(totalStr) || 1);
  const r = 5.4;
  const circ = 2 * Math.PI * r;
  const dash = (circ * Math.min(done, total)) / total;
  const strokeColor = done >= total ? theme.successText : theme.textSecondary;
  return `<g>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${theme.textMuted}" stroke-opacity="0.28" stroke-width="1.6"/>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${strokeColor}" stroke-width="1.6" stroke-dasharray="${dash.toFixed(2)} ${circ.toFixed(2)}" stroke-linecap="round" transform="rotate(-90 ${cx} ${cy})"/>
  </g>`;
}

function renderCardAssignee(x, footerCy, kind, theme, padX = 12) {
  const avR = 9;
  const avCx = x + padX + avR;
  const labelX = avCx + avR + 7;
  if (kind === 'claude') {
    return `<circle cx="${avCx}" cy="${footerCy}" r="${avR}" fill="${theme.surfaceMuted}"/>
      ${claudeIcon(avCx - 6, footerCy - 6, 12, theme.claude)}
      ${tx(labelX, footerCy + 4.1, 'Claude Code', { size: 12, fill: theme.textSecondary })}`;
  }
  if (kind === 'codex') {
    return `<circle cx="${avCx}" cy="${footerCy}" r="${avR}" fill="${theme.surfaceMuted}"/>
      ${openaiIcon(avCx - 6, footerCy - 6, 12, theme.openai)}
      ${tx(labelX, footerCy + 4.1, 'Codex', { size: 12, fill: theme.textSecondary })}`;
  }
  if (kind === 'user') {
    return `<circle cx="${avCx}" cy="${footerCy}" r="${avR}" fill="${theme.badgeTones[1].fill}"/>
      ${tx(avCx, footerCy + 3.8, 'C', { size: 11, weight: 600, fill: theme.badgeTones[1].text, anchor: 'middle' })}
      ${tx(labelX, footerCy + 4.1, 'Chovy', { size: 12, fill: theme.textSecondary })}`;
  }
  return `<circle cx="${avCx}" cy="${footerCy}" r="${avR - 0.5}" fill="none" stroke="${theme.textMuted}" stroke-opacity="0.4" stroke-dasharray="2.5 2.5"/>
    ${tx(labelX, footerCy + 4.1, 'Unassigned', { size: 12, fill: theme.textMuted })}`;
}

function resolveCardChrome(x, y, w, h, card, theme) {
  if (card.peeked) {
    return {
      strokeColor: theme.accent,
      strokeOp: '0.62',
      strokeW: '1.6',
      overlay: `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${theme.accentBg}" fill-opacity="0.35"/>`,
    };
  }
  if (card.selected) {
    return {
      strokeColor: theme.borderControl,
      strokeOp: theme.borderControlOp,
      strokeW: '0.9',
      overlay: `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`,
    };
  }
  return {
    strokeColor: theme.borderSubtle,
    strokeOp: theme.borderSubtleOp,
    strokeW: '0.8',
    overlay: '',
  };
}

export function renderBoardCard(x, y, w, card, theme) {
  const padX = 12;
  const padY = 12;

  const row1Top = y + padY;
  const row1Cy = row1Top + 10;

  const title1Baseline = row1Top + 20 + 8 + 11;
  const title2Baseline = title1Baseline + 19;
  const titleBottom = card.title2 ? title2Baseline + 5 : title1Baseline + 5;

  const hasChips = Boolean(card.project || (card.labels && card.labels.length > 0));
  const chipY = titleBottom + 9;
  const afterChipsY = hasChips ? chipY + 21 : titleBottom;

  const footerTop = afterChipsY + 11;
  const footerCy = footerTop + 9;
  const h = footerTop + 18 + padY - y;
  const chrome = resolveCardChrome(x, y, w, h, card, theme);

  const rightMeta = [];
  let rx = x + w - padX;
  if (card.subProgress) {
    const progTextW = estTextW(card.subProgress, 11.5, MONO, 500);
    rightMeta.push(
      tx(rx, footerCy + 3.9, card.subProgress, {
        size: 11.5,
        weight: 500,
        fill: theme.textMuted,
        font: MONO,
        anchor: 'end',
      }),
    );
    rightMeta.push(renderProgressRing(rx - progTextW - 9, footerCy, card.subProgress, theme));
    rx -= progTextW + 22;
  }
  if (card.due) {
    rightMeta.push(
      tx(rx, footerCy + 3.9, card.due, { size: 11.5, fill: theme.textMuted, anchor: 'end' }),
    );
  }

  const checkIconColor = theme.slug === 'dark' ? theme.actionText : '#ffffff';
  const checkBox = card.selected
    ? `<rect x="${x + padX}" y="${row1Cy - 8}" width="16" height="16" rx="4" fill="${theme.accent}"/>
       ${icon(x + padX + 2, row1Cy - 6, 12, checkIconColor, 'check', 2.4)}`
    : priorityGlyph(x + padX, row1Cy - 7, card.priority, theme);

  return {
    h,
    svg: `<g>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${theme.card}" stroke="${chrome.strokeColor}" stroke-opacity="${chrome.strokeOp}" stroke-width="${chrome.strokeW}"/>
    ${chrome.overlay}
    ${checkBox}
    ${tx(x + padX + 22, row1Cy + 4, card.key, { size: 11.5, fill: theme.textMuted, font: MONO })}
    ${renderCardAgentPill(x, row1Cy - 10, w, card, theme, padX)}
    ${tx(x + padX, title1Baseline, card.title, { size: 13.5, weight: 500, fill: theme.text })}
    ${card.title2 ? tx(x + padX, title2Baseline, card.title2, { size: 13.5, weight: 500, fill: theme.text }) : ''}
    ${hasChips ? renderCardChips(x, chipY, card, theme, padX) : ''}
    ${renderCardAssignee(x, footerCy, card.assigneeKind, theme, padX)}
    ${rightMeta.join('\n    ')}
  </g>`,
  };
}
