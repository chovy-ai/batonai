import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  batonIcon,
  ph,
  renderAntigravityLogo,
  renderBatonIcon,
  renderBatonMark,
} from './baton-icons-svg.mjs';
import { buildComposerStateBoard } from './composer-state-panels.mjs';
import { buildConversationStreamBoard } from './conversation-stream-board.mjs';
import { buildConversationWorkspaceV24Board } from './conversation-workspace-v24-board.mjs';
import { buildForkModelProviderV25Board } from './fork-model-provider-v25-board.mjs';
import { buildHumanistIconSection, buildMaestroIconH } from './icon-humanist-section.mjs';
import { buildIconSystemV25Board } from './icon-system-v25-board.mjs';
import { buildPageAlignmentBoard } from './page-alignment-board.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '../..');
const OUT_DIR = SCRIPT_DIR;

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

const DARK = {
  slug: 'dark',
  shell: '#08090c',
  sidebar: '#0f1117',
  canvas: '#151821',
  popover: '#1c212c',
  composerTray: '#1b202b',
  composerInner: '#232937',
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
  badgeTones: [
    { fill: '#132030', text: '#7dd3fc' },
    { fill: '#1a1c31', text: '#a5b4fc' },
    { fill: '#211a31', text: '#c4b5fd' },
    { fill: '#2b1620', text: '#fda4af' },
    { fill: '#2a2013', text: '#fcd34d' },
    { fill: '#12261f', text: '#6ee7b7' },
    { fill: '#122525', text: '#5eead4' },
    { fill: '#1c2029', text: '#cbd5e1' },
  ],
  successText: '#6ee7b7',
  warningText: '#fbbf24',
  claude: '#D97757',
  openai: '#ffffff',
};

const LIGHT = {
  slug: 'light',
  shell: '#eef1f5',
  sidebar: '#f8f9fb',
  canvas: '#ffffff',
  popover: '#ffffff',
  composerTray: '#f5f7fa',
  composerInner: '#ffffff',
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
  badgeTones: [
    { fill: '#edf7fe', text: '#0369a1' },
    { fill: '#eef2ff', text: '#4338ca' },
    { fill: '#f3effe', text: '#6d28d9' },
    { fill: '#fff0f2', text: '#be123c' },
    { fill: '#fef8e6', text: '#b45309' },
    { fill: '#e8f9f1', text: '#047857' },
    { fill: '#e8fbf8', text: '#0f766e' },
    { fill: '#eff3f7', text: '#334155' },
  ],
  successText: '#047857',
  warningText: '#92400e',
  claude: '#D97757',
  openai: '#000000',
};

function buildElevationDefs() {
  return `
    <!-- 浮层 Panel 多层立体投影（漫射环境影 + 近景接触影，Affinity Designer 可直接编辑高斯模糊图层） -->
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
    <filter id="shadow-panel-sm-light" x="-45%" y="-45%" width="190%" height="190%">
      <feGaussianBlur stdDeviation="6.5"/>
    </filter>
    <filter id="shadow-panel-sm-dark" x="-45%" y="-45%" width="190%" height="190%">
      <feGaussianBlur stdDeviation="7.5"/>
    </filter>
    <filter id="shadow-panel-lg-light" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="18"/>
    </filter>
    <filter id="shadow-panel-lg-dark" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="19"/>
    </filter>
    <!-- 输入框外层托盘轻浮立体投影（漫射柔影 + 接触影）；内层输入卡无投影，仅保留极细发丝外环 -->
    <filter id="shadow-composer-tray-light" x="-20%" y="-45%" width="140%" height="190%">
      <feGaussianBlur stdDeviation="7.5"/>
    </filter>
    <filter id="shadow-composer-tray-dark" x="-20%" y="-45%" width="140%" height="190%">
      <feGaussianBlur stdDeviation="8"/>
    </filter>
    <filter id="shadow-composer-card-light" x="-15%" y="-35%" width="130%" height="170%">
      <feGaussianBlur stdDeviation="2"/>
    </filter>
    <filter id="shadow-composer-card-dark" x="-15%" y="-35%" width="130%" height="170%">
      <feGaussianBlur stdDeviation="2.2"/>
    </filter>`;
}

