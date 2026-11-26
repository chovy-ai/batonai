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
    size = 13,
    weight = 400,
    font = SANS,
    anchor = 'start',
    opacity,
  } = opts;
  const op = opacity !== undefined ? ` fill-opacity="${opacity}"` : '';
  return `<text x="${x}" y="${y}" fill="${fill}"${op} font-family="${font}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}">${esc(content)}</text>`;
}

function icon(x, y, size, color, descriptor, _strokeWidth, opacity) {
  return renderBatonIcon(x, y, size, color, descriptor, opacity);
}

function claudeBrandIcon(x, y, size, color, opacity = 1) {
  const scale = size / 24;
  const op = opacity < 1 ? ` fill-opacity="${opacity}"` : '';
  return `<g transform="translate(${x} ${y}) scale(${scale.toFixed(5)})"><path d="${CLAUDE_PATH_D}" fill="${color}"${op}/></g>`;
}

function buildDefs() {
  return `
    <!-- 浮层 Panel 多层立体投影（与 v21 1:1 一致，用于引用胶囊悬停预览面板） -->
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

    <!-- 输入框外层托盘轻浮立体投影（与 v21 1:1 一致）；内层输入卡无投影 -->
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

    <!-- 滚动视口上沿轻柔渐隐遮罩（提示上方有已滚出内容） -->
    <linearGradient id="scroll-fade-top-light" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.96"/>
      <stop offset="60%" stop-color="#ffffff" stop-opacity="0.65"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="scroll-fade-top-dark" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#232937" stop-opacity="0.96"/>
      <stop offset="60%" stop-color="#232937" stop-opacity="0.65"/>
      <stop offset="100%" stop-color="#232937" stop-opacity="0"/>
    </linearGradient>

    <!-- 背景对话流底部微弱渐隐（凸显输入框底置浮离） -->
    <linearGradient id="canvas-fade-light" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="1"/>
    </linearGradient>
    <linearGradient id="canvas-fade-dark" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#151821" stop-opacity="0"/>
      <stop offset="100%" stop-color="#151821" stop-opacity="1"/>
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
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${theme.composerInner}" stroke="${active ? theme.borderControl : theme.borderSubtle}" stroke-opacity="${hairlineOp}" stroke-width="0.5"/>`;
}

function renderGhostTranscript(x, y, w, theme) {
  const bar = theme.slug === 'dark' ? '#ffffff' : '#0f1720';
  return `<g opacity="0.55">
    <rect x="${x + 12}" y="${y}" width="${Math.round(w * 0.42)}" height="7" rx="3.5" fill="${bar}" fill-opacity="0.06"/>
    <rect x="${x + 12}" y="${y + 15}" width="${Math.round(w * 0.78)}" height="7" rx="3.5" fill="${bar}" fill-opacity="0.045"/>
    <rect x="${x + 12}" y="${y + 30}" width="${Math.round(w * 0.62)}" height="7" rx="3.5" fill="${bar}" fill-opacity="0.04"/>
  </g>`;
}

function renderBadgePill(x, y, label, bg, fg, anchor = 'end') {
  const estW = Math.round(
    [...label].reduce((acc, ch) => acc + (ch.charCodeAt(0) > 127 ? 10.5 : 6.4), 0) + 14,
  );
  const rx = anchor === 'end' ? x - estW : x;
  return `<rect x="${rx}" y="${y}" width="${estW}" height="20" rx="5" fill="${bg}"/>
    ${text(rx + estW / 2, y + 13.5, label, { fill: fg, size: 10.5, weight: 500, font: MONO, anchor: 'middle' })}`;
}

function renderStyledLine(x, y, segments, theme) {
  let cursor = x;
  const parts = [];
  for (const seg of segments) {
    if (typeof seg === 'string') {
      parts.push(text(cursor, y, seg, { fill: theme.text, size: 13, weight: 400 }));
      cursor += measureTextWidth(seg, 13);
    } else if (seg.kind === 'mention') {
      const w = measureTextWidth(seg.text, 12, true) + 10;
      parts.push(
        `<rect x="${cursor}" y="${y - 12.5}" width="${w}" height="17" rx="4" fill="${theme.rulerBg}"/>`,
      );
      parts.push(
        text(cursor + 5, y - 0.5, seg.text, {
          fill: theme.rulerText,
          size: 11.8,
          font: MONO,
          weight: 500,
        }),
      );
      cursor += w + 2;
    } else if (seg.kind === 'code') {
      const w = measureTextWidth(seg.text, 11.6, true) + 10;
      parts.push(
        `<rect x="${cursor}" y="${y - 12.5}" width="${w}" height="17" rx="4" fill="${theme.chip}"/>`,
      );
      parts.push(
        text(cursor + 5, y - 0.5, seg.text, {
          fill: theme.text,
          size: 11.5,
          font: MONO,
          weight: 500,
        }),
      );
      cursor += w + 2;
    } else if (seg.kind === 'muted') {
      parts.push(text(cursor, y, seg.text, { fill: theme.textMuted, size: 13, opacity: '0.78' }));
      cursor += measureTextWidth(seg.text, 13);
    } else if (seg.kind === 'caret') {
      parts.push(
        `<rect x="${cursor + 4}" y="${y - 12}" width="1.5" height="15" rx="0.75" fill="${theme.accent}"/>`,
      );
      cursor += 7;
    }
  }
  return parts.join('\n');
}

function measureTextWidth(str, size, mono = false) {
  let w = 0;
  for (const ch of str) {
    if (ch.charCodeAt(0) > 127) {
      w += size;
    } else if (mono) {
      w += size * 0.58;
    } else if (ch === ' ') {
      w += size * 0.28;
    } else if ('ilI1.,:;|!()'.includes(ch)) {
      w += size * 0.34;
    } else if ('mwMW'.includes(ch)) {
      w += size * 0.78;
    } else {
      w += size * 0.53;
    }
  }
  return Math.round(w);
}

