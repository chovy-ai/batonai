import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderBatonIcon } from './baton-icons-svg.mjs';
import {
  renderSection01Tokens,
  renderSection02ShellAndArchived,
  renderSection03ConversationMotion,
  renderSection04TaskBoardMotion,
  renderSection05OverlaysAndMatrix,
} from './interaction-motion-v1-sections.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '../..');

const SANS = 'Inter, -apple-system, BlinkMacSystemFont, Helvetica Neue, Arial, sans-serif';
const MONO = 'SF Mono, Menlo, Monaco, monospace';

const CANVAS_PAD = 24;
const COL_W = 1440;
const COL_GAP = 16;
const LIGHT_X = CANVAS_PAD;
const DARK_X = CANVAS_PAD + COL_W + COL_GAP;
const CANVAS_W = CANVAS_PAD * 2 + COL_W * 2 + COL_GAP; // 2944

const CLAUDE_PATH_D = (() => {
  const raw = fs.readFileSync(
    path.join(REPO_ROOT, 'packages/ui/src/icons/assets/claude.svg'),
    'utf8',
  );
  const match = raw.match(/\bd="([^"]+)"/);
  if (!match) {
    throw new Error('Could not extract claude.svg path');
  }
  return match[1].replace(/\s+/g, ' ').trim();
})();

const LIGHT = {
  slug: 'light',
  shell: '#eef1f5',
  canvas: '#ffffff',
  sidebar: '#f8f9fb',
  popover: '#ffffff',
  composerTray: '#f5f7fa',
  composerInner: '#ffffff',
  surfaceMuted: '#f3f5f8',
  bubbleBg: '#f3f6f9',
  text: '#111418',
  textSecondary: '#3b4452',
  textMuted: '#626c7a',
  borderShell: '#0f1720',
  borderShellOp: '0.085',
  borderDivider: '#0f1720',
  borderDividerOp: '0.06',
  borderSubtle: '#0f1720',
  borderSubtleOp: '0.085',
  borderControl: '#0f1720',
  borderControlOp: '0.12',
  selection: '#0f1720',
  selectionOp: '0.055',
  hover: '#0f1720',
  hoverOp: '0.032',
  actionFill: '#111418',
  actionText: '#ffffff',
  accent: '#0369a1',
  accentBg: '#edf7fe',
  successText: '#047857',
  warningBg: '#fef8e6',
  warningText: '#b45309',
  diffAdd: '#15803d',
  diffDel: '#c81e1e',
  claude: '#D97757',
  shadowColor: '#0f1720',
  badgeTones: [
    { fill: '#edf7fe', text: '#0369a1' },
    { fill: '#eef2ff', text: '#4338ca' },
  ],
};

const DARK = {
  slug: 'dark',
  shell: '#08090c',
  canvas: '#151821',
  sidebar: '#0f1117',
  popover: '#1c212c',
  composerTray: '#1b202b',
  composerInner: '#232937',
  surfaceMuted: '#222836',
  bubbleBg: '#1b202b',
  text: '#eef1f6',
  textSecondary: '#c5cdd8',
  textMuted: '#8b94a3',
  borderShell: '#ffffff',
  borderShellOp: '0.1',
  borderDivider: '#ffffff',
  borderDividerOp: '0.07',
  borderSubtle: '#ffffff',
  borderSubtleOp: '0.09',
  borderControl: '#ffffff',
  borderControlOp: '0.14',
  selection: '#ffffff',
  selectionOp: '0.075',
  hover: '#ffffff',
  hoverOp: '0.045',
  actionFill: '#eef1f6',
  actionText: '#0b0d11',
  accent: '#38bdf8',
  accentBg: '#132030',
  successText: '#6ee7b7',
  warningBg: '#2a2013',
  warningText: '#fcd34d',
  diffAdd: '#6ee7b7',
  diffDel: '#fda4af',
  claude: '#D97757',
  shadowColor: '#000000',
  badgeTones: [
    { fill: '#132030', text: '#7dd3fc' },
    { fill: '#1a1c31', text: '#a5b4fc' },
  ],
};