function renderPanelSurface(x, y, w, h, rx, theme, variant = 'md') {
  const isDark = theme.slug === 'dark';
  const shadowColor = isDark ? '#000000' : '#0f1720';
  const strokeOp = isDark ? '0.11' : '0.09';

  const layers =
    variant === 'sm'
      ? isDark
        ? [
            { dy: 5, op: '0.48', filter: 'shadow-panel-sm-dark' },
            { dy: 1.5, op: '0.30', filter: 'shadow-composer-card-dark' },
          ]
        : [
            { dy: 4, op: '0.11', filter: 'shadow-panel-sm-light' },
            { dy: 1, op: '0.06', filter: 'shadow-composer-card-light' },
          ]
      : variant === 'lg'
        ? isDark
          ? [
              { dy: 15, op: '0.62', filter: 'shadow-panel-lg-dark' },
              { dy: 4, op: '0.40', filter: 'shadow-panel-key-dark' },
            ]
          : [
              { dy: 13, op: '0.15', filter: 'shadow-panel-lg-light' },
              { dy: 3.5, op: '0.075', filter: 'shadow-panel-key-light' },
            ]
        : isDark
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

function renderComposerTrayRect(x, y, w, h, rx, theme, opts = {}) {
  const isDark = theme.slug === 'dark';
  const shadowColor = isDark ? '#000000' : '#0f1720';
  const fillOpAttr = opts.fillOpacity !== undefined ? ` fill-opacity="${opts.fillOpacity}"` : '';
  const ambientDy = isDark ? 4 : 3.5;
  const ambientOp = isDark ? '0.42' : '0.095';
  const contactDy = isDark ? 1.5 : 1;
  const contactOp = isDark ? '0.24' : '0.05';
  const trayFilter = isDark ? 'shadow-composer-tray-dark' : 'shadow-composer-tray-light';
  const contactFilter = isDark ? 'shadow-composer-card-dark' : 'shadow-composer-card-light';
  const hairlineOp = isDark ? '0.08' : '0.055';
  return `<rect x="${x}" y="${y + ambientDy}" width="${w}" height="${h}" rx="${rx}" fill="${shadowColor}" fill-opacity="${ambientOp}" filter="url(#${trayFilter})"/>
    <rect x="${x}" y="${y + contactDy}" width="${w}" height="${h}" rx="${rx}" fill="${shadowColor}" fill-opacity="${contactOp}" filter="url(#${contactFilter})"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${theme.composerTray}"${fillOpAttr} stroke="${theme.borderSubtle}" stroke-opacity="${hairlineOp}" stroke-width="0.5"/>`;
}

function renderComposerCardRect(x, y, w, h, rx, theme, opts = {}) {
  const isDark = theme.slug === 'dark';
  const active = Boolean(opts.active);
  const hairlineOp = active ? (isDark ? '0.2' : '0.18') : isDark ? '0.11' : '0.1';
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${theme.composerInner}" stroke="${active ? theme.borderControl : theme.borderSubtle}" stroke-opacity="${hairlineOp}" stroke-width="0.5"/>`;
}

function renderMergedTabFill(tabX, tabY, tabW, sheetY, fill, opts = {}) {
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

function renderMergedSheetOutline(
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

function icon(x, y, size, color, inner, strokeWidth = 2, opacity) {
  if (inner && typeof inner === 'object' && (inner.baton || inner.phosphor)) {
    return renderBatonIcon(x, y, size, color, inner, opacity);
  }
  const scale = size / 24;
  const op = opacity !== undefined ? ` stroke-opacity="${opacity}"` : '';
  return `<g transform="translate(${x} ${y}) scale(${scale.toFixed(4)})" fill="none" stroke="${color}"${op} stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${inner}</g>`;
}

function claudeBrandIcon(x, y, size, fill = '#D97757', opacity = 1) {
  const scale = size / 24;
  const op = opacity < 1 ? ` fill-opacity="${opacity}"` : '';
  return `<g id="Claude_Code_Icon" transform="translate(${x} ${y}) scale(${scale.toFixed(5)})"><path fill="${fill}"${op} d="${CLAUDE_PATH_D}"/></g>`;
}

function openaiBrandIcon(x, y, size, fill, opacity = 1) {
  const scale = size / 358;
  const op = opacity < 1 ? ` fill-opacity="${opacity}"` : '';
  return `<g id="OpenAI_Codex_Icon" transform="translate(${x} ${y}) scale(${scale.toFixed(5)}) translate(-179 -179)"><path fill="${fill}"${op} d="${OPENAI_PATH_D}"/></g>`;
}

function antigravityBrandIcon(x, y, size, color, opacity = 1) {
  return renderAntigravityLogo(x, y, size, color, opacity);
}

function quotaRingTone(ratio, theme, active = false) {
  const isDark = theme.slug === 'dark';
  if (ratio >= 0.9) {
    return isDark ? '#fb7185' : '#dc2626';
  }
  if (ratio >= 0.75) {
    return isDark ? '#fbbf24' : '#d97706';
  }
  if (active) {
    return theme.text;
  }
  return isDark ? '#c5cdd8' : '#4b5563';
}

function renderQuotaRing(cx, cy, ratio, theme, opts = {}) {
  const { r = 7.25, strokeW = 2.1, active = false, hitR = 13 } = opts;
  const clamped = Math.max(0, Math.min(1, ratio));
  const isDark = theme.slug === 'dark';
  const trackColor = isDark ? '#ffffff' : '#0f1720';
  const trackOp = isDark ? '0.16' : '0.14';
  const arcColor = quotaRingTone(clamped, theme, active);
  const bg = active
    ? `<circle cx="${cx}" cy="${cy}" r="${hitR}" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
    : '';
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
    ${bg}
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${trackColor}" stroke-opacity="${trackOp}" stroke-width="${strokeW}"/>
    ${arc}
  </g>`;
}

const ICONS = {
  chat: ph('ChatCircle'),
  chatActive: ph('ChatCircle', { weight: 'duotone' }),
  search: ph('MagnifyingGlass'),
  inbox: ph('Tray'),
  tasks: ph('CheckSquare'),
  bot: ph('Robot'),
  skills: ph('BookOpen'),
  folder: ph('Folder'),
  settings: ph('GearSix'),
  panelLeftClose: ph('SidebarSimple'),
  panelRightOpen: ph('Sidebar', { mirrored: true }),
  chevLeft: ph('CaretLeft'),
  chevRight: ph('CaretRight'),
  chevDown: ph('CaretDown'),
  plus: ph('Plus'),
  close: ph('X'),
  pencil: ph('PencilSimple'),
  ellipsis: ph('DotsThree'),
  pin: ph('PushPin'),
  circleCheck: ph('CheckCircle'),
  loader: ph('CircleNotch'),
  terminal: ph('Terminal'),
  monitor: ph('Monitor'),
  cloud: ph('Cloud'),
  server: ph('HardDrives'),
  check: ph('Check'),
  starFilled: ph('Star', { weight: 'fill' }),
  zap: ph('Lightning'),
  chevUp: ph('CaretUp'),
  gitBranch: ph('GitBranch'),
  fileCode: ph('FileCode'),
  arrowUp: ph('ArrowUp'),
  atSign: ph('At'),
  shield: ph('ShieldCheck'),
  lockOpen: batonIcon('LockOpen'),
  refresh: ph('ArrowClockwise'),
};

function renderCard(c, cx, cy, cw, theme) {
  const selectedRect = c.selected
    ? `<rect x="${cx}" y="${cy}" width="${cw}" height="68" rx="8" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
    : '';

  const tone = theme.badgeTones[c.toneIndex ?? 0];
  const badge = c.monogram
    ? `<rect x="${cx + 12}" y="${cy + 9}" width="18" height="18" rx="3" fill="${tone.fill}"/>` +
      text(cx + 21, cy + 21.5, c.monogram, {
        fill: tone.text,
        size: 10.5,
        weight: 600,
        font: MONO,
        anchor: 'middle',
      })
    : `<rect x="${cx + 12.5}" y="${cy + 9.5}" width="17" height="17" rx="3" fill="none" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="1" stroke-dasharray="2.5 2"/>`;

  let rightLine1 = '';
  if (c.state === 'done') {
    rightLine1 =
      icon(cx + cw - 56, cy + 12, 12, theme.successText, ICONS.circleCheck, 1.9) +
      text(cx + cw - 12, cy + 21.5, 'Done', {
        fill: theme.successText,
        size: 11,
        weight: 500,
        anchor: 'end',
      });
  } else if (c.state === 'working') {
    rightLine1 =
      icon(cx + cw - 96, cy + 12, 12, theme.accent, ICONS.loader, 2) +
      text(cx + cw - 12, cy + 21.5, `Running ${c.time}`, {
        fill: theme.accent,
        size: 11,
        weight: 500,
        anchor: 'end',
      });
  } else {
    rightLine1 =
      (c.pinned ? icon(cx + cw - 46, cy + 12, 12, theme.textMuted, ICONS.pin, 2) : '') +
      text(cx + cw - 12, cy + 21.5, c.time, {
        fill: theme.textMuted,
        size: 11,
        font: MONO,
        anchor: 'end',
      });
  }

  const provOp = c.state === 'working' || c.selected ? 1 : 0.78;
  const providerSvg =
    c.provider === 'claude'
      ? claudeBrandIcon(cx + cw - 28, cy + 44, 16, theme.claude, provOp)
      : openaiBrandIcon(cx + cw - 28, cy + 44, 16, theme.openai, provOp);

  return `<g id="${c.id}">
    ${selectedRect}
    ${badge}
    ${text(cx + 36, cy + 21.5, c.project, { fill: theme.textMuted, size: 11 })}
    ${rightLine1}
    ${text(cx + 12, cy + 40, c.title, { fill: theme.text, size: 12, weight: 500 })}
    ${text(cx + 12, cy + 57, c.cwd, { fill: theme.textMuted, size: 11, font: MONO })}
    ${providerSvg}
  </g>`;
}

function buildWindowParts(theme) {
  const W = 1280;
  const H = 820;
  const railW = 48;
  const topH = 40;
  const gutter = 6;
  const sheetR = 10;
  const composerR = 14;
  const sheetX = railW;
  const sheetY = topH;
  const sheetW = W - railW - gutter;
  const sheetH = H - topH - gutter;
  const sideW = 288;
  const mainX = sheetX + sideW;
  const mainW = sheetW - sideW;

  const railItems = [
    { id: '导航_对话', glyph: ICONS.chatActive, active: true },
    { id: '导航_搜索', glyph: ICONS.search, active: false },
    { id: '导航_收件箱', glyph: ICONS.inbox, active: false },
    { id: '导航_任务', glyph: ICONS.tasks, active: false },
    { id: '导航_智能体', glyph: ICONS.bot, active: false },
    { id: '导航_技能', glyph: ICONS.skills, active: false },
    { id: '导航_项目', glyph: ICONS.folder, active: false },
  ];

  const railSvg = railItems
    .map((item, idx) => {
      const y = topH + 8 + idx * 42;
      const activeMarkup = item.active
        ? `<rect x="2" y="${y + 8}" width="2" height="20" rx="1" fill="${theme.text}"/>` +
          `<rect x="6" y="${y}" width="36" height="36" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
        : '';
      return `<g id="${item.id}">
        ${activeMarkup}
        ${icon(15, y + 9, 18, item.active ? theme.text : theme.textMuted, item.glyph, 1.75)}
      </g>`;
    })
    .join('\n');

  const activeTabX = 172;
  const activeTabY = 5;
  const activeTabW = 190;
  const tabs = [
    {
      id: '标签_01_重启本地进程',
      title: 'Restart Desktop app',
      icon: ICONS.chatActive,
      active: true,
      x: activeTabX,
      w: activeTabW,
    },
    {
      id: '标签_02_新对话',
      title: 'New chat',
      icon: ICONS.pencil,
      active: false,
      x: activeTabX + activeTabW + 14,
      w: 96,
    },
  ];

  const tabsSvg = tabs
    .map((t) => {
      const tx = t.x;
      const tw = t.w;
      const ty = activeTabY;
      const bg = t.active
        ? renderMergedTabFill(tx, ty, tw, sheetY, theme.canvas, { topRadius: 8, flareRadius: 9 })
        : '';
      return `<g id="${t.id}">
        ${bg}
        ${icon(tx + 10, ty + 9, 13, t.active ? theme.text : theme.textMuted, t.icon, 1.8, t.active ? 0.92 : 0.78)}
        ${text(tx + 28, ty + 19.5, t.title, {
          fill: t.active ? theme.text : theme.textMuted,
          size: 12,
          weight: t.active ? 500 : 400,
        })}
        ${t.active ? icon(tx + tw - 20, ty + 10, 11, theme.textMuted, ICONS.close, 2, 0.78) : ''}
      </g>`;
    })
    .join('\n');

  const completedCards = [
    {
      id: '会话卡片_已完成未读',
      monogram: 'BA',
      toneIndex: 0,
      project: 'chovy-ai/batonai',
      time: 'now',
      state: 'done',
      pinned: false,
      selected: false,
      title: 'Align Devin desktop layout',
      cwd: '~/Desktop/new-multica',
      provider: 'claude',
    },
    {
      id: '会话卡片_当前选中',
      monogram: 'BA',
      toneIndex: 0,
      project: 'chovy-ai/batonai',
      time: '6m',
      state: 'idle',
      pinned: true,
      selected: true,
      title: 'Restart Desktop app process',
      cwd: '~/Desktop/new-multica',
      provider: 'claude',
    },
    {
      id: '会话卡片_多仓库不同色板',
      monogram: 'CM',
      toneIndex: 3,
      project: 'chovy-multica',
      time: '28m',
      state: 'idle',
      pinned: false,
      selected: false,
      title: 'Debug local app & daemon sync',
      cwd: '~/Desktop/chovy-multica',
      provider: 'codex',
    },
    {
      id: '会话卡片_未分配项目',
      monogram: '',
      project: 'Unassigned',
      time: '7h',
      state: 'idle',
      pinned: false,
      selected: false,
      title: 'Stream reconnect stress test',
      cwd: '~/workspace/scratch',
      provider: 'codex',
    },
  ];

  const workingCard = {
    id: '进行中卡片_01',
    monogram: 'BA',
    toneIndex: 0,
    project: 'chovy-ai/batonai',
    time: '19m',
    state: 'working',
    pinned: false,
    selected: false,
    title: 'Refactor thread panel & groups',
    cwd: '~/Desktop/new-multica',
    provider: 'claude',
  };

  const completedStartY = sheetY + 76;
  const completedSvg = completedCards
    .map((c, idx) => renderCard(c, sheetX + 6, completedStartY + idx * 72, sideW - 12, theme))
    .join('\n');

  const settledY = sheetY + sheetH - 26;
  const workingHeaderY = settledY - 94;
  const workingCardSvg = renderCard(
    workingCard,
    sheetX + 6,
    workingHeaderY + 24,
    sideW - 12,
    theme,
  );

  const podW = 740;
  const podH = 132;
  const podX = mainX + Math.round((mainW - podW) / 2);
  const podY = sheetY + sheetH - podH - 24;
  const innerX = podX + 4;
  const innerY = podY + 36;
  const innerW = podW - 8;
  const innerH = podH - 40;
  const mainCenterX = mainX + Math.round(mainW / 2);
  const welcomeY = sheetY + 296;
  const clipId = `clip-workspace-sheet-${theme.slug}`;
  const brandIconH = buildMaestroIconH(`batonWelcomeH_${theme.slug}`);

  return {
    clipDef: `<clipPath id="${clipId}"><rect x="${sheetX}" y="${sheetY}" width="${sheetW}" height="${sheetH}" rx="${sheetR}"/></clipPath>\n    ${brandIconH.defs}`,
    body: `
    <g id="外框底色_1280x820">
      <rect x="0" y="0" width="${W}" height="${H}" fill="${theme.shell}"/>
    </g>

    <g id="顶栏_40px">
      <g id="窗口红绿灯">
        <circle cx="20" cy="20" r="6" fill="#ff5f57"/>
        <circle cx="40" cy="20" r="6" fill="#febc2e"/>
        <circle cx="60" cy="20" r="6" fill="#28c840"/>
      </g>
      <g id="侧栏开关与历史导航">
        ${icon(84, 13, 14, theme.textMuted, ICONS.panelLeftClose, 1.75)}
        ${icon(114, 13, 14, theme.textMuted, ICONS.chevLeft, 1.8)}
        ${icon(142, 13, 14, theme.textMuted, ICONS.chevRight, 1.8, 0.4)}
      </g>
      <g id="多标签条">
        ${tabsSvg}
        ${icon(tabs[tabs.length - 1].x + tabs[tabs.length - 1].w + 6, 13, 14, theme.textMuted, ICONS.plus, 1.8)}
      </g>
    </g>

    <g id="左侧图标栏_48px">
      ${railSvg}
      <g id="底部_设置">
        ${icon(15, H - 34, 18, theme.textMuted, ICONS.settings, 1.75)}
      </g>
    </g>

    <g id="工作台画布_r10" clip-path="url(#${clipId})">
      <rect x="${sheetX}" y="${sheetY}" width="${sheetW}" height="${sheetH}" rx="${sheetR}" fill="${theme.canvas}"/>

      <g id="对话侧栏_288px">
        <rect x="${sheetX}" y="${sheetY}" width="${sideW}" height="${sheetH}" fill="${theme.canvas}"/>
        <line x1="${mainX}" y1="${sheetY}" x2="${mainX}" y2="${sheetY + sheetH}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

        <g id="侧栏头部_Devin风格">
          ${text(sheetX + 12, sheetY + 25, 'Conversations', { fill: theme.text, size: 14, weight: 500 })}
          ${icon(mainX - 26, sheetY + 13, 14, theme.textMuted, ICONS.ellipsis, 1.8)}
          <rect x="${sheetX + 10}" y="${sheetY + 40}" width="${sideW - 20}" height="28" rx="6" fill="${theme.slug === 'dark' ? theme.popover : theme.secondary}"/>
          ${icon(sheetX + 18, sheetY + 47, 14, theme.textMuted, ICONS.plus, 1.8)}
          ${text(sheetX + 38, sheetY + 58.5, 'New conversation', { fill: theme.text, size: 13, weight: 500 })}
          ${text(mainX - 18, sheetY + 58, '⌘ N', { fill: theme.textMuted, size: 12, font: MONO, anchor: 'end', opacity: '0.8' })}
        </g>

        <g id="主对话列表_T3卡片">
          ${completedSvg}
        </g>

        <g id="分类_进行中_Working">
          ${text(sheetX + 18, workingHeaderY + 15, 'In progress', { fill: theme.textMuted, size: 11, weight: 500 })}
          ${icon(mainX - 24, workingHeaderY + 5, 13, theme.textMuted, ICONS.chevDown, 2)}
          ${workingCardSvg}
        </g>

        <g id="分类_已归档_Settled">
          ${text(sheetX + 18, settledY + 15, 'Archived', { fill: theme.textMuted, size: 11, weight: 400 })}
          ${icon(mainX - 24, settledY + 5, 13, theme.textMuted, ICONS.chevRight, 2)}
        </g>
      </g>

      <g id="主画布_新对话">
        <g id="页头操作区_44px">
          ${icon(mainX + mainW - 28, sheetY + 15, 14, theme.textMuted, ICONS.panelRightOpen, 1.75)}
        </g>

        <g id="居中欢迎区">
          ${renderBatonMark(mainCenterX - 18, welcomeY - 56, 36, theme.text, 0.85)}
          ${text(mainCenterX, welcomeY + 6, 'Ready when you are. What shall we build?', { fill: theme.text, size: 22, weight: 600, anchor: 'middle' })}
        </g>

        <g id="双层嵌套输入框_底置">
          <!-- 外层托盘：以 shadow 模拟 0.5px 极细外边框与柔底影（无硬 1px border） -->
          ${renderComposerTrayRect(podX, podY, podW, podH, 18, theme)}
          <g id="输入框顶部上下文栏">
            ${icon(podX + 17, podY + 11.5, 13, theme.textMuted, ICONS.folder, 1.75)}
            ${text(podX + 36, podY + 22, 'new-multica', { fill: theme.textMuted, size: 12 })}

            ${icon(podX + 124, podY + 11.5, 13, theme.textMuted, ICONS.gitBranch, 1.75)}
            ${text(podX + 142, podY + 22, 'codex/devin-ui-architec...', { fill: theme.textMuted, size: 12, font: MONO })}
          </g>

          <!-- 内层输入卡片：以 shadow 模拟 0.5px 极细外边框与接触影 -->
          <g id="输入框内层卡片_r14">
            ${renderComposerCardRect(innerX, innerY, innerW, innerH, composerR, theme)}
            ${text(innerX + 16, innerY + 28, 'Describe what you want to build, @ to reference files or skills, / for commands', { fill: theme.textMuted, size: 13.5, opacity: '0.78' })}

            <!-- 底部左侧：附件 + 柔底高亮模型选择器（无向下箭头） -->
            ${icon(innerX + 14, innerY + 62, 15, theme.textMuted, ICONS.plus, 1.85)}
            <rect x="${innerX + 36}" y="${innerY + 55}" width="178" height="28" rx="7" fill="${theme.selection}" fill-opacity="${theme.selectionSoftOp}"/>
            ${claudeBrandIcon(innerX + 44, innerY + 62, 14, theme.claude, 1)}
            ${text(innerX + 64, innerY + 73.5, 'Claude Sonnet 4.6', { fill: theme.text, size: 12.5, weight: 500 })}
            ${text(innerX + 179, innerY + 73.5, 'High', { fill: theme.textMuted, size: 12.5, weight: 400 })}

            <!-- 底部右侧：圆圈额度展示 Icon（悬停/点击弹出上下文与额度详情） + 圆形主发送按钮 -->
            ${renderQuotaRing(innerX + innerW - 56, innerY + 69, 0.38, theme)}
            <circle cx="${innerX + innerW - 22}" cy="${innerY + 69}" r="14" fill="${theme.actionFill}"/>
            ${icon(innerX + innerW - 29, innerY + 62, 14, theme.actionText, ICONS.arrowUp, 2.2)}
          </g>
        </g>
      </g>
    </g>

    ${renderMergedSheetOutline(sheetX, sheetY, sheetW, sheetH, sheetR, activeTabX, activeTabY, activeTabW, theme, { topRadius: 8, flareRadius: 9 })}`,
  };
}

function buildSideBySideSvg() {
  const winW = 1280;
  const winH = 820;
  const gap = 64;
  const boardOffsetY = winH + 56;
  const totalW = winW * 2 + gap;
  const light = buildWindowParts(LIGHT);
  const dark = buildWindowParts(DARK);
  const helpers = {
    text,
    icon,
    claudeBrandIcon,
    openaiBrandIcon,
    antigravityBrandIcon,
    renderQuotaRing,
    quotaRingTone,
    ICONS,
    MONO,
    renderPanelSurface,
    renderComposerTrayRect,
    renderComposerCardRect,
    renderMergedTabFill,
    renderMergedSheetOutline,
  };
  const lightBoard = buildComposerStateBoard(LIGHT, helpers);
  const darkBoard = buildComposerStateBoard(DARK, helpers);
  const streamOffsetY = boardOffsetY + lightBoard.height + 56;
  const lightStream = buildConversationStreamBoard(LIGHT, helpers);
  const darkStream = buildConversationStreamBoard(DARK, helpers);
  const alignOffsetY = streamOffsetY + lightStream.height + 56;
  const lightAlign = buildPageAlignmentBoard(LIGHT, helpers);
  const darkAlign = buildPageAlignmentBoard(DARK, helpers);
  const iconOffsetY = alignOffsetY + lightAlign.height + 56;
  const iconSection = buildHumanistIconSection(totalW, helpers);
  const v24OffsetY = iconOffsetY + iconSection.height + 56;
  const lightV24 = buildConversationWorkspaceV24Board(LIGHT, helpers);
  const darkV24 = buildConversationWorkspaceV24Board(DARK, helpers);
  const v25IconOffsetY = v24OffsetY + lightV24.height + 56;
  const lightV25Icons = buildIconSystemV25Board(LIGHT, helpers);
  const darkV25Icons = buildIconSystemV25Board(DARK, helpers);
  const v25FlowOffsetY = v25IconOffsetY + lightV25Icons.height + 56;
  const lightV25Flows = buildForkModelProviderV25Board(LIGHT, helpers);
  const darkV25Flows = buildForkModelProviderV25Board(DARK, helpers);
  const totalH = v25FlowOffsetY + lightV25Flows.height;

  return {
    totalW,
    totalH,
    v24OffsetY,
    v24Height: lightV24.height,
    svg: `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}" viewBox="0 0 ${totalW} ${totalH}">
  <title>BatonAI Desktop UI All-in-One Spec v25 (Self-Owned Icons, Fork, Model &amp; Provider Flows)</title>
  <defs>
    ${buildElevationDefs()}
    ${light.clipDef}
    ${dark.clipDef}
    ${lightAlign.clipDef}
    ${darkAlign.clipDef}
    ${iconSection.defs}
    ${lightV24.clipDef}
    ${darkV24.clipDef}
  </defs>
  <g id="布局">
    <g id="整页_亮色模式_1280x820" transform="translate(0 0)">
      ${light.body}
    </g>
    <g id="整页_暗色模式_1280x820" transform="translate(${winW + gap} 0)">
      ${dark.body}
    </g>
    <g id="输入框状态板_亮色" transform="translate(0 ${boardOffsetY})">
      ${lightBoard.body}
    </g>
    <g id="输入框状态板_暗色" transform="translate(${winW + gap} ${boardOffsetY})">
      ${darkBoard.body}
    </g>
    <g id="对话流元素板_亮色" transform="translate(0 ${streamOffsetY})">
      ${lightStream.body}
    </g>
    <g id="对话流元素板_暗色" transform="translate(${winW + gap} ${streamOffsetY})">
      ${darkStream.body}
    </g>
    <g id="整页对齐板_亮色" transform="translate(0 ${alignOffsetY})">
      ${lightAlign.body}
    </g>
    <g id="整页对齐板_暗色" transform="translate(${winW + gap} ${alignOffsetY})">
      ${darkAlign.body}
    </g>
    <g id="产品Icon_科技人文方案" transform="translate(0 ${iconOffsetY})">
      ${iconSection.body}
    </g>
    <g id="v24_活跃对话工作台_亮色" transform="translate(0 ${v24OffsetY})">
      ${lightV24.body}
    </g>
    <g id="v24_活跃对话工作台_暗色" transform="translate(${winW + gap} ${v24OffsetY})">
      ${darkV24.body}
    </g>
    <g id="v25_自研图标体系_亮色" transform="translate(0 ${v25IconOffsetY})">
      ${lightV25Icons.body}
    </g>
    <g id="v25_自研图标体系_暗色" transform="translate(${winW + gap} ${v25IconOffsetY})">
      ${darkV25Icons.body}
    </g>
    <g id="v25_分叉改模型与Provider场景_亮色" transform="translate(0 ${v25FlowOffsetY})">
      ${lightV25Flows.body}
    </g>
    <g id="v25_分叉改模型与Provider场景_暗色" transform="translate(${winW + gap} ${v25FlowOffsetY})">
      ${darkV25Flows.body}
    </g>
  </g>
</svg>
`,
  };
}

fs.mkdirSync(OUT_DIR, { recursive: true });

const { totalW, totalH, svg } = buildSideBySideSvg();
const outPath = path.join(OUT_DIR, `batonai-desktop-all-in-one-v25-${totalW}x${totalH}.svg`);
fs.writeFileSync(outPath, svg, 'utf8');
process.stdout.write(
  `Written 1:1 side-by-side SVG: ${outPath} (${Buffer.byteLength(svg)} bytes)\n`,
);