function computeComposerHeight({ editorH, quotes = [], attachments = [] }) {
  const trayHeaderH = 34;
  const innerPadTop = 12;
  const toolbarH = 42;
  const innerPadBottom = 4;
  const quoteH = quotes.length > 0 ? 28 : 0;
  const quoteGap = quotes.length > 0 ? 8 : 0;
  const attachH = attachments.length > 0 ? 68 : 0;
  const attachGap = attachments.length > 0 ? 10 : 0;
  return (
    trayHeaderH +
    innerPadTop +
    quoteH +
    quoteGap +
    attachH +
    attachGap +
    editorH +
    toolbarH +
    innerPadBottom
  );
}

/**
 * Renders the compact capsule pill (e.g. "2 条引用") matching the clean pill aesthetic.
 */
function renderQuotePill(px, py, count, hovered, theme) {
  const isDark = theme.slug === 'dark';
  const label = count === 1 ? '1 quote' : `${count} quotes`;
  const pillH = 28;
  const pillW = Math.max(88, measureTextWidth(label, 12) + 38);
  const fill = hovered ? (isDark ? '#2c3345' : '#f4f6f9') : isDark ? '#232937' : '#ffffff';
  const strokeOp = hovered ? (isDark ? '0.2' : '0.18') : isDark ? '0.13' : '0.13';
  const iconColor = hovered ? theme.text : theme.textMuted;

  return {
    width: pillW,
    height: pillH,
    svg: `<g>
      <rect x="${px}" y="${py}" width="${pillW}" height="${pillH}" rx="${pillH / 2}" fill="${fill}" stroke="${theme.borderControl}" stroke-opacity="${strokeOp}" stroke-width="0.85"/>
      ${icon(px + 11, py + 7, 14, iconColor, ICONS.chatText, 1)}
      ${text(px + 30.5, py + 18.2, label, { fill: theme.text, size: 12, weight: 500 })}
    </g>`,
  };
}

/**
 * Renders the layered-shadow floating hover panel directly above the quote pill.
 */
function renderQuoteHoverPanel(anchorX, pillY, quotes, theme) {
  const isDark = theme.slug === 'dark';
  const panelW = 432;
  const headerH = 32;
  const itemH = 54;
  const itemGap = 4;
  const padY = 6;
  const panelH =
    headerH + padY * 2 + quotes.length * itemH + Math.max(0, quotes.length - 1) * itemGap;
  const panelX = anchorX;
  const panelY = pillY - 8 - panelH;

  const itemsSvg = quotes
    .map((q, idx) => {
      const iy = panelY + headerH + padY + idx * (itemH + itemGap);
      const isHovered = idx === 0;
      const rowBg = isHovered
        ? `<rect x="${panelX + 6}" y="${iy}" width="${panelW - 12}" height="${itemH}" rx="7" fill="${theme.selection}" fill-opacity="${theme.selectionSoftOp}"/>`
        : '';
      const barColor = isHovered ? theme.text : theme.textMuted;
      const barOp = isHovered ? (isDark ? '0.42' : '0.32') : isDark ? '0.22' : '0.18';
      const jumpBtn = isHovered
        ? `<g opacity="0.78">${icon(panelX + panelW - 44, iy + 8.5, 12, theme.textMuted, ICONS.arrowUpRight, 1)}</g>`
        : '';
      const closeOp = isHovered ? '0.82' : '0.42';
      return `<g>
        ${rowBg}
        <rect x="${panelX + 14}" y="${iy + 9}" width="2.5" height="${itemH - 18}" rx="1.25" fill="${barColor}" fill-opacity="${barOp}"/>
        ${text(panelX + 24, iy + 18, q.source, { fill: theme.textMuted, size: 10.5, weight: 500 })}
        ${jumpBtn}
        <g opacity="${closeOp}">${icon(panelX + panelW - 26, iy + 8.5, 12, theme.textMuted, ICONS.x, 1)}</g>
        ${text(panelX + 24, iy + 33.5, q.line1, { fill: theme.text, size: 11.5 })}
        ${text(panelX + 24, iy + 47.5, q.line2, { fill: theme.textMuted, size: 11 })}
      </g>`;
    })
    .join('\n');

  return `<g id="引用胶囊_Hover浮层面板">
    ${renderPanelSurface(panelX, panelY, panelW, panelH, 11, theme)}
    ${icon(panelX + 12, panelY + 9.5, 13, theme.textMuted, ICONS.chatText, 1)}
    ${text(panelX + 29, panelY + 20, `${quotes.length} quoted excerpts`, { fill: theme.textMuted, size: 11.5, weight: 500 })}
    ${text(panelX + panelW - 12, panelY + 20, 'Clear all', { fill: theme.textMuted, size: 11, anchor: 'end' })}
    <line x1="${panelX}" y1="${panelY + headerH}" x2="${panelX + panelW}" y2="${panelY + headerH}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${itemsSvg}
  </g>`;
}

function renderCardDismissButton(cx, cy, style, theme) {
  if (style === 'media') {
    return `<g>
      <circle cx="${cx}" cy="${cy}" r="9" fill="#0b0f17" fill-opacity="0.72" stroke="#ffffff" stroke-opacity="0.24" stroke-width="0.75"/>
      ${icon(cx - 5.5, cy - 5.5, 11, '#ffffff', ICONS.xBold)}
    </g>`;
  }
  const bg = theme.slug === 'dark' ? '#2a3142' : '#e7ebf0';
  return `<g>
    <circle cx="${cx}" cy="${cy}" r="9" fill="${bg}"/>
    ${icon(cx - 5.5, cy - 5.5, 11, theme.textMuted, ICONS.xBold)}
  </g>`;
}

/**
 * Renders a ChatGPT-style pasted-text preview card (178×68, rx=10):
 * 3-line real snippet preview + soft bottom fade + PASTED badge + char count + expand glyph + top-right dismiss.
 */