function esc(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function estTextW(text, size, font = SANS, weight = 400) {
  if (font === MONO) {
    let mw = 0;
    for (const ch of text) {
      const code = ch.charCodeAt(0);
      mw += code >= 0x2190 ? size * 0.92 : size * 0.608;
    }
    return mw;
  }
  const base = weight >= 600 ? 0.57 : 0.54;
  let w = 0;
  for (const ch of text) {
    if ("ilI.,:;!|' ".includes(ch)) {
      w += size * 0.29;
    } else if ('mwMW@&—–…↑↓→←↔⌘▾⌃⌄'.includes(ch)) {
      w += size * 0.86;
    } else if (ch >= 'A' && ch <= 'Z') {
      w += size * (base + 0.11);
    } else {
      w += size * base;
    }
  }
  return w;
}

function tx(x, y, content, opts = {}) {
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

function icon(x, y, size, color, def, opacity = 1) {
  return renderBatonIcon(x, y, size, color, def, opacity);
}

function claudeIcon(x, y, size, color) {
  const scale = size / 24;
  return `<g transform="translate(${x} ${y}) scale(${scale.toFixed(5)})"><path fill="${color}" d="${CLAUDE_PATH_D}"/></g>`;
}

function pill(x, y, label, opts = {}) {
  const {
    h = 22,
    px = 8,
    rx = 6,
    bg = '#eef1f5',
    textColor = '#111418',
    borderColor = null,
    borderOp = '0.1',
    size = 11.5,
    weight = 500,
    font = SANS,
  } = opts;
  const tw = estTextW(label, size, font, weight);
  const w = Math.ceil(tw + px * 2);
  const stroke = borderColor
    ? ` stroke="${borderColor}" stroke-opacity="${borderOp}" stroke-width="0.75"`
    : '';
  return {
    w,
    svg: `<g>
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${bg}"${stroke}/>
      ${tx(x + w / 2, y + h / 2 + size * 0.34, label, { size, weight, fill: textColor, font, anchor: 'middle' })}
    </g>`,
  };
}

function pillRight(rightX, y, label, opts = {}) {
  const measured = pill(0, y, label, opts);
  return pill(rightX - measured.w, y, label, opts);
}

function buildSectionPair(y, title, subtitle, renderFn, hlp) {
  const light = renderFn(LIGHT_X, y + 36, COL_W, LIGHT, hlp);
  const dark = renderFn(DARK_X, y + 36, COL_W, DARK, hlp);
  const titleW = estTextW(title, 15, SANS, 700);
  return {
    height: 36 + light.height,
    svg: `<g>
      ${tx(LIGHT_X, y + 18, title, { size: 15, weight: 700, fill: '#111418' })}
      ${tx(LIGHT_X + titleW + 18, y + 18, subtitle, { size: 13, fill: '#646e7c' })}
      ${tx(DARK_X, y + 18, `${title} · Dark`, { size: 15, weight: 700, fill: '#111418' })}
      ${light.svg}
      ${dark.svg}
    </g>`,
  };
}

function generate() {
  const clips = [];
  const addClip = (id, innerSvg) => {
    clips.push(`<clipPath id="${id}">${innerSvg}</clipPath>`);
    return id;
  };
  const hlp = { tx, icon, pill, pillRight, claudeIcon, addClip, estTextW, MONO, SANS };
  const sectionSpecs = [
    [
      '01 · Motion Token System, Bezier Curves & Reduced-Motion Contract',
      '4-tier timing ladder (100 / 120 / 220ms / 1.4s) · zero bounce · zero focus outline',
      renderSection01Tokens,
    ],
    [
      '02 · Global Shell & Bottom-Docked Archived Drawer',
      'PanelLeft / PanelRight full-height slide · Archived pinned bottom → animates upward ↑',
      renderSection02ShellAndArchived,
    ],
    [
      '03 · Agent Conversation & Composer Transitions',
      '2→1 layer post-send morph (156→112px) · upward height growth · queue tray · live tool fold',
      renderSection03ConversationMotion,
    ],
    [
      '04 · Task Board, Floating Peek & Pure Left–Right Issue Detail',
      '520px Peek glide (200/150ms) · J/K/H/L instant swap · Kanban drag & micro-interactions · @agent stream',
      renderSection04TaskBoardMotion,
    ],
    [
      '05 · Overlays, ⌘K Drill-In & Full-App Page Motion Inventory',
      '120ms overlay scale-fade · 160ms directional sub-view push · 6-surface transition matrix',
      renderSection05OverlaysAndMatrix,
    ],
  ];

  let curY = 126;
  const renderedSections = [];
  for (const [title, subtitle, fn] of sectionSpecs) {
    const sec = buildSectionPair(curY, title, subtitle, fn, hlp);
    renderedSections.push(sec.svg);
    curY += sec.height + 30;
  }

  const totalH = curY + 14;
  const outFile = path.join(SCRIPT_DIR, `batonai-interaction-motion-v1-${CANVAS_W}x${totalH}.svg`);

  const badgeSpec = {
    h: 32,
    px: 14,
    bg: '#edf7fe',
    textColor: '#0369a1',
    size: 12.5,
    weight: 600,
  };
  const badgeMeasure = pill(0, 0, 'v1 · Mac 14" & 27" · Affinity Editable', badgeSpec);
  const badgeX = CANVAS_W - CANVAS_PAD - 22 - badgeMeasure.w;

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${CANVAS_W}" height="${totalH}" viewBox="0 0 ${CANVAS_W} ${totalH}">
  <title>BatonAI Interaction &amp; Motion Design Spec v1 — All Pages Transition System (Light &amp; Dark)</title>
  <defs>
    <filter id="shadow-floating-light" x="-25%" y="-25%" width="150%" height="170%">
      <feGaussianBlur stdDeviation="8.5"/>
    </filter>
    <filter id="shadow-floating-dark" x="-25%" y="-25%" width="150%" height="170%">
      <feGaussianBlur stdDeviation="10"/>
    </filter>
    ${clips.join('\n    ')}
  </defs>

  <!-- Artboard Backdrop -->
  <rect x="0" y="0" width="${CANVAS_W}" height="${totalH}" fill="#e6eaef"/>

  <!-- Top Board Title Banner -->
  <rect x="24" y="20" width="${CANVAS_W - 48}" height="86" rx="12" fill="#ffffff" stroke="#0f1720" stroke-opacity="0.08" stroke-width="1"/>
  ${tx(48, 54, 'BatonAI Interaction & Motion Design Spec v1 · Cross-Page Transition System', { size: 21, weight: 700, fill: '#111418' })}
  ${tx(48, 82, 'Left: Light Mode (1440px)   ·   Right: Dark Mode (1440px)   ·   Restrained Fast-Out Curves · Zero Bounce · Zero Focus Outline · prefers-reduced-motion Safe', { size: 13.5, fill: '#646e7c' })}
  ${pill(badgeX, 47, 'v1 · Mac 14" & 27" · Affinity Editable', badgeSpec).svg}

  ${renderedSections.join('\n\n  ')}
</svg>
`;

  fs.writeFileSync(outFile, svg, 'utf8');
  process.stdout.write(
    `Generated ${outFile} (${(svg.length / 1024).toFixed(1)} KB, ${CANVAS_W}x${totalH})\n`,
  );
}

generate();
