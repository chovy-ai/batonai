import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { batonIcon, ph, renderBatonIcon } from './baton-icons-svg.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '../..');
const OUT_DIR = SCRIPT_DIR;

const SANS = 'PingFang SC, Helvetica Neue, Arial, sans-serif';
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

const DARK = {
  slug: 'dark',
  shell: '#08090c',
  sidebar: '#0f1117',
  canvas: '#151821',
  popover: '#1c212c',
  composerTray: '#1b202b',
  composerInner: '#232937',
  chip: '#2d3446',
  selection: '#ffffff',
  selectionOp: '0.052',
  selectionSoftOp: '0.036',
  hover: '#ffffff',
  hoverOp: '0.032',
  secondary: '#171b24',
  borderShell: '#ffffff',
  borderShellOp: '0.1',
  borderSubtle: '#ffffff',
  borderSubtleOp: '0.09',
  borderDivider: '#ffffff',
  borderDividerOp: '0.07',
  borderControl: '#ffffff',
  borderControlOp: '0.14',
  text: '#eef1f6',
  textMuted: '#8b94a3',
  actionFill: '#eef1f6',
  actionText: '#0b0d11',
  accent: '#38bdf8',
  claude: '#D97757',
  ruler: '#38bdf8',
  rulerBg: '#132030',
  rulerText: '#7dd3fc',
  warnBg: '#2a2013',
  warnText: '#fcd34d',
};

const LIGHT = {
  slug: 'light',
  shell: '#eef1f5',
  sidebar: '#f8f9fb',
  canvas: '#ffffff',
  popover: '#ffffff',
  composerTray: '#f5f7fa',
  composerInner: '#ffffff',
  chip: '#f3f5f8',
  selection: '#0f1720',
  selectionOp: '0.048',
  selectionSoftOp: '0.034',
  hover: '#0f1720',
  hoverOp: '0.03',
  secondary: '#f3f5f8',
  borderShell: '#0f1720',
  borderShellOp: '0.085',
  borderSubtle: '#0f1720',
  borderSubtleOp: '0.085',
  borderDivider: '#0f1720',
  borderDividerOp: '0.06',
  borderControl: '#0f1720',
  borderControlOp: '0.12',
  text: '#111418',
  textMuted: '#646e7c',
  actionFill: '#111418',
  actionText: '#ffffff',
  accent: '#0369a1',
  claude: '#D97757',
  ruler: '#0369a1',
  rulerBg: '#edf7fe',
  rulerText: '#0369a1',
  warnBg: '#fef8e6',
  warnText: '#92400e',
};

const ICONS = {
  folder: ph('Folder'),
  gitBranch: ph('GitBranch'),
  plus: ph('Plus'),
  at: batonIcon('AtSign'),
  shield: ph('ShieldCheck'),
  arrowUp: ph('ArrowUp'),
  arrowUpRight: ph('ArrowUpRight'),
  file: ph('FileText'),
  fileCode: ph('FileCode'),
  x: batonIcon('X'),
  xBold: batonIcon('X', { weight: 'bold' }),
  chatText: ph('ChatCenteredText'),
  chevDown: ph('CaretDown'),
  play: ph('Play', { weight: 'fill' }),
  expand: ph('ArrowsOutSimple'),
};

const COMPOSER_METRICS = {
  trayHeaderH: 38,
  innerPadTop: 14,
  toolbarH: 46,
  innerPadBottom: 6,
  quoteH: 32,
  quoteGap: 10,
  attachH: 74,
  attachGap: 10,
};

function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function text(x, y, content, opts = {}) {
  const {
    fill = '#eef1f6',
    size = 14,
    weight = 400,
    font = SANS,
    anchor = 'start',
    opacity,
  } = opts;
  const op = opacity !== undefined ? ` fill-opacity="${opacity}"` : '';
  return `<text x="${x}" y="${y}" fill="${fill}"${op} font-family="${font}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}">${esc(content)}</text>`;
}

function icon(x, y, size, color, descriptor, opacity) {
  return renderBatonIcon(x, y, size, color, descriptor, opacity);
}

function claudeBrandIcon(x, y, size, color, opacity = 1) {
  const scale = size / 24;
  const op = opacity < 1 ? ` fill-opacity="${opacity}"` : '';
  return `<g transform="translate(${x} ${y}) scale(${scale.toFixed(5)})"><path d="${CLAUDE_PATH_D}" fill="${color}"${op}/></g>`;
}

function buildDefs() {
  return `
    <!-- 浮层 Panel 多层立体投影（用于引用胶囊悬停预览面板） -->
    <filter id="shadow-panel-ambient-light" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="14"/>
    </filter>
    <filter id="shadow-panel-key-light" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="3.5"/>
    </filter>
    <filter id="shadow-panel-ambient-dark" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="15"/>
    </filter>
    <filter id="shadow-panel-key-dark" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="4"/>
    </filter>

    <!-- 输入框外层托盘轻浮立体投影；内层输入卡无投影 -->
    <filter id="shadow-composer-tray-light" x="-20%" y="-45%" width="140%" height="190%">
      <feGaussianBlur stdDeviation="7.5"/>
    </filter>
    <filter id="shadow-composer-tray-dark" x="-20%" y="-45%" width="140%" height="190%">
      <feGaussianBlur stdDeviation="8"/>
    </filter>
    <filter id="shadow-composer-contact-light" x="-15%" y="-35%" width="130%" height="170%">
      <feGaussianBlur stdDeviation="2"/>
    </filter>
    <filter id="shadow-composer-contact-dark" x="-15%" y="-35%" width="130%" height="170%">
      <feGaussianBlur stdDeviation="2.2"/>
    </filter>

    <!-- 滚动视口上沿轻柔渐隐遮罩（提示上方有已滚出内容，保持首行清晰可读） -->
    <linearGradient id="scroll-fade-top-light" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.78"/>
      <stop offset="52%" stop-color="#ffffff" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="scroll-fade-top-dark" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#232937" stop-opacity="0.78"/>
      <stop offset="52%" stop-color="#232937" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#232937" stop-opacity="0"/>
    </linearGradient>

    <!-- GPT 风格粘贴文本卡片底部渐隐 -->
    <linearGradient id="pasted-fade-light" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#f6f8fb" stop-opacity="0"/>
      <stop offset="100%" stop-color="#f6f8fb" stop-opacity="1"/>
    </linearGradient>
    <linearGradient id="pasted-fade-dark" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#1b202b" stop-opacity="0"/>
      <stop offset="100%" stop-color="#1b202b" stop-opacity="1"/>
    </linearGradient>

    <!-- 视频缩略图底部微暗遮罩（保障时长角标可读） -->
    <linearGradient id="video-scrim" x1="0" y1="0" x2="0" y2="1">
      <stop offset="35%" stop-color="#05070b" stop-opacity="0"/>
      <stop offset="100%" stop-color="#05070b" stop-opacity="0.62"/>
    </linearGradient>

    <!-- 视频录制帧与照片缩略图向量背景 -->
    <linearGradient id="video-frame-bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#141b2d"/>
      <stop offset="55%" stop-color="#1b263b"/>
      <stop offset="100%" stop-color="#0f172a"/>
    </linearGradient>
    <linearGradient id="photo-sunset-bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#1e3a5f"/>
      <stop offset="55%" stop-color="#2b6cb0"/>
      <stop offset="100%" stop-color="#38bdf8"/>
    </linearGradient>`;
}

function renderPanelSurface(x, y, w, h, rx, theme) {
  const isDark = theme.slug === 'dark';
  const shadowColor = isDark ? '#000000' : '#0f1720';
  const strokeOp = isDark ? '0.11' : '0.09';
  const layers = isDark
    ? [
        { dy: 11, op: '0.54', filter: 'shadow-panel-ambient-dark' },
        { dy: 3, op: '0.36', filter: 'shadow-panel-key-dark' },
      ]
    : [
        { dy: 9, op: '0.12', filter: 'shadow-panel-ambient-light' },
        { dy: 2.5, op: '0.065', filter: 'shadow-panel-key-light' },
      ];
  const shadowRects = layers
    .map(
      (l) =>
        `<rect x="${x}" y="${y + l.dy}" width="${w}" height="${h}" rx="${rx}" fill="${shadowColor}" fill-opacity="${l.op}" filter="url(#${l.filter})"/>`,
    )
    .join('\n    ');
  return `${shadowRects}
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${theme.popover}" stroke="${theme.borderControl}" stroke-opacity="${strokeOp}" stroke-width="0.6"/>`;
}