function renderPastedAttachmentCard(cx, cy, att, theme, clipId) {
  const w = 178;
  const h = 68;
  const bg = theme.slug === 'dark' ? '#1b202b' : '#f6f8fb';
  const fadeId = theme.slug === 'dark' ? 'pasted-fade-dark' : 'pasted-fade-light';
  const previewLines = att.previewLines ?? [
    'FAIL packages/ui/composer.spec.ts',
    'TimeoutError: locator.screenshot',
    'exceeded 30000ms waiting for…',
  ];
  const badgeText = att.badge ?? 'PASTED';
  const badgeW = 42;

  const clipDef = `<clipPath id="${clipId}"><rect x="${cx + 8}" y="${cy + 6}" width="${w - 28}" height="38" rx="2"/></clipPath>`;

  const linesSvg = previewLines
    .map((line, i) =>
      text(cx + 9, cy + 16 + i * 11.5, line, {
        fill: theme.text,
        size: 9.2,
        font: att.mono ? MONO : SANS,
        opacity: '0.76',
      }),
    )
    .join('\n');

  return {
    width: w,
    clipDef,
    svg: `<g>
      <rect x="${cx}" y="${cy}" width="${w}" height="${h}" rx="10" fill="${bg}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.slug === 'dark' ? '0.11' : '0.1'}" stroke-width="0.75"/>
      <g clip-path="url(#${clipId})">${linesSvg}</g>
      <rect x="${cx + 2}" y="${cy + 30}" width="${w - 4}" height="16" fill="url(#${fadeId})"/>
      <rect x="${cx + 9}" y="${cy + 47}" width="${badgeW}" height="15" rx="4" fill="${theme.selection}" fill-opacity="${theme.slug === 'dark' ? '0.09' : '0.075'}"/>
      ${text(cx + 9 + badgeW / 2, cy + 57.5, badgeText, { fill: theme.textMuted, size: 8.2, font: MONO, weight: 600, anchor: 'middle' })}
      ${text(cx + 9 + badgeW + 6, cy + 57.5, att.meta ?? '6,420 chars', { fill: theme.textMuted, size: 9.5 })}
      ${icon(cx + w - 18, cy + 49, 10.5, theme.textMuted, ICONS.expand, 1.8)}
      ${renderCardDismissButton(cx + w - 12, cy + 12, 'card', theme)}
    </g>`,
  };
}

/**
 * Renders a real image thumbnail card (68×68, rx=10) with pure vector UI/photo scenes (no ugly filename chip).
 */
function renderImageAttachmentCard(cx, cy, att, theme, clipId) {
  const w = 68;
  const h = 68;
  const clipDef = `<clipPath id="${clipId}"><rect x="${cx}" y="${cy}" width="${w}" height="${h}" rx="10"/></clipPath>`;

  let artwork = '';
  if (att.scene === 'light-ui') {
    artwork = `
      <rect x="${cx}" y="${cy}" width="${w}" height="${h}" fill="#eef3f9"/>
      <rect x="${cx}" y="${cy}" width="${w}" height="13" fill="#ffffff"/>
      <circle cx="${cx + 7}" cy="${cy + 6.5}" r="1.8" fill="#f87171"/>
      <circle cx="${cx + 12.5}" cy="${cy + 6.5}" r="1.8" fill="#fbbf24"/>
      <circle cx="${cx + 18}" cy="${cy + 6.5}" r="1.8" fill="#34d399"/>
      <rect x="${cx + 6}" y="${cy + 18}" width="56" height="44" rx="5" fill="#ffffff" stroke="#cbd5e1" stroke-width="0.6"/>
      <rect x="${cx + 11}" y="${cy + 23}" width="24" height="4" rx="2" fill="#334155" fill-opacity="0.72"/>
      <rect x="${cx + 11}" y="${cy + 30}" width="16" height="3" rx="1.5" fill="#94a3b8" fill-opacity="0.7"/>
      <rect x="${cx + 12}" y="${cy + 46}" width="7" height="11" rx="2" fill="#bae6fd"/>
      <rect x="${cx + 22}" y="${cy + 41}" width="7" height="16" rx="2" fill="#38bdf8"/>
      <rect x="${cx + 32}" y="${cy + 36}" width="7" height="21" rx="2" fill="#0284c7"/>
      <rect x="${cx + 42}" y="${cy + 43}" width="7" height="14" rx="2" fill="#6366f1"/>
      <rect x="${cx + 52}" y="${cy + 38}" width="6" height="19" rx="2" fill="#0ea5e9"/>`;
  } else if (att.scene === 'photo') {
    artwork = `
      <rect x="${cx}" y="${cy}" width="${w}" height="${h}" fill="url(#photo-sunset-bg)"/>
      <circle cx="${cx + 21}" cy="${cy + 22}" r="9" fill="#fde68a" fill-opacity="0.9"/>
      <path d="M ${cx} ${cy + 50} L ${cx + 20} ${cy + 33} L ${cx + 38} ${cy + 47} L ${cx + 52} ${cy + 36} L ${cx + w} ${cy + 49} L ${cx + w} ${cy + h} L ${cx} ${cy + h} Z" fill="#0f2942" fill-opacity="0.78"/>
      <path d="M ${cx} ${cy + 56} L ${cx + 28} ${cy + 42} L ${cx + 48} ${cy + 53} L ${cx + w} ${cy + 46} L ${cx + w} ${cy + h} L ${cx} ${cy + h} Z" fill="#0b1b2d" fill-opacity="0.92"/>`;
  } else {
    // Default: 'dark-terminal' build error screenshot
    artwork = `
      <rect x="${cx}" y="${cy}" width="${w}" height="${h}" fill="#111622"/>
      <rect x="${cx}" y="${cy}" width="${w}" height="12" fill="#181f2f"/>
      <circle cx="${cx + 7}" cy="${cy + 6}" r="1.7" fill="#ef4444" fill-opacity="0.85"/>
      <circle cx="${cx + 12}" cy="${cy + 6}" r="1.7" fill="#f59e0b" fill-opacity="0.85"/>
      <circle cx="${cx + 17}" cy="${cy + 6}" r="1.7" fill="#10b981" fill-opacity="0.85"/>
      <rect x="${cx + 6}" y="${cy + 17}" width="32" height="3.2" rx="1.5" fill="#38bdf8" fill-opacity="0.75"/>
      <rect x="${cx + 6}" y="${cy + 24}" width="48" height="3" rx="1.5" fill="#94a3b8" fill-opacity="0.48"/>
      <rect x="${cx + 4}" y="${cy + 30}" width="60" height="14" rx="3" fill="#ef4444" fill-opacity="0.22"/>
      <rect x="${cx + 6}" y="${cy + 33}" width="3" height="8" rx="1.5" fill="#f87171"/>
      <rect x="${cx + 12}" y="${cy + 34}" width="40" height="2.8" rx="1.4" fill="#fca5a5"/>
      <rect x="${cx + 12}" y="${cy + 39}" width="28" height="2.5" rx="1.2" fill="#fecaca" fill-opacity="0.75"/>
      <rect x="${cx + 6}" y="${cy + 49}" width="44" height="2.8" rx="1.4" fill="#64748b" fill-opacity="0.55"/>
      <rect x="${cx + 6}" y="${cy + 55}" width="26" height="2.8" rx="1.4" fill="#34d399" fill-opacity="0.68"/>`;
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
 * Renders a real video frame thumbnail card (98×68, rx=10) with centered frosted play button and duration pill.
 */
function renderVideoAttachmentCard(cx, cy, att, theme, clipId) {
  const w = 98;
  const h = 68;
  const clipDef = `<clipPath id="${clipId}"><rect x="${cx}" y="${cy}" width="${w}" height="${h}" rx="10"/></clipPath>`;
  const duration = att.duration ?? '0:18';
  const ringStroke = theme.slug === 'dark' ? '#ffffff' : '#0f1720';
  const ringOp = theme.slug === 'dark' ? '0.16' : '0.12';

  const frameArtwork = `
    <rect x="${cx}" y="${cy}" width="${w}" height="${h}" fill="url(#video-frame-bg)"/>
    <!-- 模拟录屏应用界面 -->
    <rect x="${cx + 6}" y="${cy + 7}" width="86" height="54" rx="5" fill="#0c111d" stroke="#ffffff" stroke-opacity="0.1" stroke-width="0.6"/>
    <rect x="${cx + 6}" y="${cy + 7}" width="18" height="54" rx="5" fill="#131a2a"/>
    <rect x="${cx + 10}" y="${cy + 14}" width="10" height="3" rx="1.5" fill="#64748b" fill-opacity="0.6"/>
    <rect x="${cx + 10}" y="${cy + 21}" width="8" height="3" rx="1.5" fill="#38bdf8" fill-opacity="0.75"/>
    <rect x="${cx + 10}" y="${cy + 28}" width="10" height="3" rx="1.5" fill="#64748b" fill-opacity="0.4"/>
    <rect x="${cx + 29}" y="${cy + 13}" width="38" height="4" rx="2" fill="#e2e8f0" fill-opacity="0.75"/>
    <rect x="${cx + 29}" y="${cy + 21}" width="56" height="16" rx="3.5" fill="#1e293b" stroke="#38bdf8" stroke-opacity="0.4" stroke-width="0.7"/>
    <rect x="${cx + 34}" y="${cy + 26}" width="30" height="3" rx="1.5" fill="#7dd3fc" fill-opacity="0.8"/>
    <rect x="${cx + 34}" y="${cy + 31.5}" width="42" height="2.4" rx="1.2" fill="#94a3b8" fill-opacity="0.5"/>
    <rect x="${cx + 29}" y="${cy + 42}" width="46" height="3" rx="1.5" fill="#64748b" fill-opacity="0.55"/>
    <rect x="${cx + 29}" y="${cy + 48}" width="32" height="3" rx="1.5" fill="#64748b" fill-opacity="0.4"/>
    <!-- 底部渐暗遮罩 -->
    <rect x="${cx}" y="${cy}" width="${w}" height="${h}" fill="url(#video-scrim)"/>`;

  const playCx = cx + w / 2;
  const playCy = cy + h / 2 - 1;

  return {
    width: w,
    clipDef,
    svg: `<g>
      <g clip-path="url(#${clipId})">${frameArtwork}</g>
      <rect x="${cx + 0.375}" y="${cy + 0.375}" width="${w - 0.75}" height="${h - 0.75}" rx="9.7" fill="none" stroke="${ringStroke}" stroke-opacity="${ringOp}" stroke-width="0.75"/>
      <!-- 居中毛玻璃播放按钮 -->
      <circle cx="${playCx}" cy="${playCy}" r="12" fill="#0b0f17" fill-opacity="0.58" stroke="#ffffff" stroke-opacity="0.48" stroke-width="0.85"/>
      ${icon(playCx - 4.2, playCy - 5.5, 11, '#ffffff', ICONS.play, 1)}
      <!-- 左下角时长角标 -->
      <rect x="${cx + 6}" y="${cy + h - 20}" width="29" height="14" rx="4" fill="#0b0f17" fill-opacity="0.72"/>
      ${text(cx + 20.5, cy + h - 10, duration, { fill: '#ffffff', size: 8.8, font: MONO, weight: 600, anchor: 'middle' })}
      ${renderCardDismissButton(cx + w - 12, cy + 12, 'media', theme)}
    </g>`,
  };
}

/**
 * Renders a structured non-media file card (158×68, rx=10) aligned to the same 68px baseline.
 */
function renderFileAttachmentCard(cx, cy, att, theme) {
  const w = 158;
  const h = 68;
  const bg = theme.slug === 'dark' ? '#1b202b' : '#f6f8fb';
  const tileBg = theme.slug === 'dark' ? '#12263a' : '#e6f4fe';
  const tileFg = theme.slug === 'dark' ? '#38bdf8' : '#0284c7';

  return {
    width: w,
    clipDef: '',
    svg: `<g>
      <rect x="${cx}" y="${cy}" width="${w}" height="${h}" rx="10" fill="${bg}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.slug === 'dark' ? '0.11' : '0.1'}" stroke-width="0.75"/>
      <rect x="${cx + 10}" y="${cy + 15}" width="38" height="38" rx="8" fill="${tileBg}"/>
      ${icon(cx + 20, cy + 25, 18, tileFg, ICONS.fileCode, 1.75)}
      ${text(cx + 56, cy + 31, att.name, { fill: theme.text, size: 11.5, font: MONO, weight: 500 })}
      ${text(cx + 56, cy + 47, att.meta ?? 'CSS · 4.2 KB', { fill: theme.textMuted, size: 10 })}
      ${renderCardDismissButton(cx + w - 12, cy + 12, 'card', theme)}
    </g>`,
  };
}

function renderQuotaRing(cx, cy, ratio, theme, opts = {}) {
  const { r = 7.25, strokeW = 2.1 } = opts;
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
  if (mode === 'empty') {
    return `
      ${renderQuotaRing(innerX + innerW - 53, toolbarY + 19, ratio, theme)}
      <circle cx="${innerX + innerW - 21}" cy="${toolbarY + 19}" r="13.5" fill="${theme.actionFill}" fill-opacity="0.22"/>
      ${icon(innerX + innerW - 28, toolbarY + 12, 14, theme.actionText, ICONS.arrowUp, 2.2)}`;
  }
  if (mode === 'running') {
    return `
      ${renderQuotaRing(innerX + innerW - 132, toolbarY + 19, ratio, theme)}
      <rect x="${innerX + innerW - 110}" y="${toolbarY + 6.5}" width="66" height="25" rx="12.5" fill="${theme.selection}" fill-opacity="${theme.selectionOp}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.75"/>
      ${text(innerX + innerW - 77, toolbarY + 23, 'Queue', { fill: theme.text, size: 11.5, weight: 500, anchor: 'middle' })}
      <circle cx="${innerX + innerW - 21}" cy="${toolbarY + 19}" r="13.5" fill="${theme.actionFill}"/>
      <rect x="${innerX + innerW - 25.5}" y="${toolbarY + 14.5}" width="9" height="9" rx="2" fill="${theme.actionText}"/>`;
  }
  return `
      ${renderQuotaRing(innerX + innerW - 53, toolbarY + 19, ratio, theme)}
      <circle cx="${innerX + innerW - 21}" cy="${toolbarY + 19}" r="13.5" fill="${theme.actionFill}"/>
      ${icon(innerX + innerW - 28, toolbarY + 12, 14, theme.actionText, ICONS.arrowUp, 2.2)}`;
}

/**
 * Renders a variable-height double-layer composer dock anchored at (x, y) with total outer height `totalH`.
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
    active = true,
    scrollable = false,
    scrollTopFade = false,
    scrollThumbRatio = 0.65,
    scrollThumbHeight = 56,
    quotes = [],
    showQuotePanel = false,
    attachments = [],
    mode = 'ready', // 'empty' | 'ready' | 'running'
    quotaRatio,
    clipId = '',
  } = opts;

  const trayHeaderH = 34;
  const innerPadTop = 12;
  const toolbarH = 42;
  const innerPadBottom = 4;

  const quoteH = quotes.length > 0 ? 28 : 0;
  const quoteGap = quotes.length > 0 ? 8 : 0;
  const attachH = attachments.length > 0 ? 68 : 0;
  const attachGap = attachments.length > 0 ? 10 : 0;

  const extraTopH = quoteH + quoteGap + attachH + attachGap;
  const innerH = innerPadTop + extraTopH + editorH + toolbarH;
  const totalH = trayHeaderH + innerH + innerPadBottom;

  const innerX = x + 4;
  const innerY = y + trayHeaderH;
  const innerW = w - 8;

  let slotY = innerY + innerPadTop;
  let extraSvg = '';
  let overlaySvg = '';
  const localClips = [];

  if (quotes.length > 0) {
    const qx = innerX + 12;
    const pill = renderQuotePill(qx, slotY, quotes.length, showQuotePanel, theme);
    extraSvg += `<g id="${id}_引用胶囊">${pill.svg}</g>`;
    if (showQuotePanel) {
      overlaySvg += renderQuoteHoverPanel(qx, slotY, quotes, theme);
    }
    slotY += quoteH + quoteGap;
  }

  if (attachments.length > 0) {
    let chipX = innerX + 12;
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
        rendered = renderFileAttachmentCard(chipX, slotY, att, theme);
      }
      if (rendered.clipDef) {
        localClips.push(rendered.clipDef);
      }
      chipX += rendered.width + 8;
      return rendered.svg;
    });
    extraSvg += `<g id="${id}_附件栏">${chipParts.join('\n')}</g>`;
    slotY += attachH + attachGap;
  }

  const editorY = slotY;
  const editorX = innerX + 14;
  const lineStep = scrollTopFade ? 20.5 : 21.5;

  let editorContent = '';
  if (placeholder) {
    editorContent = text(editorX, editorY + 15, placeholder, {
      fill: theme.textMuted,
      size: 13,
      opacity: '0.76',
    });
  } else {
    const startOffset = scrollTopFade ? 8 : 15;
    editorContent = lines
      .map((line, i) =>
        renderStyledLine(editorX, editorY + startOffset + i * lineStep, line, theme),
      )
      .join('\n');
  }

  const clippedEditor = clipId
    ? `<g clip-path="url(#${clipId})">${editorContent}</g>`
    : editorContent;

  const topFadeOverlay = scrollTopFade
    ? `<rect x="${innerX + 2}" y="${editorY - 2}" width="${innerW - 12}" height="22" fill="url(#scroll-fade-top-${theme.slug})"/>`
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
  const actionSvg = renderVariableComposerAction(mode, innerX, innerW, toolbarY, theme, quotaRatio);

  if (clipId) {
    localClips.push(
      `<clipPath id="${clipId}"><rect x="${innerX + 2}" y="${editorY - 1}" width="${innerW - 14}" height="${editorH + 2}" rx="2"/></clipPath>`,
    );
  }

  return {
    totalH,
    innerH,
    editorY,
    editorH,
    clipDef: localClips.join('\n'),
    svg: `<g id="${id}">
      ${renderComposerTrayRect(x, y, w, totalH, 16, theme)}
      <g id="${id}_顶部上下文栏">
        ${icon(x + 16, y + 10.5, 13, theme.textMuted, ICONS.folder, 1.75)}
        ${text(x + 35, y + 21, 'new-multica', { fill: theme.textMuted, size: 12 })}
        ${icon(x + 122, y + 10.5, 13, theme.textMuted, ICONS.gitBranch, 1.75)}
        ${text(x + 140, y + 21, 'codex/devin-ui-architec…', { fill: theme.textMuted, size: 12, font: MONO })}
      </g>
      <g id="${id}_内层输入卡片">
        ${renderComposerCardRect(innerX, innerY, innerW, innerH, 13, theme, active)}
        ${extraSvg}
        ${clippedEditor}
        ${topFadeOverlay}
        ${scrollbarSvg}
        <g id="${id}_底部工具栏">
          ${icon(innerX + 12, toolbarY + 12, 15, theme.textMuted, ICONS.plus, 1.85)}
          <rect x="${innerX + 34}" y="${toolbarY + 6}" width="176" height="26" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionSoftOp}"/>
          ${claudeBrandIcon(innerX + 41, toolbarY + 12, 14, theme.claude, 1)}
          ${text(innerX + 61, toolbarY + 23.5, 'Claude Sonnet 4.6', { fill: theme.text, size: 12.5, weight: 500 })}
          ${text(innerX + 176, toolbarY + 23.5, 'High', { fill: theme.textMuted, size: 12 })}
          ${actionSvg}
        </g>
      </g>
      ${overlaySvg}
    </g>`,
  };
}

function renderHeightRuler(x, y1, y2, _label, theme, isMax = false) {
  const color = isMax ? theme.warnText : theme.ruler;
  const midY = (y1 + y2) / 2;
  return `<g opacity="0.88">
    <line x1="${x}" y1="${y1}" x2="${x}" y2="${y2}" stroke="${color}" stroke-width="1" stroke-dasharray="${isMax ? 'none' : '2 2'}"/>
    <line x1="${x - 3.5}" y1="${y1}" x2="${x + 3.5}" y2="${y1}" stroke="${color}" stroke-width="1"/>
    <line x1="${x - 3.5}" y1="${y2}" x2="${x + 3.5}" y2="${y2}" stroke="${color}" stroke-width="1"/>
    <circle cx="${x}" cy="${midY}" r="2" fill="${color}"/>
  </g>`;
}

function renderAnatomyCard(fx, fy, cardW, cardH, theme) {
  const isDark = theme.slug === 'dark';
  const rows = [
    {
      label: 'Outer context tray',
      value: 'r16 · inset ring shadow (1px*0.125) + soft shadow',
      note: 'Pinned 34px top strip (working directory / Git branch)',
    },
    {
      label: 'Inner input card',
      value: 'r13 · inset ring shadow (1px*0.125) · no focus outline',
      note: 'Shared .ring-shadow-composer token class; active on focus',
    },
    {
      label: 'Short → auto-grow up',
      value: 'min-h 48px → field-sizing: content smooth rise',
      note: 'Zero jump on 1–2 lines; bottom-anchored upward expansion',
    },
    {
      label: 'Max-height scroll (9+)',
      value: 'Editor MAX 192px (max-h-48 · ~8.5 lines) · 284px',
      note: '22px top fade mask + 3px slim scrollbar, fixed toolbar',
    },
    {
      label: 'Quotes (pill + panel)',
      value: '28px pill "N quotes" · hover panel max-h 240px',
      note: 'Collapsed in composer; hover to inspect, jump, or remove',
    },
    {
      label: 'Pasted text (GPT card)',
      value: '≥ 5,000 chars → 178×68 card (3 lines + PASTED)',
      note: '3-line faded preview + expand modal, no plain file chips',
    },
    {
      label: 'Media & file cards',
      value: 'Img 68×68 · Video 98×68 (frame+time) · 68px row',
      note: 'Direct image/video thumbnails; structured cards for files',
    },
  ];

  // Mini visual bar chart on top showing height curve
  const chartX = fx + 20;
  const chartY = fy + 44;
  const chartW = cardW - 40;
  const chartH = 84;

  const bars = [
    { name: '0–30 chars', h: 17, val: '48px', max: false },
    { name: '120 chars', h: 28, val: '92px', max: false },
    { name: '290 chars', h: 44, val: '168px', max: false },
    { name: '500+ chars', h: 50, val: 'MAX 192px', max: true },
  ];

  const barW = 112;
  const barGap = 24;
  const startX = chartX + 26;
  const baseY = chartY + chartH - 10;

  const barsSvg = bars
    .map((b, i) => {
      const bx = startX + i * (barW + barGap);
      const by = baseY - b.h;
      const fill = b.max ? theme.warnBg : theme.rulerBg;
      const stroke = b.max ? theme.warnText : theme.ruler;
      return `<rect x="${bx}" y="${by}" width="${barW}" height="${b.h}" rx="5" fill="${fill}" stroke="${stroke}" stroke-opacity="0.45" stroke-width="1"/>
        ${text(bx + barW / 2, by + Math.min(b.h - 4.5, 13), b.val, { fill: stroke, size: 10, font: MONO, weight: 600, anchor: 'middle' })}
        ${text(bx + barW / 2, baseY + 13, b.name, { fill: theme.textMuted, size: 10.5, anchor: 'middle' })}`;
    })
    .join('\n');

  const maxLineY = baseY - 54;
  const rowsStartY = chartY + chartH + 24;
  const rowStep = 33;

  const rowsSvg = rows
    .map((r, i) => {
      const ry = rowsStartY + i * rowStep;
      const divider =
        i > 0
          ? `<line x1="${fx + 20}" y1="${ry - 10}" x2="${fx + cardW - 20}" y2="${ry - 10}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>`
          : '';
      return `${divider}
        ${text(fx + 20, ry + 5, r.label, { fill: theme.text, size: 11.5, weight: 600 })}
        ${text(fx + cardW - 20, ry + 5, r.value, { fill: i === 3 ? theme.warnText : theme.rulerText, size: 9.8, font: MONO, weight: 500, anchor: 'end' })}
        ${text(fx + 20, ry + 19, r.note, { fill: theme.textMuted, size: 10.5 })}`;
    })
    .join('\n');

  return `<g id="状态08_尺寸标尺与高度规则">
    <rect x="${fx}" y="${fy}" width="${cardW}" height="${cardH}" rx="12" fill="${theme.canvas}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="1"/>
    ${text(fx + 18, fy + 26, '08 · Height progression & boundary spec', { fill: theme.text, size: 12.5, weight: 600 })}
    ${renderBadgePill(fx + cardW - 18, fy + 11, 'SPEC · 1:1', theme.rulerBg, theme.rulerText)}

    <rect x="${chartX}" y="${chartY}" width="${chartW}" height="${chartH + 14}" rx="8" fill="${theme.composerTray}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    <line x1="${chartX + 12}" y1="${maxLineY}" x2="${chartX + chartW - 12}" y2="${maxLineY}" stroke="${theme.warnText}" stroke-opacity="${isDark ? '0.45' : '0.55'}" stroke-width="1" stroke-dasharray="3 3"/>
    ${text(chartX + chartW - 14, maxLineY - 4, 'MAX 192px cap line', { fill: theme.warnText, size: 9.5, font: MONO, anchor: 'end' })}
    ${barsSvg}
    ${rowsSvg}
  </g>`;
}

function buildThemeBoard(theme) {
  const boardW = 1280;
  const cardW = 628;
  const gap = 24;
  const podW = 568;
  const podX = 20;
  const clips = [];

  const headerH = 74;

  // Section A: 4-step height progression (2x2), all bottom-anchored inside 384px tall cards!
  const secATitleY = headerH + 18;
  const secAY = secATitleY + 18;
  const cardAH = 384;
  const bottomPad = 24;

  const stepConfigs = [
    {
      id: '阶梯01_空态与短输入',
      col: 0,
      row: 0,
      title: '01 · Empty / short input (1–2 lines · ~20 chars)',
      badge: 'Editor 48px · Total 140px',
      badgeTone: 'info',
      editorH: 48,
      active: true,
      mode: 'ready',
      lines: [
        ['Soften the outer tray hairline one step while keeping the glow.', { kind: 'caret' }],
      ],
    },
    {
      id: '阶梯02_中等输入自动拉高',
      col: 1,
      row: 0,
      title: '02 · Medium input auto-grow (4 lines · ~120 chars)',
      badge: 'Editor 92px (+44px) · Total 184px',
      badgeTone: 'info',
      editorH: 92,
      active: true,
      mode: 'ready',
      lines: [
        ['Update the composer hierarchy to match the v21 spec:'],
        ['1. Outer context tray uses an inset ring shadow (1px * 0.125)'],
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
      badge: 'Editor 168px (+120px) · Near cap',
      badgeTone: 'info',
      editorH: 168,
      active: true,
      mode: 'ready',
      lines: [
        ['Refactor the desktop composer into an auto-sizing composite:'],
        [
          '- Keep default editor at ',
          { kind: 'code', text: 'min-h: 48px' },
          ' (~2 lines) with zero layout jump',
        ],
        [
          '- Expand smoothly upward via ',
          { kind: 'code', text: 'field-sizing: content' },
          ' as text grows',
        ],
        ['- Keep bottom toolbar pinned while top context bar rises'],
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
      badge: 'MAX 192px · Inner scroll',
      badgeTone: 'warn',
      editorH: 192,
      active: true,
      scrollable: true,
      scrollTopFade: true,
      scrollThumbRatio: 0.72,
      scrollThumbHeight: 62,
      clipId: `clip-overflow-${theme.slug}`,
      mode: 'ready',
      lines: [
        ['- Verify crisp 0.5px shadow rings on Windows & macOS HiDPI screens'],
        ['- Ensure IME Enter never triggers send; Cmd+Enter still submits'],
        ['- Lock outer height once editor reaches ', { kind: 'code', text: 'max-h-48 (192px)' }],
        [
          '- Enable inner vertical scroll (',
          { kind: 'code', text: 'overscroll-contain' },
          ') with no bleed',
        ],
        ['- Render a subtle 22px top fade whenever scrolled away from top'],
        ['- Use a 3px muted scrollbar track to avoid harsh visual splits'],
        [
          '- Collapse pastes ≥ 5,000 chars or 1,000 lines into ',
          { kind: 'code', text: 'PASTED' },
          ' card',
        ],
        ['- Keep ≥ 45% transcript height visible at 960×640 min window'],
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

      const ghostY = fy + 52;
      const ghostAvailable = podY - ghostY > 52;
      const rulerX = fx + podX + podW + 16;
      const badgeBg = cfg.badgeTone === 'warn' ? theme.warnBg : theme.rulerBg;
      const badgeFg = cfg.badgeTone === 'warn' ? theme.warnText : theme.rulerText;

      return `<g id="${cfg.id}_卡片">
        <rect x="${fx}" y="${fy}" width="${cardW}" height="${cardAH}" rx="12" fill="${theme.canvas}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="1"/>
        ${text(fx + 18, fy + 26, cfg.title, { fill: theme.text, size: 12.5, weight: 600 })}
        ${renderBadgePill(fx + cardW - 18, fy + 11, cfg.badge, badgeBg, badgeFg)}
        ${ghostAvailable ? renderGhostTranscript(fx + podX, ghostY, podW, theme) : ''}
        ${comp.svg}
        ${renderHeightRuler(rulerX, comp.editorY, comp.editorY + comp.editorH, `${cfg.editorH}px`, theme, cfg.badgeTone === 'warn')}
      </g>`;
    })
    .join('\n');

  // Section B: Compound states & extreme cases (2x2)
  const secBTitleY = secAY + 2 * cardAH + gap + 36;
  const secBY = secBTitleY + 18;
  const cardBH = 384;

  // Card 05: GPT-style Pasted Text card + Rendered Image + Rendered Video + Structured File card
  const fx05 = 0;
  const fy05 = secBY;
  const comp05EditorH = 48;
  const comp05Attachments = [
    {
      kind: 'pasted',
      mono: true,
      badge: 'PASTED',
      meta: '6,420 chars',
      previewLines: ['FAIL composer.spec.ts', 'TimeoutError: screenshot', 'exceeded 30000ms wait…'],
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
      ['find the Storybook timeout cause and verify 68px card alignment.', { kind: 'caret' }],
    ],
  });
  if (comp05.clipDef) {
    clips.push(comp05.clipDef);
  }

  // Card 06: Quote capsule pill (no inline content) + floating Hover Panel
  const fx06 = cardW + gap;
  const fy06 = secBY;
  const comp06EditorH = 48;
  const comp06Quotes = [
    {
      source: 'Previous reply · Selected excerpt',
      line1: 'Switch outer tray border to a 0.5px faint shadow ring (5.5%)',
      line2: 'and keep inner card shadowless with a 15% ring on focus.',
    },
    {
      source: 'Step 02 · Attachment spec decision',
      line1: 'Render image and video thumbnails inline at a unified 68px',
      line2: 'height; use structured file cards only for non-media files.',
    },
  ];
  const comp06TotalH = computeComposerHeight({
    editorH: comp06EditorH,
    quotes: comp06Quotes,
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

  // Card 07: Running state + multi-line queued follow-up
  const fx07 = 0;
  const fy07 = secBY + cardBH + gap;
  const comp07EditorH = 74;
  const comp07TotalH = computeComposerHeight({ editorH: comp07EditorH });
  const comp07Y = fy07 + cardBH - bottomPad - comp07TotalH;
  const comp07 = renderVariableComposer({
    id: '状态07_运行中多行排队',
    x: fx07 + podX,
    y: comp07Y,
    w: podW,
    theme,
    editorH: comp07EditorH,
    active: true,
    mode: 'running',
    lines: [
      ['Once this pass finishes, run ', { kind: 'code', text: 'pnpm typecheck' }, ' and the UI'],
      ['architecture checks; fix any violations without pausing to ask.', { kind: 'caret' }],
    ],
  });

  // Card 08: Anatomy & Spec sheet
  const fx08 = cardW + gap;
  const fy08 = secBY + cardBH + gap;
  const card08Svg = renderAnatomyCard(fx08, fy08, cardW, cardBH, theme);

  const secBCards = `
    <g id="状态05_粘贴卡片与媒体渲染_卡片">
      <rect x="${fx05}" y="${fy05}" width="${cardW}" height="${cardBH}" rx="12" fill="${theme.canvas}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="1"/>
      ${text(fx05 + 18, fy05 + 26, '05 · Pasted text (GPT card) + image / video / file', { fill: theme.text, size: 12.5, weight: 600 })}
      ${renderBadgePill(fx05 + cardW - 18, fy05 + 11, 'VISUAL CARDS · 68px', theme.rulerBg, theme.rulerText)}
      ${renderGhostTranscript(fx05 + podX, fy05 + 52, podW, theme)}
      ${comp05.svg}
    </g>

    <g id="状态06_引用胶囊与Hover面板_卡片">
      <rect x="${fx06}" y="${fy06}" width="${cardW}" height="${cardBH}" rx="12" fill="${theme.canvas}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="1"/>
      ${text(fx06 + 18, fy06 + 26, '06 · Thread quotes (collapsed pill + hover panel)', { fill: theme.text, size: 12.5, weight: 600 })}
      ${renderBadgePill(fx06 + cardW - 18, fy06 + 11, 'CAPSULE · HOVER PANEL', theme.rulerBg, theme.rulerText)}
      ${renderGhostTranscript(fx06 + podX, fy06 + 52, podW, theme)}
      ${comp06.svg}
    </g>

    <g id="状态07_运行中多行排队_卡片">
      <rect x="${fx07}" y="${fy07}" width="${cardW}" height="${cardBH}" rx="12" fill="${theme.canvas}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="1"/>
      ${text(fx07 + 18, fy07 + 26, '07 · Running follow-up (Queue / Stop)', { fill: theme.text, size: 12.5, weight: 600 })}
      ${renderBadgePill(fx07 + cardW - 18, fy07 + 11, 'RUNNING · QUEUED', theme.rulerBg, theme.rulerText)}
      ${renderGhostTranscript(fx07 + podX, fy07 + 52, podW, theme)}
      <!-- 运行状态轻提示条 -->
      <circle cx="${fx07 + podX + 18}" cy="${comp07Y - 22}" r="3.5" fill="${theme.accent}"/>
      ${text(fx07 + podX + 28, comp07Y - 18, 'Updating packages/ui/src/tokens.css and unit tests…', { fill: theme.textMuted, size: 11.5 })}
      ${comp07.svg}
    </g>

    ${card08Svg}`;

  const totalH = secBY + 2 * cardBH + gap + 28;
  const themeLabel = theme.slug === 'light' ? 'Light Mode' : 'Dark Mode';

  return {
    width: boardW,
    height: totalH,
    clipDefs: clips.join('\n'),
    body: `
      <rect x="0" y="0" width="${boardW}" height="${totalH}" rx="16" fill="${theme.shell}"/>
      <g id="专项页头_${theme.slug}">
        ${text(24, 34, `BatonAI Composer Spec · Auto-Grow, Rich Media Cards & Quote Pill`, { fill: theme.text, size: 17, weight: 600 })}
        ${text(24, 55, 'min-h 48px → MAX 192px upward growth with scroll · GPT pasted card · inline image/video · collapsed quote pill + hover panel', { fill: theme.textMuted, size: 12 })}
        ${renderBadgePill(boardW - 24, 18, themeLabel, theme.canvas, theme.text)}
      </g>

      <g id="分区A_字符数量与高度渐进_${theme.slug}">
        ${text(20, secATitleY, 'A · Character length & height progression (bottom-anchored auto-grow → max-height scroll)', { fill: theme.textMuted, size: 12, weight: 600 })}
        ${secACards}
      </g>

      <g id="分区B_复合态与边界处理_${theme.slug}">
        ${text(20, secBTitleY, 'B · Pasted / media cards, thread quote pill hover panel & engineering spec', { fill: theme.textMuted, size: 12, weight: 600 })}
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
  <title>BatonAI Composer Spec v5 (Self-Owned Icons + Circular Quota Ring + Auto-Grow + Rich Media Cards + Quote Pill)</title>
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
const outPath = path.join(OUT_DIR, `batonai-composer-spec-v5-${totalW}x${totalH}.svg`);
fs.writeFileSync(outPath, svg, 'utf8');
process.stdout.write(`Written composer spec SVG: ${outPath} (${Buffer.byteLength(svg)} bytes)\n`);