function renderComposerTrayRect(x, y, w, h, rx, theme) {
  const isDark = theme.slug === 'dark';
  const shadowColor = isDark ? '#000000' : '#0f1720';
  const ambientDy = isDark ? 4 : 3.5;
  const ambientOp = isDark ? '0.42' : '0.095';
  const contactDy = isDark ? 1.5 : 1;
  const contactOp = isDark ? '0.24' : '0.05';
  const trayFilter = isDark ? 'shadow-composer-tray-dark' : 'shadow-composer-tray-light';
  const contactFilter = isDark ? 'shadow-composer-contact-dark' : 'shadow-composer-contact-light';
  const hairlineOp = isDark ? '0.08' : '0.055';
  return `<rect x="${x}" y="${y + ambientDy}" width="${w}" height="${h}" rx="${rx}" fill="${shadowColor}" fill-opacity="${ambientOp}" filter="url(#${trayFilter})"/>
    <rect x="${x}" y="${y + contactDy}" width="${w}" height="${h}" rx="${rx}" fill="${shadowColor}" fill-opacity="${contactOp}" filter="url(#${contactFilter})"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${theme.composerTray}" stroke="${theme.borderSubtle}" stroke-opacity="${hairlineOp}" stroke-width="0.5"/>`;
}

function renderComposerCardRect(x, y, w, h, rx, theme, active = false) {
  const isDark = theme.slug === 'dark';
  const hairlineOp = active ? (isDark ? '0.2' : '0.18') : isDark ? '0.11' : '0.1';
  const strokeW = active ? '0.75' : '0.5';
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${theme.composerInner}" stroke="${theme.borderSubtle}" stroke-opacity="${hairlineOp}" stroke-width="${strokeW}"/>`;
}

function renderSingleLayerComposerRect(x, y, w, h, rx, theme, active = false) {
  const isDark = theme.slug === 'dark';
  const shadowColor = isDark ? '#000000' : '#0f1720';
  const ambientDy = isDark ? 4 : 3.5;
  const ambientOp = isDark ? '0.42' : '0.095';
  const contactDy = isDark ? 1.5 : 1;
  const contactOp = isDark ? '0.24' : '0.05';
  const trayFilter = isDark ? 'shadow-composer-tray-dark' : 'shadow-composer-tray-light';
  const contactFilter = isDark ? 'shadow-composer-contact-dark' : 'shadow-composer-contact-light';
  const hairlineOp = active ? (isDark ? '0.2' : '0.18') : isDark ? '0.11' : '0.1';
  const strokeW = active ? '0.75' : '0.5';
  return `<rect x="${x}" y="${y + ambientDy}" width="${w}" height="${h}" rx="${rx}" fill="${shadowColor}" fill-opacity="${ambientOp}" filter="url(#${trayFilter})"/>
    <rect x="${x}" y="${y + contactDy}" width="${w}" height="${h}" rx="${rx}" fill="${shadowColor}" fill-opacity="${contactOp}" filter="url(#${contactFilter})"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${theme.composerInner}" stroke="${theme.borderSubtle}" stroke-opacity="${hairlineOp}" stroke-width="${strokeW}"/>`;
}

function renderGhostTranscript(x, y, w, theme) {
  const bar = theme.slug === 'dark' ? '#ffffff' : '#0f1720';
  return `<g opacity="0.55">
    <rect x="${x + 12}" y="${y}" width="${Math.round(w * 0.42)}" height="8" rx="4" fill="${bar}" fill-opacity="0.06"/>
    <rect x="${x + 12}" y="${y + 17}" width="${Math.round(w * 0.78)}" height="8" rx="4" fill="${bar}" fill-opacity="0.045"/>
    <rect x="${x + 12}" y="${y + 34}" width="${Math.round(w * 0.62)}" height="8" rx="4" fill="${bar}" fill-opacity="0.04"/>
  </g>`;
}

// Calibrated against real Chromium PingFang SC / Helvetica Neue getComputedTextLength()
const SANS_CHAR_RATIO = new Map([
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

function getSansCharRatio(ch) {
  const mapped = SANS_CHAR_RATIO.get(ch);
  if (mapped !== undefined) {
    return mapped;
  }
  const code = ch.charCodeAt(0);
  if (code >= 0x2e80) {
    return 1.0;
  }
  if (code >= 65 && code <= 90) {
    return 0.68;
  }
  if (code >= 48 && code <= 57) {
    return 0.6;
  }
  return 0.56;
}

function measureTextWidth(str, size, mono = false) {
  if (mono) {
    let mw = 0;
    for (const ch of str) {
      mw += ch.charCodeAt(0) >= 0x2e80 ? size : size * 0.603;
    }
    return Number(mw.toFixed(1));
  }
  let w = 0;
  for (const ch of str) {
    w += size * getSansCharRatio(ch);
  }
  return Number(w.toFixed(1));
}

function renderBadgePill(x, y, label, bg, fg, anchor = 'end', fontSize = 11.5) {
  const estW = Math.ceil(measureTextWidth(label, fontSize, true)) + 18;
  const h = 24;
  const rx = anchor === 'end' ? x - estW : x;
  return `<rect x="${rx}" y="${y}" width="${estW}" height="${h}" rx="6" fill="${bg}"/>
    ${text(rx + estW / 2, y + 16, label, { fill: fg, size: fontSize, weight: 500, font: MONO, anchor: 'middle' })}`;
}

const SPACE_W_14 = Number((14 * 0.334).toFixed(1));

function renderStringSegment(seg, cursor, y, theme, state) {
  const leadCount = seg.length - seg.trimStart().length;
  const trailCount = seg.length - seg.trimEnd().length;
  const trimmed = seg.trim();
  const extraPre = state.prevChip && leadCount === 0 ? 2 : 0;
  const textX = Number((cursor + extraPre + leadCount * SPACE_W_14).toFixed(1));
  const coreW = trimmed ? measureTextWidth(trimmed, 14) : 0;
  state.prevChip = false;
  state.prevTrailSpace = trailCount > 0;
  return {
    svg: trimmed ? text(textX, y, trimmed, { fill: theme.text, size: 14, weight: 400 }) : '',
    advance: Number((extraPre + (leadCount + trailCount) * SPACE_W_14 + coreW).toFixed(1)),
  };
}

function renderInlineChipSegment(seg, cursor, y, theme, state) {
  const preGap = !state.prevTrailSpace && cursor > state.lineX ? 2 : 0;
  const px = Number((cursor + preGap).toFixed(1));
  const w = Math.ceil(measureTextWidth(seg.text, 12.5, true)) + 12;
  const isMention = seg.kind === 'mention';
  const fill = isMention ? theme.rulerBg : theme.chip;
  const fg = isMention ? theme.rulerText : theme.text;
  state.prevChip = true;
  state.prevTrailSpace = false;
  return {
    svg: `<rect x="${px}" y="${y - 14.5}" width="${w}" height="20" rx="5" fill="${fill}"/>
      ${text(px + 6, y - 0.5, seg.text, { fill: fg, size: 12.5, font: MONO, weight: 500 })}`,
    advance: Number((preGap + w).toFixed(1)),
  };
}

function renderStyledSegment(seg, cursor, y, theme, state) {
  if (typeof seg === 'string') {
    return renderStringSegment(seg, cursor, y, theme, state);
  }
  if (seg.kind === 'mention' || seg.kind === 'code') {
    return renderInlineChipSegment(seg, cursor, y, theme, state);
  }
  if (seg.kind === 'muted') {
    state.prevChip = false;
    state.prevTrailSpace = seg.text.endsWith(' ');
    return {
      svg: text(cursor, y, seg.text, { fill: theme.textMuted, size: 14, opacity: '0.78' }),
      advance: measureTextWidth(seg.text, 14),
    };
  }
  if (seg.kind === 'caret') {
    const cx = Number((cursor + 3).toFixed(1));
    state.prevChip = false;
    state.prevTrailSpace = false;
    return {
      svg: `<rect x="${cx}" y="${y - 13.5}" width="1.6" height="17" rx="0.8" fill="${theme.accent}"/>`,
      advance: 6,
    };
  }
  return { svg: '', advance: 0 };
}

function renderStyledLine(x, y, segments, theme) {
  let cursor = x;
  const state = { lineX: x, prevChip: false, prevTrailSpace: false };
  const parts = [];
  for (const seg of segments) {
    const rendered = renderStyledSegment(seg, cursor, y, theme, state);
    if (rendered.svg) {
      parts.push(rendered.svg);
    }
    cursor = Number((cursor + rendered.advance).toFixed(1));
  }
  return parts.join('\n');
}

function computeComposerHeight({ editorH, quotes = [], attachments = [], singleLayer = false }) {
  const {
    trayHeaderH,
    innerPadTop,
    toolbarH,
    innerPadBottom,
    quoteH,
    quoteGap,
    attachH,
    attachGap,
  } = COMPOSER_METRICS;
  const qTotal = quotes.length > 0 ? quoteH + quoteGap : 0;
  const aTotal = attachments.length > 0 ? attachH + attachGap : 0;
  const innerH = innerPadTop + qTotal + aTotal + editorH + toolbarH;
  return singleLayer ? innerH : trayHeaderH + innerH + innerPadBottom;
}

/**
 * Renders the compact quote capsule pill (32px height, 13px text, 15px icon).
 */
function renderQuotePill(px, py, count, hovered, theme) {
  const isDark = theme.slug === 'dark';
  const label = count === 1 ? '1 quote' : `${count} quotes`;
  const pillH = COMPOSER_METRICS.quoteH;
  const pillW = Math.max(98, measureTextWidth(label, 13) + 44);
  const fill = hovered ? (isDark ? '#2c3345' : '#f4f6f9') : isDark ? '#232937' : '#ffffff';
  const strokeOp = hovered ? (isDark ? '0.2' : '0.18') : isDark ? '0.13' : '0.13';
  const iconColor = hovered ? theme.text : theme.textMuted;

  return {
    width: pillW,
    height: pillH,
    svg: `<g>
      <rect x="${px}" y="${py}" width="${pillW}" height="${pillH}" rx="${pillH / 2}" fill="${fill}" stroke="${theme.borderControl}" stroke-opacity="${strokeOp}" stroke-width="0.9"/>
      ${icon(px + 12, py + 8.5, 15, iconColor, ICONS.chatText)}
      ${text(px + 33, py + 20.5, label, { fill: theme.text, size: 13, weight: 500 })}
    </g>`,
  };
}

/**
 * Renders the layered-shadow floating hover panel (464px wide, 13px titles / 12px previews).
 */
function renderQuoteHoverPanel(anchorX, pillY, quotes, theme) {
  const isDark = theme.slug === 'dark';
  const panelW = 464;
  const headerH = 36;
  const itemH = 64;
  const itemGap = 4;
  const padY = 6;
  const panelH =
    headerH + padY * 2 + quotes.length * itemH + Math.max(0, quotes.length - 1) * itemGap;
  const panelX = anchorX;
  const panelY = pillY - COMPOSER_METRICS.innerPadTop - 8 - panelH;

  const itemsSvg = quotes
    .map((q, idx) => {
      const iy = panelY + headerH + padY + idx * (itemH + itemGap);
      const isHovered = idx === 0;
      const rowBg = isHovered
        ? `<rect x="${panelX + 6}" y="${iy}" width="${panelW - 12}" height="${itemH}" rx="8" fill="${theme.selection}" fill-opacity="${theme.selectionSoftOp}"/>`
        : '';
      const barColor = isHovered ? theme.text : theme.textMuted;
      const barOp = isHovered ? (isDark ? '0.42' : '0.32') : isDark ? '0.22' : '0.18';
      const jumpBtn = isHovered
        ? `<g opacity="0.82">${icon(panelX + panelW - 48, iy + 8, 14, theme.textMuted, ICONS.arrowUpRight)}</g>`
        : '';
      const closeOp = isHovered ? '0.88' : isDark ? '0.68' : '0.55';
      return `<g>
        ${rowBg}
        <rect x="${panelX + 14}" y="${iy + 9}" width="2.5" height="${itemH - 18}" rx="1.25" fill="${barColor}" fill-opacity="${barOp}"/>
        ${text(panelX + 25, iy + 19.5, q.source, { fill: theme.text, size: 13, weight: 600 })}
        ${jumpBtn}
        <g opacity="${closeOp}">${icon(panelX + panelW - 26, iy + 9, 12, theme.textMuted, ICONS.x)}</g>
        ${text(panelX + 25, iy + 37.5, q.line1, { fill: theme.text, size: 12 })}
        ${text(panelX + 25, iy + 54, q.line2, { fill: theme.textMuted, size: 12 })}
      </g>`;
    })
    .join('\n');

  return `<g id="引用胶囊_Hover浮层面板">
    ${renderPanelSurface(panelX, panelY, panelW, panelH, 12, theme)}
    ${icon(panelX + 13, panelY + 11, 14, theme.textMuted, ICONS.chatText)}
    ${text(panelX + 33, panelY + 22.5, `${quotes.length} quoted excerpts`, { fill: theme.textMuted, size: 12.5, weight: 500 })}
    ${text(panelX + panelW - 14, panelY + 22.5, 'Clear all', { fill: theme.textMuted, size: 12, anchor: 'end' })}
    <line x1="${panelX}" y1="${panelY + headerH}" x2="${panelX + panelW}" y2="${panelY + headerH}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${itemsSvg}
  </g>`;
}

function renderCardDismissButton(cx, cy, style, theme) {
  if (style === 'media') {
    return `<g>
      <circle cx="${cx}" cy="${cy}" r="9" fill="#0b0f17" fill-opacity="0.74" stroke="#ffffff" stroke-opacity="0.26" stroke-width="0.75"/>
      ${icon(cx - 6, cy - 6, 12, '#ffffff', ICONS.xBold)}
    </g>`;
  }
  const bg = theme.slug === 'dark' ? '#2a3142' : '#e7ebf0';
  return `<g>
    <circle cx="${cx}" cy="${cy}" r="9" fill="${bg}"/>
    ${icon(cx - 6, cy - 6, 12, theme.textMuted, ICONS.xBold)}
  </g>`;
}

/**
 * Renders a ChatGPT-style pasted-text preview card (196×74, rx=10):
 * 3-line readable snippet preview (11.5px) + soft fade + 11px PASTED badge + 11.5px meta + 12px expand + 18px dismiss.
 */
function renderPastedAttachmentCard(cx, cy, att, theme, clipId) {
  const w = 196;
  const h = 74;
  const bg = theme.slug === 'dark' ? '#1b202b' : '#f6f8fb';
  const fadeId = theme.slug === 'dark' ? 'pasted-fade-dark' : 'pasted-fade-light';
  const previewLines = att.previewLines ?? [
    'FAIL composer.spec.ts',
    'TimeoutError: snapshot',
    'exceeded 30000ms wait…',
  ];
  const badgeText = att.badge ?? 'PASTED';
  const badgeW = 52;

  const clipDef = `<clipPath id="${clipId}"><rect x="${cx + 9}" y="${cy + 6}" width="${w - 36}" height="41" rx="2"/></clipPath>`;

  const linesSvg = previewLines
    .map((line, i) =>
      text(cx + 10, cy + 17 + i * 13.5, line, {
        fill: theme.text,
        size: 11.5,
        font: att.mono ? MONO : SANS,
        opacity: '0.78',
      }),
    )
    .join('\n');

  return {
    width: w,
    clipDef,
    svg: `<g>
      <rect x="${cx}" y="${cy}" width="${w}" height="${h}" rx="10" fill="${bg}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.slug === 'dark' ? '0.11' : '0.1'}" stroke-width="0.75"/>
      <g clip-path="url(#${clipId})">${linesSvg}</g>
      <rect x="${cx + 2}" y="${cy + 31}" width="${w - 4}" height="17" fill="url(#${fadeId})"/>
      <rect x="${cx + 10}" y="${cy + 49}" width="${badgeW}" height="18" rx="4.5" fill="${theme.selection}" fill-opacity="${theme.slug === 'dark' ? '0.095' : '0.075'}"/>
      ${text(cx + 10 + badgeW / 2, cy + 61.5, badgeText, { fill: theme.textMuted, size: 11, font: MONO, weight: 600, anchor: 'middle' })}
      ${text(cx + 10 + badgeW + 7, cy + 61.5, att.meta ?? '6,420 chars', { fill: theme.textMuted, size: 11.5 })}
      ${icon(cx + w - 20, cy + 52, 12, theme.textMuted, ICONS.expand)}
      ${renderCardDismissButton(cx + w - 12, cy + 12, 'card', theme)}
    </g>`,
  };
}

/**
 * Renders a real image thumbnail card (74×74, rx=10) with pure vector UI/photo scenes.
 */
function renderImageAttachmentCard(cx, cy, att, theme, clipId) {
  const w = 74;
  const h = 74;
  const clipDef = `<clipPath id="${clipId}"><rect x="${cx}" y="${cy}" width="${w}" height="${h}" rx="10"/></clipPath>`;

  let artwork = '';
  if (att.scene === 'light-ui') {
    artwork = `
      <rect x="${cx}" y="${cy}" width="${w}" height="${h}" fill="#eef3f9"/>
      <rect x="${cx}" y="${cy}" width="${w}" height="14" fill="#ffffff"/>
      <circle cx="${cx + 8}" cy="${cy + 7}" r="2" fill="#f87171"/>
      <circle cx="${cx + 14}" cy="${cy + 7}" r="2" fill="#fbbf24"/>
      <circle cx="${cx + 20}" cy="${cy + 7}" r="2" fill="#34d399"/>
      <rect x="${cx + 6}" y="${cy + 20}" width="62" height="48" rx="5" fill="#ffffff" stroke="#cbd5e1" stroke-width="0.6"/>
      <rect x="${cx + 12}" y="${cy + 25}" width="26" height="4.5" rx="2" fill="#334155" fill-opacity="0.72"/>
      <rect x="${cx + 12}" y="${cy + 33}" width="18" height="3.2" rx="1.5" fill="#94a3b8" fill-opacity="0.7"/>
      <rect x="${cx + 13}" y="${cy + 50}" width="7.5" height="12" rx="2" fill="#bae6fd"/>
      <rect x="${cx + 24}" y="${cy + 45}" width="7.5" height="17" rx="2" fill="#38bdf8"/>
      <rect x="${cx + 35}" y="${cy + 39}" width="7.5" height="23" rx="2" fill="#0284c7"/>
      <rect x="${cx + 46}" y="${cy + 47}" width="7.5" height="15" rx="2" fill="#6366f1"/>
      <rect x="${cx + 57}" y="${cy + 42}" width="6.5" height="20" rx="2" fill="#0ea5e9"/>`;
  } else if (att.scene === 'photo') {
    artwork = `
      <rect x="${cx}" y="${cy}" width="${w}" height="${h}" fill="url(#photo-sunset-bg)"/>
      <circle cx="${cx + 23}" cy="${cy + 24}" r="10" fill="#fde68a" fill-opacity="0.9"/>
      <path d="M ${cx} ${cy + 54} L ${cx + 22} ${cy + 36} L ${cx + 41} ${cy + 51} L ${cx + 57} ${cy + 39} L ${cx + w} ${cy + 53} L ${cx + w} ${cy + h} L ${cx} ${cy + h} Z" fill="#0f2942" fill-opacity="0.78"/>
      <path d="M ${cx} ${cy + 61} L ${cx + 30} ${cy + 46} L ${cx + 52} ${cy + 58} L ${cx + w} ${cy + 50} L ${cx + w} ${cy + h} L ${cx} ${cy + h} Z" fill="#0b1b2d" fill-opacity="0.92"/>`;
  } else {
    artwork = `
      <rect x="${cx}" y="${cy}" width="${w}" height="${h}" fill="#111622"/>
      <rect x="${cx}" y="${cy}" width="${w}" height="13" fill="#181f2f"/>
      <circle cx="${cx + 8}" cy="${cy + 6.5}" r="1.8" fill="#ef4444" fill-opacity="0.85"/>
      <circle cx="${cx + 13.5}" cy="${cy + 6.5}" r="1.8" fill="#f59e0b" fill-opacity="0.85"/>
      <circle cx="${cx + 19}" cy="${cy + 6.5}" r="1.8" fill="#10b981" fill-opacity="0.85"/>
      <rect x="${cx + 7}" y="${cy + 19}" width="35" height="3.5" rx="1.6" fill="#38bdf8" fill-opacity="0.75"/>
      <rect x="${cx + 7}" y="${cy + 26.5}" width="52" height="3.2" rx="1.5" fill="#94a3b8" fill-opacity="0.48"/>
      <rect x="${cx + 5}" y="${cy + 33}" width="64" height="15" rx="3.5" fill="#ef4444" fill-opacity="0.22"/>
      <rect x="${cx + 7}" y="${cy + 36.5}" width="3" height="8" rx="1.5" fill="#f87171"/>
      <rect x="${cx + 13}" y="${cy + 37.5}" width="44" height="3" rx="1.4" fill="#fca5a5"/>
      <rect x="${cx + 13}" y="${cy + 42.5}" width="30" height="2.6" rx="1.2" fill="#fecaca" fill-opacity="0.75"/>
      <rect x="${cx + 7}" y="${cy + 53.5}" width="48" height="3" rx="1.4" fill="#64748b" fill-opacity="0.55"/>
      <rect x="${cx + 7}" y="${cy + 60.5}" width="29" height="3" rx="1.4" fill="#34d399" fill-opacity="0.68"/>`;
  }

  const ringStroke = theme.slug === 'dark' ? '#ffffff' : '#0f1720';
  const ringOp = theme.slug === 'dark' ? '0.14' : '0.11';

  return {
    width: w,
    clipDef,
    svg: `<g>
      <g clip-path="url(#${clipId})">${artwork}</g>
      <rect x="${cx + 0.375}" y="${cy + 0.375}" width="${w - 0.75}" height="${h - 0.75}" rx="9.7" fill="none" stroke="${ringStroke}" stroke-opacity="${ringOp}" stroke-width="0.75"/>
      ${renderCardDismissButton(cx + w - 12, cy + 12, 'media', theme)}
    </g>`,
  };
}

/**
 * Renders a real video frame thumbnail card (106×74, rx=10) with centered play button & 11px duration pill.
 */
function renderVideoAttachmentCard(cx, cy, att, theme, clipId) {
  const w = 106;
  const h = 74;
  const clipDef = `<clipPath id="${clipId}"><rect x="${cx}" y="${cy}" width="${w}" height="${h}" rx="10"/></clipPath>`;
  const duration = att.duration ?? '0:18';
  const ringStroke = theme.slug === 'dark' ? '#ffffff' : '#0f1720';
  const ringOp = theme.slug === 'dark' ? '0.16' : '0.12';

  const frameArtwork = `
    <rect x="${cx}" y="${cy}" width="${w}" height="${h}" fill="url(#video-frame-bg)"/>
    <rect x="${cx + 6}" y="${cy + 8}" width="94" height="58" rx="5" fill="#0c111d" stroke="#ffffff" stroke-opacity="0.1" stroke-width="0.6"/>
    <rect x="${cx + 6}" y="${cy + 8}" width="20" height="58" rx="5" fill="#131a2a"/>
    <rect x="${cx + 10}" y="${cy + 15}" width="11" height="3.2" rx="1.5" fill="#64748b" fill-opacity="0.6"/>
    <rect x="${cx + 10}" y="${cy + 22.5}" width="9" height="3.2" rx="1.5" fill="#38bdf8" fill-opacity="0.75"/>
    <rect x="${cx + 10}" y="${cy + 30}" width="11" height="3.2" rx="1.5" fill="#64748b" fill-opacity="0.4"/>
    <rect x="${cx + 31}" y="${cy + 14}" width="42" height="4.2" rx="2" fill="#e2e8f0" fill-opacity="0.75"/>
    <rect x="${cx + 31}" y="${cy + 22.5}" width="62" height="17" rx="3.5" fill="#1e293b" stroke="#38bdf8" stroke-opacity="0.4" stroke-width="0.7"/>
    <rect x="${cx + 36}" y="${cy + 28}" width="34" height="3.2" rx="1.5" fill="#7dd3fc" fill-opacity="0.8"/>
    <rect x="${cx + 36}" y="${cy + 33.5}" width="46" height="2.6" rx="1.2" fill="#94a3b8" fill-opacity="0.5"/>
    <rect x="${cx + 31}" y="${cy + 45}" width="50" height="3.2" rx="1.5" fill="#64748b" fill-opacity="0.55"/>
    <rect x="${cx + 31}" y="${cy + 52}" width="35" height="3.2" rx="1.5" fill="#64748b" fill-opacity="0.4"/>
    <rect x="${cx}" y="${cy}" width="${w}" height="${h}" fill="url(#video-scrim)"/>`;

  const playCx = cx + w / 2;
  const playCy = cy + h / 2 - 2;

  return {
    width: w,
    clipDef,
    svg: `<g>
      <g clip-path="url(#${clipId})">${frameArtwork}</g>
      <rect x="${cx + 0.375}" y="${cy + 0.375}" width="${w - 0.75}" height="${h - 0.75}" rx="9.7" fill="none" stroke="${ringStroke}" stroke-opacity="${ringOp}" stroke-width="0.75"/>
      <circle cx="${playCx}" cy="${playCy}" r="13" fill="#0b0f17" fill-opacity="0.6" stroke="#ffffff" stroke-opacity="0.5" stroke-width="0.85"/>
      ${icon(playCx - 4.8, playCy - 6, 12, '#ffffff', ICONS.play)}
      <rect x="${cx + 6}" y="${cy + h - 22}" width="38" height="16" rx="4.5" fill="#0b0f17" fill-opacity="0.76"/>
      ${text(cx + 25, cy + h - 10.5, duration, { fill: '#ffffff', size: 11, font: MONO, weight: 600, anchor: 'middle' })}
      ${renderCardDismissButton(cx + w - 12, cy + 12, 'media', theme)}
    </g>`,
  };
}

/**
 * Renders a structured non-media file card (174×74, rx=10) aligned to the unified 74px baseline.
 */
function renderFileAttachmentCard(cx, cy, att, theme, clipId) {
  const w = 174;
  const h = 74;
  const bg = theme.slug === 'dark' ? '#1b202b' : '#f6f8fb';
  const tileBg = theme.slug === 'dark' ? '#12263a' : '#e6f4fe';
  const tileFg = theme.slug === 'dark' ? '#38bdf8' : '#0284c7';
  const clipDef = `<clipPath id="${clipId}"><rect x="${cx + 56}" y="${cy + 14}" width="${w - 82}" height="${h - 24}" rx="2"/></clipPath>`;

  return {
    width: w,
    clipDef,
    svg: `<g>
      <rect x="${cx}" y="${cy}" width="${w}" height="${h}" rx="10" fill="${bg}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.slug === 'dark' ? '0.11' : '0.1'}" stroke-width="0.75"/>
      <rect x="${cx + 10}" y="${cy + 17}" width="40" height="40" rx="8.5" fill="${tileBg}"/>
      ${icon(cx + 20, cy + 27, 20, tileFg, ICONS.fileCode)}
      <g clip-path="url(#${clipId})">
        ${text(cx + 58, cy + 34, att.name, { fill: theme.text, size: 13, font: MONO, weight: 500 })}
        ${text(cx + 58, cy + 52, att.meta ?? 'CSS · 4.2 KB', { fill: theme.textMuted, size: 12 })}
      </g>
      ${renderCardDismissButton(cx + w - 12, cy + 12, 'card', theme)}
    </g>`,
  };
}

function renderQuotaRing(cx, cy, ratio, theme, opts = {}) {
  const { r = 8, strokeW = 2.2 } = opts;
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
  return `<g id="额度圆环_${Math.round(clamped * 100)}pct">
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${trackColor}" stroke-opacity="${trackOp}" stroke-width="${strokeW}"/>
    ${arc}
  </g>`;
}

function renderVariableComposerAction(mode, innerX, innerW, toolbarY, theme, quotaRatio) {
  const ratio = quotaRatio ?? (mode === 'empty' ? 0 : mode === 'running' ? 0.64 : 0.38);
  const centerY = toolbarY + 23;
  const sendCx = innerX + innerW - 24;

  if (mode === 'empty') {
    return `
      ${renderQuotaRing(sendCx - 34, centerY, ratio, theme)}
      <g opacity="0.4">
        <circle cx="${sendCx}" cy="${centerY}" r="15" fill="${theme.actionFill}"/>
        ${icon(sendCx - 8, centerY - 8, 16, theme.actionText, ICONS.arrowUp)}
      </g>`;
  }
  if (mode === 'running') {
    const queueW = 74;
    const queueX = sendCx - 15 - 10 - queueW;
    return `
      ${renderQuotaRing(queueX - 20, centerY, ratio, theme)}
      <rect x="${queueX}" y="${centerY - 14}" width="${queueW}" height="28" rx="14" fill="${theme.selection}" fill-opacity="${theme.selectionOp}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.75"/>
      ${text(queueX + queueW / 2, centerY + 4.5, 'Queue', { fill: theme.text, size: 12.5, weight: 500, anchor: 'middle' })}
      <circle cx="${sendCx}" cy="${centerY}" r="15" fill="${theme.actionFill}"/>
      <rect x="${sendCx - 5}" y="${centerY - 5}" width="10" height="10" rx="2" fill="${theme.actionText}"/>`;
  }
  return `
      ${renderQuotaRing(sendCx - 34, centerY, ratio, theme)}
      <circle cx="${sendCx}" cy="${centerY}" r="15" fill="${theme.actionFill}"/>
      ${icon(sendCx - 8, centerY - 8, 16, theme.actionText, ICONS.arrowUp)}`;
}

function renderAttachmentRow(attachments, innerX, slotY, id, theme) {
  let chipX = innerX + 14;
  const localClips = [];
  const chipParts = attachments.map((att, idx) => {
    const attClipId = `clip-att-${theme.slug}-${id}-${idx}`;
    let rendered;
    if (att.kind === 'pasted') {
      rendered = renderPastedAttachmentCard(chipX, slotY, att, theme, attClipId);
    } else if (att.kind === 'image') {
      rendered = renderImageAttachmentCard(chipX, slotY, att, theme, attClipId);
    } else if (att.kind === 'video') {
      rendered = renderVideoAttachmentCard(chipX, slotY, att, theme, attClipId);
    } else {
      rendered = renderFileAttachmentCard(chipX, slotY, att, theme, attClipId);
    }
    if (rendered.clipDef) {
      localClips.push(rendered.clipDef);
    }
    chipX += rendered.width + 10;
    return rendered.svg;
  });
  return {
    svg: `<g id="${id}_附件栏">${chipParts.join('\n')}</g>`,
    clips: localClips,
  };
}

function renderComposerToolbar(id, innerX, innerW, toolbarY, mode, theme, quotaRatio) {
  const actionSvg = renderVariableComposerAction(mode, innerX, innerW, toolbarY, theme, quotaRatio);
  const btnY = toolbarY + 9;
  const pillX = innerX + 66;
  const pillY = toolbarY + 8;
  return `<g id="${id}_底部工具栏">
    <rect x="${innerX + 8}" y="${btnY}" width="28" height="28" rx="6" fill="none"/>
    ${icon(innerX + 14, btnY + 6, 16, theme.textMuted, ICONS.plus)}
    <rect x="${innerX + 34}" y="${btnY}" width="28" height="28" rx="6" fill="none"/>
    ${icon(innerX + 40, btnY + 6, 16, theme.textMuted, ICONS.at)}
    <rect x="${pillX}" y="${pillY}" width="208" height="30" rx="8" fill="${theme.selection}" fill-opacity="${theme.selectionSoftOp}"/>
    ${claudeBrandIcon(pillX + 9, pillY + 7, 16, theme.claude, 1)}
    ${text(pillX + 31, pillY + 20, 'Claude Sonnet 4.6', { fill: theme.text, size: 13.5, weight: 500 })}
    ${text(pillX + 165, pillY + 20, 'High', { fill: theme.textMuted, size: 13 })}
    ${actionSvg}
  </g>`;
}

/**
 * Renders a variable-height double-layer composer dock anchored at (x, y) for Mac 14" scale.
 */
function renderVariableComposer(opts) {
  const {
    id,
    x,
    y,
    w,
    theme,
    editorH,
    lines = [],
    placeholder = '',
    active = false,
    singleLayer = false,
    scrollable = false,
    scrollTopFade = false,
    scrollThumbRatio = 0.65,
    scrollThumbHeight = 60,
    quotes = [],
    showQuotePanel = false,
    attachments = [],
    mode = 'ready',
    quotaRatio,
    clipId = '',
  } = opts;

  const {
    trayHeaderH,
    innerPadTop,
    toolbarH,
    innerPadBottom,
    quoteH,
    quoteGap,
    attachH,
    attachGap,
  } = COMPOSER_METRICS;

  const qTotal = quotes.length > 0 ? quoteH + quoteGap : 0;
  const aTotal = attachments.length > 0 ? attachH + attachGap : 0;
  const innerH = innerPadTop + qTotal + aTotal + editorH + toolbarH;
  const totalH = singleLayer ? innerH : trayHeaderH + innerH + innerPadBottom;

  const innerX = singleLayer ? x : x + 4;
  const innerY = singleLayer ? y : y + trayHeaderH;
  const innerW = singleLayer ? w : w - 8;

  let slotY = innerY + innerPadTop;
  let extraSvg = '';
  let overlaySvg = '';
  const localClips = [];

  if (quotes.length > 0) {
    const qx = innerX + 14;
    const pill = renderQuotePill(qx, slotY, quotes.length, showQuotePanel, theme);
    extraSvg += `<g id="${id}_引用胶囊">${pill.svg}</g>`;
    if (showQuotePanel) {
      overlaySvg += renderQuoteHoverPanel(qx, slotY, quotes, theme);
    }
    slotY += quoteH + quoteGap;
  }

  if (attachments.length > 0) {
    const row = renderAttachmentRow(attachments, innerX, slotY, id, theme);
    extraSvg += row.svg;
    localClips.push(...row.clips);
    slotY += attachH + attachGap;
  }

  const editorY = slotY;
  const editorX = innerX + 16;
  const lineStep = 22.5;
  const startOffset = scrollTopFade ? 13 : 16;

  const editorContent = placeholder
    ? text(editorX, editorY + 16, placeholder, { fill: theme.textMuted, size: 14, opacity: '0.76' })
    : lines
        .map((line, i) =>
          renderStyledLine(editorX, editorY + startOffset + i * lineStep, line, theme),
        )
        .join('\n');

  const clippedEditor = clipId
    ? `<g clip-path="url(#${clipId})">${editorContent}</g>`
    : editorContent;

  const topFadeOverlay = scrollTopFade
    ? `<rect x="${innerX + 2}" y="${editorY - 1}" width="${innerW - 14}" height="18" fill="url(#scroll-fade-top-${theme.slug})"/>`
    : '';

  const scrollbarFill = theme.slug === 'dark' ? '#ffffff' : '#0f1720';
  const scrollbarOp = theme.slug === 'dark' ? '0.22' : '0.18';
  const trackOp = theme.slug === 'dark' ? '0.06' : '0.045';
  const thumbTop = Math.round(editorY + 4 + (editorH - 8 - scrollThumbHeight) * scrollThumbRatio);
  const scrollbarSvg = scrollable
    ? `<rect x="${innerX + innerW - 7}" y="${editorY + 4}" width="3" height="${editorH - 8}" rx="1.5" fill="${scrollbarFill}" fill-opacity="${trackOp}"/>
       <rect x="${innerX + innerW - 7}" y="${thumbTop}" width="3" height="${scrollThumbHeight}" rx="1.5" fill="${scrollbarFill}" fill-opacity="${scrollbarOp}"/>`
    : '';

  const toolbarY = innerY + innerH - toolbarH;
  const toolbarSvg = renderComposerToolbar(id, innerX, innerW, toolbarY, mode, theme, quotaRatio);

  if (clipId) {
    localClips.push(
      `<clipPath id="${clipId}"><rect x="${innerX + 2}" y="${editorY - 1}" width="${innerW - 16}" height="${editorH + 2}" rx="2"/></clipPath>`,
    );
  }

  const bodySvg = singleLayer
    ? `<g id="${id}_单层输入卡片">
        ${renderSingleLayerComposerRect(x, y, w, totalH, 15, theme, active)}
        ${extraSvg}
        ${clippedEditor}
        ${topFadeOverlay}
        ${scrollbarSvg}
        ${toolbarSvg}
      </g>`
    : `${renderComposerTrayRect(x, y, w, totalH, 18, theme)}
      <g id="${id}_顶部上下文栏">
        ${icon(x + 18, y + 11.5, 15, theme.textMuted, ICONS.folder)}
        ${text(x + 39, y + 23.5, 'new-multica', { fill: theme.textMuted, size: 13 })}
        ${icon(x + 134, y + 11.5, 15, theme.textMuted, ICONS.gitBranch)}
        ${text(x + 155, y + 23.5, 'codex/devin-ui-architecture', { fill: theme.textMuted, size: 13, font: MONO })}
      </g>
      <g id="${id}_内层输入卡片">
        ${renderComposerCardRect(innerX, innerY, innerW, innerH, 14, theme, active)}
        ${extraSvg}
        ${clippedEditor}
        ${topFadeOverlay}
        ${scrollbarSvg}
        ${toolbarSvg}
      </g>`;

  return {
    totalH,
    innerH,
    editorY,
    editorH,
    clipDef: localClips.join('\n'),
    svg: `<g id="${id}">
      ${bodySvg}
      ${overlaySvg}
    </g>`,
  };
}

function renderHeightRuler(x, y1, y2, theme, isMax = false) {
  const color = isMax ? theme.warnText : theme.ruler;
  const midY = (y1 + y2) / 2;
  return `<g opacity="0.88">
    <line x1="${x}" y1="${y1}" x2="${x}" y2="${y2}" stroke="${color}" stroke-width="1.1" stroke-dasharray="${isMax ? 'none' : '2.5 2.5'}"/>
    <line x1="${x - 4}" y1="${y1}" x2="${x + 4}" y2="${y1}" stroke="${color}" stroke-width="1.1"/>
    <line x1="${x - 4}" y1="${y2}" x2="${x + 4}" y2="${y2}" stroke="${color}" stroke-width="1.1"/>
    <circle cx="${x}" cy="${midY}" r="2.2" fill="${color}"/>
  </g>`;
}

function renderAnatomyCard(fx, fy, cardW, cardH, theme) {
  const isDark = theme.slug === 'dark';
  const rows = [
    {
      label: 'Pre-send draft (2-layer)',
      value: 'r18 / r14 · 38px context strip · 13px / 15px',
      note: 'Centered w/ welcome hero before first send; workspace & branch tray',
    },
    {
      label: 'Post-send active (1-layer)',
      value: 'r15 single card · 46px toolbar · 30px model & send',
      note: 'Collapses to 1 unified surface after send (shared w/ Task Board)',
    },
    {
      label: 'Short → auto-grow up',
      value: '14px / 22.5px · min-h 52px → 98px → 176px',
      note: 'Zero jump on 1–2 lines; bottom-anchored upward field-sizing growth',
    },
    {
      label: 'Max-height scroll (9+)',
      value: 'MAX 204px (~9 lines) · 308px (2L) / 264px (1L)',
      note: '18px soft top fade + 3px slim scrollbar; toolbar remains pinned',
    },
    {
      label: 'Quotes (pill + panel)',
      value: '32px pill (13px / 15px icon) · 464px hover panel',
      note: '13px excerpt titles & 12px previews; jump or dismiss per quote',
    },
    {
      label: 'Pasted text (GPT card)',
      value: '≥ 5,000 chars → 196×74 card (11.5px + PASTED)',
      note: '3-line faded preview + 11px PASTED badge + 12px expand & dismiss',
    },
    {
      label: 'Media & file cards',
      value: 'Img 74×74 · Video 106×74 · File 174×74 (74px)',
      note: 'Unified 74px height row; 18px dismiss circle with 12px × glyph',
    },
  ];

  const chartX = fx + 20;
  const chartY = fy + 50;
  const chartW = cardW - 40;
  const chartH = 104;

  const bars = [
    { name: '0–30 chars', h: 20, val: '52px', max: false },
    { name: '120 chars', h: 32, val: '98px', max: false },
    { name: '290 chars', h: 48, val: '176px', max: false },
    { name: '500+ chars', h: 56, val: 'MAX 204px', max: true },
  ];

  const barW = 132;
  const barGap = 24;
  const startX = chartX + 34;
  const baseY = chartY + chartH - 22;

  const barsSvg = bars
    .map((b, i) => {
      const bx = startX + i * (barW + barGap);
      const by = baseY - b.h;
      const fill = b.max ? theme.warnBg : theme.rulerBg;
      const stroke = b.max ? theme.warnText : theme.ruler;
      return `<rect x="${bx}" y="${by}" width="${barW}" height="${b.h}" rx="5.5" fill="${fill}" stroke="${stroke}" stroke-opacity="0.45" stroke-width="1"/>
        ${text(bx + barW / 2, by + Math.min(b.h - 5.5, 16), b.val, { fill: stroke, size: 11.5, font: MONO, weight: 600, anchor: 'middle' })}
        ${text(bx + barW / 2, baseY + 15.5, b.name, { fill: theme.textMuted, size: 12, anchor: 'middle' })}`;
    })
    .join('\n');

  const maxLineY = baseY - 60;
  const rowsStartY = chartY + chartH + 22;
  const rowStep = 40;

  const rowsSvg = rows
    .map((r, i) => {
      const ry = rowsStartY + i * rowStep;
      const divider =
        i > 0
          ? `<line x1="${fx + 20}" y1="${ry - 11}" x2="${fx + cardW - 20}" y2="${ry - 11}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>`
          : '';
      return `${divider}
        ${text(fx + 20, ry + 6, r.label, { fill: theme.text, size: 12.5, weight: 600 })}
        ${text(fx + cardW - 20, ry + 6, r.value, { fill: i === 3 ? theme.warnText : theme.rulerText, size: 12, font: MONO, weight: 500, anchor: 'end' })}
        ${text(fx + 20, ry + 23, r.note, { fill: theme.textMuted, size: 12 })}`;
    })
    .join('\n');

  return `<g id="状态08_尺寸标尺与高度规则">
    <rect x="${fx}" y="${fy}" width="${cardW}" height="${cardH}" rx="12" fill="${theme.canvas}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="1"/>
    ${text(fx + 20, fy + 30, '08 · Height progression & boundary spec', { fill: theme.text, size: 14, weight: 600 })}
    ${renderBadgePill(fx + cardW - 20, fy + 13, 'SPEC · 1:1', theme.rulerBg, theme.rulerText)}

    <rect x="${chartX}" y="${chartY}" width="${chartW}" height="${chartH}" rx="8" fill="${theme.composerTray}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    <line x1="${chartX + 12}" y1="${maxLineY}" x2="${chartX + chartW - 12}" y2="${maxLineY}" stroke="${theme.warnText}" stroke-opacity="${isDark ? '0.45' : '0.55'}" stroke-width="1" stroke-dasharray="3 3"/>
    ${text(chartX + chartW - 14, maxLineY - 5, 'MAX 204px cap line', { fill: theme.warnText, size: 11.5, font: MONO, anchor: 'end' })}
    ${barsSvg}
    ${rowsSvg}
  </g>`;
}

function buildSectionAConfigs(theme) {
  return [
    {
      id: '阶梯01_空态与短输入',
      col: 0,
      row: 0,
      title: '01 · Empty / short input (1–2 lines · ~25 chars)',
      badge: 'Editor 52px · Total 156px',
      badgeTone: 'info',
      editorH: 52,
      active: true,
      mode: 'ready',
      lines: [['Soften the tray hairline.', { kind: 'caret' }]],
    },
    {
      id: '阶梯02_中等输入自动拉高',
      col: 1,
      row: 0,
      title: '02 · Medium input auto-grow (4 lines · ~120 chars)',
      badge: 'Editor 98px (+46px) · Total 202px',
      badgeTone: 'info',
      editorH: 98,
      active: true,
      mode: 'ready',
      lines: [
        ['Update the composer hierarchy to match Mac 14" scale:'],
        ['1. Outer context tray uses a 38px strip with soft elevation'],
        ['2. Inner card uses shared .ring-shadow-composer (no outline)'],
        [
          '3. Verify contrast in ',
          { kind: 'mention', text: '@tokens.css' },
          ' for light & dark themes',
          { kind: 'caret' },
        ],
      ],
    },
    {
      id: '阶梯03_长输入逼近上限',
      col: 0,
      row: 1,
      title: '03 · Long input growing (7–8 lines · ~290 chars)',
      badge: 'Editor 176px (+124px) · Near cap',
      badgeTone: 'info',
      editorH: 176,
      active: true,
      mode: 'ready',
      lines: [
        ['Refactor the desktop composer into an auto-sizing composite:'],
        [
          '- Keep default editor at ',
          { kind: 'code', text: 'min-h: 52px' },
          ' (~2 lines) with zero jump',
        ],
        [
          '- Expand smoothly upward via ',
          { kind: 'code', text: 'field-sizing: content' },
          ' as text grows',
        ],
        ['- Keep bottom 46px toolbar pinned while top 38px context rises'],
        [
          '- Keep quote pill ',
          { kind: 'mention', text: '@composer-quote-pill.tsx' },
          ' outside editor cap',
        ],
        ['- Hide scrollbar before max height so long prompts stay legible'],
        ['- Add light & dark Storybook height-ladder cases after edits', { kind: 'caret' }],
      ],
    },
    {
      id: '阶梯04_超出最大高度锁高滚动',
      col: 1,
      row: 1,
      title: '04 · Max-height cap & scroll (12+ lines · 500+ chars)',
      badge: 'MAX 204px · Inner scroll',
      badgeTone: 'warn',
      editorH: 204,
      active: true,
      scrollable: true,
      scrollTopFade: true,
      scrollThumbRatio: 0.72,
      scrollThumbHeight: 66,
      clipId: `clip-overflow-${theme.slug}`,
      mode: 'ready',
      lines: [
        ['- Verify crisp 0.5px shadow rings on Windows & macOS HiDPI screens'],
        ['- Ensure IME Enter never triggers send; Cmd+Enter still submits'],
        ['- Lock outer height once editor reaches ', { kind: 'code', text: 'max-h-51 (204px)' }],
        [
          '- Enable inner vertical scroll (',
          { kind: 'code', text: 'overscroll-contain' },
          ') with no bleed',
        ],
        ['- Render a subtle 18px top fade whenever scrolled away from top'],
        ['- Use a 3px muted scrollbar track to avoid harsh visual splits'],
        [
          '- Collapse pastes ≥ 5,000 chars or 1,000 lines into ',
          { kind: 'code', text: 'PASTED' },
          ' card',
        ],
        ['- Keep ≥ 45% transcript height visible at 1440×900 baseline'],
        [
          '- Update ',
          { kind: 'mention', text: '@message-composer.tsx' },
          ' and ',
          { kind: 'mention', text: '@textarea.tsx' },
          ' tests',
          { kind: 'caret' },
        ],
      ],
    },
  ];
}

function buildSectionBCards(secBY, cardW, cardBH, gap, podW, podX, bottomPad, theme, clips) {
  // Card 05: GPT-style Pasted Text card + Rendered Image + Rendered Video + Structured File card
  const fx05 = 0;
  const fy05 = secBY;
  const comp05EditorH = 52;
  const comp05Attachments = [
    {
      kind: 'pasted',
      mono: true,
      badge: 'PASTED',
      meta: '6,420 chars',
      previewLines: ['FAIL composer.spec.ts', 'TimeoutError: snapshot', 'exceeded 30000ms wait…'],
    },
    { kind: 'image', scene: 'dark-terminal' },
    { kind: 'video', duration: '0:18' },
    { kind: 'file', name: 'tokens.css', meta: 'CSS · 4.2 KB' },
  ];
  const comp05TotalH = computeComposerHeight({
    editorH: comp05EditorH,
    attachments: comp05Attachments,
  });
  const comp05Y = fy05 + cardBH - bottomPad - comp05TotalH;
  const comp05 = renderVariableComposer({
    id: '状态05_粘贴卡片与媒体渲染',
    x: fx05 + podX,
    y: comp05Y,
    w: podW,
    theme,
    editorH: comp05EditorH,
    active: true,
    attachments: comp05Attachments,
    lines: [
      [
        'Using the pasted CI log, screenshot, 18s repro clip, and ',
        { kind: 'code', text: 'tokens.css' },
        ',',
      ],
      ['find the Storybook timeout cause and verify 74px card alignment.', { kind: 'caret' }],
    ],
  });
  if (comp05.clipDef) {
    clips.push(comp05.clipDef);
  }

  // Card 06: Quote capsule pill (no inline content) + floating Hover Panel
  const fx06 = cardW + gap;
  const fy06 = secBY;
  const comp06EditorH = 52;
  const comp06Quotes = [
    {
      source: 'Previous reply · Selected excerpt',
      line1: 'Collapse to a single-layer card once a message has been sent,',
      line2: 'keeping zero focus outline across every input and composer.',
    },
    {
      source: 'Step 02 · Attachment spec decision',
      line1: 'Render image and video thumbnails inline at a unified 74px',
      line2: 'height; use structured file cards only for non-media files.',
    },
  ];
  const comp06TotalH = computeComposerHeight({
    editorH: comp06EditorH,
    quotes: comp06Quotes,
    singleLayer: true,
  });
  const comp06Y = fy06 + cardBH - bottomPad - comp06TotalH;
  const comp06 = renderVariableComposer({
    id: '状态06_引用胶囊与Hover面板',
    x: fx06 + podX,
    y: comp06Y,
    w: podW,
    theme,
    editorH: comp06EditorH,
    active: true,
    singleLayer: true,
    quotes: comp06Quotes,
    showQuotePanel: true,
    lines: [
      [
        'Apply both quoted decisions to ',
        { kind: 'mention', text: '@packages/ui' },
        ' and add light/dark',
      ],
      ['Storybook states, keeping quotes collapsed in the pill.', { kind: 'caret' }],
    ],
  });
  if (comp06.clipDef) {
    clips.push(comp06.clipDef);
  }

  // Card 07: Running state + multi-line queued follow-up (post-send single-layer, 4-line / 98px ladder)
  const fx07 = 0;
  const fy07 = secBY + cardBH + gap;
  const comp07EditorH = 98;
  const comp07TotalH = computeComposerHeight({ editorH: comp07EditorH, singleLayer: true });
  const comp07Y = fy07 + cardBH - bottomPad - comp07TotalH;
  const comp07 = renderVariableComposer({
    id: '状态07_运行中多行排队',
    x: fx07 + podX,
    y: comp07Y,
    w: podW,
    theme,
    editorH: comp07EditorH,
    active: true,
    singleLayer: true,
    mode: 'running',
    lines: [
      ['Once this pass finishes, run ', { kind: 'code', text: 'pnpm typecheck' }, ' and'],
      ['the UI boundary checks across ', { kind: 'mention', text: '@packages/ui' }, ':'],
      ['- Verify light & dark ring contrast at 2x scale'],
      ['- Fix any violations without pausing to ask.', { kind: 'caret' }],
    ],
  });

  // Card 08: Anatomy & Spec sheet
  const fx08 = cardW + gap;
  const fy08 = secBY + cardBH + gap;
  const card08Svg = renderAnatomyCard(fx08, fy08, cardW, cardBH, theme);

  return `
    <g id="状态05_粘贴卡片与媒体渲染_卡片">
      <rect x="${fx05}" y="${fy05}" width="${cardW}" height="${cardBH}" rx="12" fill="${theme.canvas}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="1"/>
      ${text(fx05 + 20, fy05 + 30, '05 · Pasted text (GPT card) + image / video / file', { fill: theme.text, size: 14, weight: 600 })}
      ${renderBadgePill(fx05 + cardW - 20, fy05 + 13, 'VISUAL CARDS · 74px', theme.rulerBg, theme.rulerText)}
      ${renderGhostTranscript(fx05 + podX, fy05 + 56, podW, theme)}
      ${comp05.svg}
    </g>

    <g id="状态06_引用胶囊与Hover面板_卡片">
      <rect x="${fx06}" y="${fy06}" width="${cardW}" height="${cardBH}" rx="12" fill="${theme.canvas}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="1"/>
      ${text(fx06 + 20, fy06 + 30, '06 · Thread quotes (post-send 1-layer + hover panel)', { fill: theme.text, size: 14, weight: 600 })}
      ${renderBadgePill(fx06 + cardW - 20, fy06 + 13, '1-LAYER · HOVER PANEL', theme.rulerBg, theme.rulerText)}
      ${renderGhostTranscript(fx06 + podX, fy06 + 56, podW, theme)}
      ${comp06.svg}
    </g>

    <g id="状态07_运行中多行排队_卡片">
      <rect x="${fx07}" y="${fy07}" width="${cardW}" height="${cardBH}" rx="12" fill="${theme.canvas}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="1"/>
      ${text(fx07 + 20, fy07 + 30, '07 · Running follow-up (post-send 1-layer · Queue / Stop)', { fill: theme.text, size: 14, weight: 600 })}
      ${renderBadgePill(fx07 + cardW - 20, fy07 + 13, '1-LAYER · RUNNING', theme.rulerBg, theme.rulerText)}
      ${renderGhostTranscript(fx07 + podX, fy07 + 56, podW, theme)}
      <circle cx="${fx07 + podX + 18}" cy="${comp07Y - 24}" r="3.8" fill="${theme.accent}"/>
      ${text(fx07 + podX + 30, comp07Y - 19.5, 'Updating packages/ui/src/tokens.css and unit tests…', { fill: theme.textMuted, size: 12 })}
      ${comp07.svg}
    </g>

    ${card08Svg}`;
}

function buildThemeBoard(theme) {
  const boardW = 1440;
  const cardW = 708;
  const gap = 24;
  const podW = 648;
  const podX = 22;
  const clips = [];

  const headerH = 82;
  const secATitleY = headerH + 20;
  const secAY = secATitleY + 18;
  const cardAH = 420;
  const bottomPad = 24;

  const stepConfigs = buildSectionAConfigs(theme);
  const secACards = stepConfigs
    .map((cfg) => {
      const fx = cfg.col * (cardW + gap);
      const fy = secAY + cfg.row * (cardAH + gap);
      const totalH = computeComposerHeight({ editorH: cfg.editorH });
      const podY = fy + cardAH - bottomPad - totalH;

      const comp = renderVariableComposer({
        id: cfg.id,
        x: fx + podX,
        y: podY,
        w: podW,
        theme,
        editorH: cfg.editorH,
        lines: cfg.lines,
        active: cfg.active,
        scrollable: cfg.scrollable,
        scrollTopFade: cfg.scrollTopFade,
        scrollThumbRatio: cfg.scrollThumbRatio,
        scrollThumbHeight: cfg.scrollThumbHeight,
        clipId: cfg.clipId,
        mode: cfg.mode,
      });

      if (comp.clipDef) {
        clips.push(comp.clipDef);
      }

      const ghostY = fy + 56;
      const ghostAvailable = podY - ghostY > 58;
      const rulerX = fx + podX + podW + 18;
      const badgeBg = cfg.badgeTone === 'warn' ? theme.warnBg : theme.rulerBg;
      const badgeFg = cfg.badgeTone === 'warn' ? theme.warnText : theme.rulerText;

      return `<g id="${cfg.id}_卡片">
        <rect x="${fx}" y="${fy}" width="${cardW}" height="${cardAH}" rx="12" fill="${theme.canvas}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="1"/>
        ${text(fx + 20, fy + 30, cfg.title, { fill: theme.text, size: 14, weight: 600 })}
        ${renderBadgePill(fx + cardW - 20, fy + 13, cfg.badge, badgeBg, badgeFg)}
        ${ghostAvailable ? renderGhostTranscript(fx + podX, ghostY, podW, theme) : ''}
        ${comp.svg}
        ${renderHeightRuler(rulerX, comp.editorY, comp.editorY + comp.editorH, theme, cfg.badgeTone === 'warn')}
      </g>`;
    })
    .join('\n');

  const secBTitleY = secAY + 2 * cardAH + gap + 38;
  const secBY = secBTitleY + 18;
  const cardBH = 472;
  const secBPodX = Math.round((cardW - podW) / 2); // 30px symmetric horizontal centering
  const secBCards = buildSectionBCards(
    secBY,
    cardW,
    cardBH,
    gap,
    podW,
    secBPodX,
    bottomPad,
    theme,
    clips,
  );

  const totalH = secBY + 2 * cardBH + gap + 32;
  const themeLabel = theme.slug === 'light' ? 'Light Mode' : 'Dark Mode';

  return {
    width: boardW,
    height: totalH,
    clipDefs: clips.join('\n'),
    body: `
      <rect x="0" y="0" width="${boardW}" height="${totalH}" rx="16" fill="${theme.shell}"/>
      <g id="专项页头_${theme.slug}">
        ${text(24, 38, 'BatonAI Composer Spec v6 · Mac 14" Scale (1440×900 Baseline)', { fill: theme.text, size: 20, weight: 600 })}
        ${text(24, 62, '14px / 22.5px editor · min-h 52px → MAX 204px upward growth with scroll · 74px GPT pasted / media cards · 32px quote pill + 464px hover panel', { fill: theme.textMuted, size: 13 })}
        ${renderBadgePill(boardW - 24, 20, themeLabel, theme.canvas, theme.text, 'end', 12)}
      </g>

      <g id="分区A_字符数量与高度渐进_${theme.slug}">
        ${text(20, secATitleY, 'A · Character length & height progression (bottom-anchored auto-grow → MAX 204px scroll)', { fill: theme.textMuted, size: 12, weight: 600 })}
        ${secACards}
      </g>

      <g id="分区B_复合态与边界处理_${theme.slug}">
        ${text(20, secBTitleY, 'B · 74px pasted / media cards, 32px thread quote pill hover panel & engineering spec', { fill: theme.textMuted, size: 12, weight: 600 })}
        ${secBCards}
      </g>
    `,
  };
}

function buildSvg() {
  const light = buildThemeBoard(LIGHT);
  const dark = buildThemeBoard(DARK);
  const gap = 64;
  const totalW = light.width + gap + dark.width;
  const totalH = Math.max(light.height, dark.height);

  return {
    totalW,
    totalH,
    svg: `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}" viewBox="0 0 ${totalW} ${totalH}">
  <title>BatonAI Composer Spec v6 · Mac 14" Scale (1440×900 Baseline)</title>
  <defs>
    ${buildDefs()}
    ${light.clipDefs}
    ${dark.clipDefs}
  </defs>
  <g id="输入框专项_Light_Dark">
    <g id="输入框专项_亮色" transform="translate(0 0)">
      ${light.body}
    </g>
    <g id="输入框专项_暗色" transform="translate(${light.width + gap} 0)">
      ${dark.body}
    </g>
  </g>
</svg>
`,
  };
}

fs.mkdirSync(OUT_DIR, { recursive: true });
const { totalW, totalH, svg } = buildSvg();
const outPath = path.join(OUT_DIR, `batonai-composer-spec-v6-${totalW}x${totalH}.svg`);
fs.writeFileSync(outPath, svg, 'utf8');
process.stdout.write(
  `Written composer spec v6 SVG: ${outPath} (${Buffer.byteLength(svg)} bytes)\n`,
);
