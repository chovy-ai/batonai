import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { batonIcon, ph, renderBatonIcon, renderBatonMark } from './baton-icons-svg.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '../..');
const OUT_DIR = SCRIPT_DIR;

const SANS = 'Inter, -apple-system, BlinkMacSystemFont, Helvetica Neue, Arial, sans-serif';
const MONO = 'SF Mono, Menlo, Monaco, monospace';

function icon(x, y, size, color, descriptor, opacity) {
  return renderBatonIcon(x, y, size, color, descriptor, opacity);
}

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

function claudeBrandIcon(x, y, size, fill = '#D97757', opacity = 1) {
  const scale = size / 24;
  const op = opacity < 1 ? ` fill-opacity="${opacity}"` : '';
  return `<g transform="translate(${x} ${y}) scale(${scale.toFixed(5)})"><path fill="${fill}"${op} d="${CLAUDE_PATH_D}"/></g>`;
}

function openaiBrandIcon(x, y, size, fill, opacity = 1) {
  const scale = size / 358;
  const op = opacity < 1 ? ` fill-opacity="${opacity}"` : '';
  return `<g transform="translate(${x} ${y}) scale(${scale.toFixed(5)}) translate(-179 -179)"><path fill="${fill}"${op} d="${OPENAI_PATH_D}"/></g>`;
}

const ICONS = {
  chat: ph('ChatCircle'),
  chatActive: ph('ChatCircle', { weight: 'duotone' }),
  search: ph('MagnifyingGlass'),
  inbox: ph('Tray'),
  tasks: batonIcon('SquareKanban'),
  bot: ph('Robot'),
  skills: ph('BookOpen'),
  folder: ph('Folder'),
  folderPlus: ph('FolderPlus'),
  settings: ph('GearSix'),
  panelLeftClose: batonIcon('PanelLeft'),
  panelRightOpen: batonIcon('PanelRight'),
  chevLeft: ph('CaretLeft'),
  chevRight: ph('CaretRight'),
  chevDown: ph('CaretDown'),
  chevUp: ph('CaretUp'),
  plus: ph('Plus'),
  at: batonIcon('AtSign'),
  close: ph('X'),
  pencil: ph('PencilSimple'),
  ellipsis: ph('DotsThree'),
  pin: ph('PushPin'),
  pinFill: ph('PushPin', { weight: 'fill' }),
  circleCheck: ph('CheckCircle'),
  loader: ph('CircleNotch'),
  gitBranch: ph('GitBranch'),
  arrowUp: ph('ArrowUp'),
  arrowDown: batonIcon('ArrowDown'),
  arrowLeft: batonIcon('ArrowLeft'),
  check: ph('Check'),
};

const LIGHT = {
  slug: 'light',
  boardBg: '#f4f6f9',
  shell: '#eef1f5',
  sidebar: '#f8f9fb',
  canvas: '#ffffff',
  popover: '#ffffff',
  footerBg: '#f9fafb',
  composerTray: '#f5f7fa',
  composerInner: '#ffffff',
  selection: '#0f1720',
  selectionOp: '0.055',
  selectionSoftOp: '0.034',
  hover: '#0f1720',
  hoverOp: '0.03',
  secondary: '#f3f5f8',
  kbdFill: '#f1f3f6',
  kbdStroke: '#0f1720',
  kbdStrokeOp: '0.11',
  borderShell: '#0f1720',
  borderShellOp: '0.085',
  borderSubtle: '#0f1720',
  borderSubtleOp: '0.085',
  borderDivider: '#0f1720',
  borderDividerOp: '0.065',
  borderControl: '#0f1720',
  borderControlOp: '0.14',
  scrimFill: '#f6f8fb',
  scrimOp: '0.68',
  text: '#111418',
  textSecondary: '#3b4351',
  textMuted: '#646e7c',
  textDim: '#8b95a5',
  actionFill: '#111418',
  actionText: '#ffffff',
  accent: '#0369a1',
  accentSurface: '#edf7fe',
  accentBorderOp: '0.24',
  badgeTones: [
    { fill: '#edf7fe', text: '#0369a1' }, // 0 ocean
    { fill: '#eef2ff', text: '#4338ca' }, // 1 indigo
    { fill: '#f3effe', text: '#6d28d9' }, // 2 violet
    { fill: '#fff0f2', text: '#be123c' }, // 3 rose
    { fill: '#fef8e6', text: '#b45309' }, // 4 amber
    { fill: '#e8f9f1', text: '#047857' }, // 5 emerald
    { fill: '#e8fbf8', text: '#0f766e' }, // 6 teal
    { fill: '#eff3f7', text: '#334155' }, // 7 slate
  ],
  successText: '#047857',
  claude: '#D97757',
  openai: '#000000',
};

const DARK = {
  slug: 'dark',
  boardBg: '#06070a',
  shell: '#08090c',
  sidebar: '#0f1117',
  canvas: '#151821',
  popover: '#1a1e28',
  footerBg: '#161a23',
  composerTray: '#1b202b',
  composerInner: '#232937',
  selection: '#ffffff',
  selectionOp: '0.065',
  selectionSoftOp: '0.036',
  hover: '#ffffff',
  hoverOp: '0.035',
  secondary: '#171b24',
  kbdFill: '#232936',
  kbdStroke: '#ffffff',
  kbdStrokeOp: '0.11',
  borderShell: '#ffffff',
  borderShellOp: '0.09',
  borderSubtle: '#ffffff',
  borderSubtleOp: '0.09',
  borderDivider: '#ffffff',
  borderDividerOp: '0.07',
  borderControl: '#ffffff',
  borderControlOp: '0.16',
  scrimFill: '#050608',
  scrimOp: '0.62',
  text: '#eef1f6',
  textSecondary: '#c5cdd8',
  textMuted: '#8b94a3',
  textDim: '#677182',
  actionFill: '#eef1f6',
  actionText: '#0b0d11',
  accent: '#38bdf8',
  accentSurface: '#132030',
  accentBorderOp: '0.32',
  badgeTones: [
    { fill: '#132030', text: '#7dd3fc' }, // 0 ocean
    { fill: '#1a1c31', text: '#a5b4fc' }, // 1 indigo
    { fill: '#211a31', text: '#c4b5fd' }, // 2 violet
    { fill: '#2b1620', text: '#fda4af' }, // 3 rose
    { fill: '#2a2013', text: '#fcd34d' }, // 4 amber
    { fill: '#12261f', text: '#6ee7b7' }, // 5 emerald
    { fill: '#122525', text: '#5eead4' }, // 6 teal
    { fill: '#1c2029', text: '#cbd5e1' }, // 7 slate
  ],
  successText: '#6ee7b7',
  claude: '#D97757',
  openai: '#ffffff',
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

function buildDefs() {
  return `
    <filter id="shadow-command-ambient-light" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="20"/>
    </filter>
    <filter id="shadow-command-key-light" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="5"/>
    </filter>
    <filter id="shadow-command-ambient-dark" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="22"/>
    </filter>
    <filter id="shadow-command-key-dark" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="5.5"/>
    </filter>
    <filter id="shadow-composer-tray-light" x="-20%" y="-45%" width="140%" height="190%">
      <feGaussianBlur stdDeviation="7.5"/>
    </filter>
    <filter id="shadow-composer-tray-dark" x="-20%" y="-45%" width="140%" height="190%">
      <feGaussianBlur stdDeviation="8"/>
    </filter>
    <filter id="bg-soft-blur" x="-4%" y="-4%" width="108%" height="108%">
      <feGaussianBlur stdDeviation="1.8"/>
    </filter>`;
}

function renderCommandSurface(x, y, w, h, rx, theme) {
  const isDark = theme.slug === 'dark';
  const shadowColor = isDark ? '#000000' : '#0f1720';
  const ambientDy = isDark ? 18 : 16;
  const ambientOp = isDark ? '0.68' : '0.16';
  const keyDy = isDark ? 4.5 : 4;
  const keyOp = isDark ? '0.44' : '0.08';
  const strokeOp = isDark ? '0.13' : '0.10';
  const ambFilter = isDark ? 'shadow-command-ambient-dark' : 'shadow-command-ambient-light';
  const keyFilter = isDark ? 'shadow-command-key-dark' : 'shadow-command-key-light';
  return `<rect x="${x}" y="${y + ambientDy}" width="${w}" height="${h}" rx="${rx}" fill="${shadowColor}" fill-opacity="${ambientOp}" filter="url(#${ambFilter})"/>
    <rect x="${x}" y="${y + keyDy}" width="${w}" height="${h}" rx="${rx}" fill="${shadowColor}" fill-opacity="${keyOp}" filter="url(#${keyFilter})"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${theme.popover}" stroke="${theme.borderControl}" stroke-opacity="${strokeOp}" stroke-width="1"/>`;
}

function renderProjectBadge(x, y, opts, theme) {
  const size = opts.size ?? 22;
  const rx = size >= 22 ? 5.5 : 5;
  const fontSize = size >= 22 ? 11 : 10;
  if (opts.isDefault) {
    return `<rect x="${x + 0.5}" y="${y + 0.5}" width="${size - 1}" height="${size - 1}" rx="${rx}" fill="none" stroke="${theme.borderControl}" stroke-opacity="${theme.slug === 'dark' ? '0.44' : '0.42'}" stroke-width="1.25" stroke-dasharray="2.8 2.2"/>`;
  }
  const tone = theme.badgeTones[opts.toneIndex ?? 0];
  return `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${rx}" fill="${tone.fill}"/>
    ${text(x + size / 2, y + size / 2 + fontSize * 0.36, opts.monogram, {
      fill: tone.text,
      size: fontSize,
      weight: 600,
      font: MONO,
      anchor: 'middle',
    })}`;
}

function renderKbdCap(x, y, label, theme, opts = {}) {
  const h = opts.h ?? 24;
  const fontSize = opts.fontSize ?? 12;
  const padX = opts.padX ?? 7;
  const w = opts.w ?? Math.max(24, Math.round(label.length * (fontSize * 0.62) + padX * 2));
  return {
    w,
    svg: `<g>
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="${theme.kbdFill}" stroke="${theme.kbdStroke}" stroke-opacity="${theme.kbdStrokeOp}" stroke-width="0.75"/>
      ${text(x + w / 2, y + h / 2 + fontSize * 0.34, label, {
        fill: theme.textSecondary,
        size: fontSize,
        weight: 500,
        font: opts.sans ? SANS : MONO,
        anchor: 'middle',
      })}
    </g>`,
  };
}

function renderKbdIconCap(x, y, iconDesc, theme) {
  const w = 24;
  const h = 24;
  return {
    w,
    svg: `<g>
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="${theme.kbdFill}" stroke="${theme.kbdStroke}" stroke-opacity="${theme.kbdStrokeOp}" stroke-width="0.75"/>
      ${icon(x + 6, y + 6, 12, theme.textSecondary, iconDesc)}
    </g>`,
  };
}

function renderSidebarCard(c, cx, cy, cw, theme) {
  const selectedRect = c.selected
    ? `<rect x="${cx}" y="${cy}" width="${cw}" height="78" rx="8" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
    : '';
  const badge = renderProjectBadge(
    cx + 10,
    cy + 10,
    { isDefault: !c.monogram, monogram: c.monogram, toneIndex: c.toneIndex, size: 20 },
    theme,
  );
  let rightLine1 = '';
  if (c.state === 'done') {
    rightLine1 =
      icon(cx + cw - 60, cy + 13, 14, theme.successText, ICONS.circleCheck) +
      text(cx + cw - 10, cy + 24, 'Done', {
        fill: theme.successText,
        size: 12,
        weight: 500,
        anchor: 'end',
      });
  } else if (c.state === 'working') {
    rightLine1 =
      icon(cx + cw - 106, cy + 13, 14, theme.accent, ICONS.loader) +
      text(cx + cw - 10, cy + 24, `Running ${c.time}`, {
        fill: theme.accent,
        size: 12,
        weight: 500,
        anchor: 'end',
      });
  } else {
    rightLine1 =
      (c.pinned ? icon(cx + cw - 46, cy + 14, 12, theme.textMuted, ICONS.pin) : '') +
      text(cx + cw - 10, cy + 24, c.time, {
        fill: theme.textMuted,
        size: 12,
        font: MONO,
        anchor: 'end',
      });
  }
  const provOp = c.state === 'working' || c.selected ? 1 : 0.78;
  const providerSvg =
    c.provider === 'claude'
      ? claudeBrandIcon(cx + cw - 26, cy + 51, 16, theme.claude, provOp)
      : openaiBrandIcon(cx + cw - 26, cy + 51, 16, theme.openai, provOp);

  return `<g>
    ${selectedRect}
    ${badge}
    ${text(cx + 36, cy + 24, c.project, { fill: theme.textMuted, size: 12 })}
    ${rightLine1}
    ${text(cx + 10, cy + 45.5, c.title, { fill: theme.text, size: 13.5, weight: 500 })}
    ${text(cx + 10, cy + 65, c.cwd, { fill: theme.textMuted, size: 12, font: MONO })}
    ${providerSvg}
  </g>`;
}

function renderBgComposer(mainX, mainW, sheetY, theme) {
  const podW = 760;
  const podH = 156;
  const podX = mainX + Math.round((mainW - podW) / 2);
  const podY = sheetY + 387;
  const innerX = podX + 4;
  const innerY = podY + 38;
  const innerW = podW - 8;
  const innerH = 112;
  const isDark = theme.slug === 'dark';
  const toolbarMidY = innerY + 80;
  const pillX = innerX + 66;
  const trackColor = isDark ? '#ffffff' : '#0f1720';
  const trackOp = isDark ? '0.16' : '0.14';

  return `
    <rect x="${podX}" y="${podY + 4}" width="${podW}" height="${podH}" rx="18" fill="${isDark ? '#000000' : '#0f1720'}" fill-opacity="${isDark ? '0.40' : '0.08'}" filter="url(#${isDark ? 'shadow-composer-tray-dark' : 'shadow-composer-tray-light'})"/>
    <rect x="${podX}" y="${podY}" width="${podW}" height="${podH}" rx="18" fill="${theme.composerTray}" stroke="${theme.borderSubtle}" stroke-opacity="0.07" stroke-width="0.6"/>
    ${icon(podX + 16, podY + 11.5, 15, theme.textMuted, ICONS.folder)}
    ${text(podX + 37, podY + 23.5, 'new-multica', { fill: theme.textMuted, size: 13 })}
    ${icon(podX + 132, podY + 11.5, 15, theme.textMuted, ICONS.gitBranch)}
    ${text(podX + 153, podY + 23.5, 'codex/conversation-project-picker', { fill: theme.textMuted, size: 13, font: MONO })}
    <rect x="${innerX}" y="${innerY}" width="${innerW}" height="${innerH}" rx="14" fill="${theme.composerInner}" stroke="${theme.borderSubtle}" stroke-opacity="${isDark ? '0.11' : '0.1'}" stroke-width="0.5"/>
    ${text(innerX + 16, innerY + 30, 'Describe what you want to build, @ to reference files or skills, / for commands', { fill: theme.textMuted, size: 14, opacity: '0.78' })}
    ${icon(innerX + 14, innerY + 72, 16, theme.textMuted, ICONS.plus)}
    ${icon(innerX + 40, innerY + 72, 16, theme.textMuted, ICONS.at)}
    <rect x="${pillX}" y="${innerY + 65}" width="208" height="30" rx="8" fill="${theme.selection}" fill-opacity="${theme.selectionSoftOp}"/>
    ${claudeBrandIcon(pillX + 9, innerY + 72, 16, theme.claude, 1)}
    ${text(pillX + 31, innerY + 84.5, 'Claude Sonnet 4.6', { fill: theme.text, size: 13.5, weight: 500 })}
    ${text(pillX + 165, innerY + 84.5, 'High', { fill: theme.textMuted, size: 13 })}
    <circle cx="${innerX + innerW - 60}" cy="${toolbarMidY}" r="7.9" fill="none" stroke="${trackColor}" stroke-opacity="${trackOp}" stroke-width="2.2"/>
    <g opacity="0.4">
      <circle cx="${innerX + innerW - 23}" cy="${toolbarMidY}" r="15" fill="${theme.actionFill}"/>
      ${icon(innerX + innerW - 31, innerY + 72, 16, theme.actionText, ICONS.arrowUp)}
    </g>`;
}

function buildSidebarConversations() {
  const completedCards = [
    {
      monogram: 'BA',
      toneIndex: 0,
      project: 'chovy-ai/batonai',
      time: 'now',
      state: 'done',
      pinned: false,
      selected: false,
      title: 'Align project picker modal spec',
      cwd: '~/Desktop/new-multica',
      provider: 'claude',
    },
    {
      monogram: 'BA',
      toneIndex: 0,
      project: 'chovy-ai/batonai',
      time: '6m',
      state: 'idle',
      pinned: true,
      selected: true,
      title: 'Consolidate folder project service',
      cwd: '~/Desktop/new-multica',
      provider: 'claude',
    },
    {
      monogram: 'CM',
      toneIndex: 3,
      project: 'chovy-multica',
      time: '28m',
      state: 'idle',
      pinned: false,
      selected: false,
      title: 'Verify workpanel persistence',
      cwd: '~/Desktop/chovy-multica',
      provider: 'codex',
    },
    {
      monogram: '',
      toneIndex: 0,
      project: 'No project',
      time: '4h',
      state: 'idle',
      pinned: false,
      selected: false,
      title: 'Quick scratchpad draft',
      cwd: '~/workspace/scratch',
      provider: 'codex',
    },
  ];
  const workingCard = {
    monogram: 'MA',
    toneIndex: 2,
    project: 'multica',
    time: '12m',
    state: 'working',
    pinned: false,
    selected: false,
    title: 'Sync daemon event replay',
    cwd: '~/workspace/multica',
    provider: 'claude',
  };
  return { completedCards, workingCard };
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

function renderDesktopBackground(theme, clipId) {
  const W = 1440;
  const H = 900;
  const railW = 48;
  const topH = 40;
  const gutter = 6;
  const sheetR = 10;
  const sheetX = railW;
  const sheetY = topH;
  const sheetW = W - railW - gutter;
  const sheetH = H - topH - gutter;
  const sideW = 276;
  const mainX = sheetX + sideW;
  const mainW = sheetW - sideW;

  const railItems = [
    { glyph: ICONS.chatActive, active: true },
    { glyph: ICONS.search, active: false },
    { glyph: ICONS.inbox, active: false },
    { glyph: ICONS.tasks, active: false },
    { glyph: ICONS.bot, active: false },
    { glyph: ICONS.skills, active: false },
  ];

  const railSvg = railItems
    .map((item, idx) => {
      const y = topH + 10 + idx * 44;
      const activeMarkup = item.active
        ? `<rect x="2" y="${y + 8}" width="2.5" height="20" rx="1.25" fill="${theme.text}"/>` +
          `<rect x="6" y="${y}" width="36" height="36" rx="8" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
        : '';
      return `${activeMarkup}${icon(14, y + 8, 20, item.active ? theme.text : theme.textMuted, item.glyph)}`;
    })
    .join('\n');

  const activeTabX = 174;
  const activeTabY = 5;
  const activeTabW = 216;
  const tabs = [
    {
      title: 'Project picker modal',
      icon: ICONS.chatActive,
      active: true,
      x: activeTabX,
      w: activeTabW,
    },
    {
      title: 'New conversation',
      icon: ICONS.pencil,
      active: false,
      x: activeTabX + activeTabW + 16,
      w: 152,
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
      return `${bg}
        ${icon(tx + 11, ty + 10, 15, t.active ? theme.text : theme.textMuted, t.icon, t.active ? 0.94 : 0.8)}
        ${text(tx + 32, ty + 22, t.title, { fill: t.active ? theme.text : theme.textMuted, size: 13, weight: t.active ? 500 : 400 })}
        ${t.active ? icon(tx + tw - 22, ty + 11.5, 12, theme.textMuted, ICONS.close, 0.8) : ''}`;
    })
    .join('\n');

  const { completedCards, workingCard } = buildSidebarConversations();
  const completedStartY = sheetY + 90;
  const completedSvg = completedCards
    .map((c, idx) =>
      renderSidebarCard(c, sheetX + 6, completedStartY + idx * 84, sideW - 12, theme),
    )
    .join('\n');
  const settledY = sheetY + sheetH - 40;
  const workingHeaderY = settledY - 116;
  const workingCardSvg = renderSidebarCard(
    workingCard,
    sheetX + 6,
    workingHeaderY + 26,
    sideW - 12,
    theme,
  );

  const mainCenterX = mainX + Math.round(mainW / 2);
  const welcomeY = sheetY + 351;
  const lastTab = tabs[tabs.length - 1];

  return `
    <g id="desktop-bg-${theme.slug}">
      <rect x="0" y="0" width="${W}" height="${H}" rx="12" fill="${theme.shell}"/>
      <g id="topbar-${theme.slug}">
        <circle cx="20" cy="20" r="6" fill="#ff5f57"/>
        <circle cx="40" cy="20" r="6" fill="#febc2e"/>
        <circle cx="60" cy="20" r="6" fill="#28c840"/>
        ${icon(84, 12, 16, theme.textMuted, ICONS.panelLeftClose)}
        ${icon(114, 12, 16, theme.textMuted, ICONS.chevLeft)}
        ${icon(142, 12, 16, theme.textMuted, ICONS.chevRight, 0.4)}
        ${tabsSvg}
        ${icon(lastTab.x + lastTab.w + 8, 12, 16, theme.textMuted, ICONS.plus)}
      </g>
      <g id="icon-rail-${theme.slug}">
        ${railSvg}
        ${icon(15, H - 34, 18, theme.textMuted, ICONS.settings)}
      </g>
      <g clip-path="url(#${clipId})">
        <rect x="${sheetX}" y="${sheetY}" width="${sheetW}" height="${sheetH}" rx="${sheetR}" fill="${theme.canvas}"/>
        <rect x="${sheetX}" y="${sheetY}" width="${sideW}" height="${sheetH}" fill="${theme.canvas}"/>
        <line x1="${mainX}" y1="${sheetY}" x2="${mainX}" y2="${sheetY + sheetH}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

        ${text(sheetX + 14, sheetY + 27, 'Conversations', { fill: theme.text, size: 15, weight: 600 })}
        ${icon(mainX - 28, sheetY + 14, 16, theme.textMuted, ICONS.ellipsis)}

        <rect x="${sheetX + 10}" y="${sheetY + 50}" width="${sideW - 20}" height="32" rx="7" fill="${theme.slug === 'dark' ? theme.popover : theme.secondary}"/>
        ${icon(sheetX + 19, sheetY + 58, 16, theme.textMuted, ICONS.plus)}
        ${text(sheetX + 41, sheetY + 71, 'New conversation', { fill: theme.text, size: 14, weight: 500 })}
        ${text(mainX - 18, sheetY + 70.5, '⌘ N', { fill: theme.textMuted, size: 12, font: MONO, anchor: 'end', opacity: '0.8' })}

        ${completedSvg}

        ${text(sheetX + 16, workingHeaderY + 17, 'In progress', { fill: theme.textMuted, size: 12, weight: 500 })}
        ${icon(mainX - 26, workingHeaderY + 6, 14, theme.textMuted, ICONS.chevDown)}
        ${workingCardSvg}

        <line x1="${sheetX}" y1="${settledY}" x2="${mainX}" y2="${settledY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
        ${text(sheetX + 16, settledY + 24.5, 'Archived', { fill: theme.textMuted, size: 12.5, weight: 500 })}
        ${text(mainX - 36, settledY + 24.5, '136', { fill: theme.textMuted, size: 11.5, font: MONO, anchor: 'end', opacity: '0.72' })}
        ${icon(mainX - 28, settledY + 13, 14, theme.textMuted, ICONS.chevUp, 0.72)}

        ${icon(mainX + mainW - 30, sheetY + 14, 16, theme.textMuted, ICONS.panelRightOpen)}
        ${renderBatonMark(mainCenterX - 20, welcomeY - 64, 40, theme.text, 0.88)}
        ${text(mainCenterX, welcomeY + 8, 'Ready when you are. What shall we build?', { fill: theme.text, size: 24, weight: 600, anchor: 'middle' })}

        ${renderBgComposer(mainX, mainW, sheetY, theme)}
      </g>
      ${renderMergedSheetOutline(sheetX, sheetY, sheetW, sheetH, sheetR, activeTabX, activeTabY, activeTabW, theme, { topRadius: 8, flareRadius: 9 })}
    </g>
  `;
}

function renderPickerRowIcons(rightEdgeX, cursorY, rh, row, theme) {
  let markup = '';
  const iconY = cursorY + (rh - 16) / 2;
  if (row.pinState === 'pinned' || row.pinState === 'hover') {
    const pinX = rightEdgeX - 66;
    const isDark = theme.slug === 'dark';
    const pinBg = row.pinHover
      ? `<rect x="${pinX - 5}" y="${iconY - 5}" width="26" height="26" rx="6" fill="${theme.selection}" fill-opacity="${isDark ? '0.1' : '0.075'}" stroke="${theme.borderControl}" stroke-opacity="${isDark ? '0.16' : '0.12'}" stroke-width="0.75"/>`
      : '';
    const pinColor =
      row.pinState === 'pinned' || row.pinHover ? theme.textSecondary : theme.textMuted;
    const pinDesc = row.pinState === 'pinned' ? ICONS.pinFill : ICONS.pin;
    markup += `${pinBg}${icon(pinX, iconY, 16, pinColor, pinDesc)}`;
  }
  if (row.isCurrent) {
    const checkX = rightEdgeX - 96;
    markup += icon(checkX, iconY, 16, theme.accent, ICONS.check);
  }
  return markup;
}

function renderPickerRow(x, w, cursorY, idPrefix, row, theme) {
  const rh = 46;
  const rx = x + 8;
  const rw = w - 16;
  const bg = row.selected
    ? `<rect x="${rx}" y="${cursorY}" width="${rw}" height="${rh}" rx="8" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
    : '';
  const badgeY = cursorY + (rh - 22) / 2;
  const badge = renderProjectBadge(rx + 10, badgeY, { ...row, size: 22 }, theme);
  const hasSubtitle = !row.compact && Boolean(row.subtitle);
  const titleY = hasSubtitle ? cursorY + 19.5 : cursorY + 28;
  const titleWeight = row.highlightPrefix || row.selected ? 500 : 400;
  const titleSvg = text(rx + 42, titleY, row.title, {
    fill: theme.text,
    size: 14,
    weight: titleWeight,
  });
  const subtitleSvg = hasSubtitle
    ? text(rx + 42, cursorY + 37, row.subtitle, {
        fill: theme.textMuted,
        size: 12,
        weight: 400,
      })
    : '';
  const rightEdgeX = rx + rw - 14;
  const shortcutSvg = row.shortcut
    ? text(rightEdgeX, cursorY + rh / 2 + 4.2, row.shortcut, {
        fill: theme.textMuted,
        size: 12,
        font: MONO,
        anchor: 'end',
      })
    : '';
  const iconsSvg = renderPickerRowIcons(rightEdgeX, cursorY, rh, row, theme);
  return {
    rh,
    svg: `<g id="${idPrefix}_row_${esc(row.id)}">
        ${bg}
        ${badge}
        ${titleSvg}
        ${subtitleSvg}
        ${iconsSvg}
        ${shortcutSvg}
      </g>\n`,
  };
}

function renderPickerList(x, w, startY, cfg, theme) {
  const { idPrefix, groupHeading, rows, headingH, listPadBottom } = cfg;
  let cursorY = startY;
  let markup = '';
  if (groupHeading) {
    markup += text(x + 18, cursorY + 20, groupHeading, {
      fill: theme.textMuted,
      size: 12,
      weight: 500,
    });
    cursorY += headingH;
  }
  for (const row of rows) {
    const rendered = renderPickerRow(x, w, cursorY, idPrefix, row, theme);
    markup += rendered.svg;
    cursorY += rendered.rh;
  }
  return { svg: markup, nextY: cursorY + listPadBottom };
}

function renderPickerFooter(x, fy, w, footerH, idPrefix, showBack, rightFooterText, theme) {
  let fx = x + 16;
  const kbdY = fy + 10;
  const labelY = fy + 26.5;

  const upCap = renderKbdIconCap(fx, kbdY, ICONS.arrowUp, theme);
  fx += upCap.w + 4;
  const downCap = renderKbdIconCap(fx, kbdY, ICONS.arrowDown, theme);
  fx += downCap.w + 8;
  const navLabel = text(fx, labelY, 'Navigate', { fill: theme.textMuted, size: 12 });
  fx += 62;

  const enterCap = renderKbdCap(fx, kbdY, 'Enter', theme, { sans: true, padX: 8 });
  fx += enterCap.w + 8;
  const selLabel = text(fx, labelY, 'Select', { fill: theme.textMuted, size: 12 });
  fx += 48;

  let backSvg = '';
  if (showBack) {
    const backCap = renderKbdCap(fx, kbdY, 'Backspace', theme, { sans: true, padX: 8 });
    fx += backCap.w + 8;
    backSvg = `${backCap.svg}${text(fx, labelY, 'Back', { fill: theme.textMuted, size: 12 })}`;
    fx += 40;
  }

  const escCap = renderKbdCap(fx, kbdY, 'Esc', theme, { sans: true, padX: 8 });
  fx += escCap.w + 8;
  const closeLabel = text(fx, labelY, 'Close', { fill: theme.textMuted, size: 12 });

  const rightFooterSvg = rightFooterText
    ? text(x + w - 18, labelY, rightFooterText, {
        fill: theme.textDim,
        size: 12,
        anchor: 'end',
      })
    : '';

  return `<g id="${idPrefix}_footer">
    <rect x="${x}" y="${fy}" width="${w}" height="${footerH}" fill="${theme.footerBg}"/>
    <line x1="${x}" y1="${fy}" x2="${x + w}" y2="${fy}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${upCap.svg}
    ${downCap.svg}
    ${navLabel}
    ${enterCap.svg}
    ${selLabel}
    ${backSvg}
    ${escCap.svg}
    ${closeLabel}
    ${rightFooterSvg}
  </g>`;
}

/**
 * Renders the Mac 14" scale New Conversation Project Picker Modal (CommandDialog, 600px wide).
 */
function renderProjectPickerModal(x, y, w, theme, cfg) {
  const {
    idPrefix = 'picker',
    showBack = false,
    query = '',
    placeholder = 'Search projects or paths…',
    groupHeading = 'Projects',
    rows = [],
    showAddAction = true,
    rightFooterText = '',
  } = cfg;

  const headerH = 52;
  const headingH = groupHeading ? 30 : 6;
  const listPadTop = 4;
  const listPadBottom = 8;

  const bodyH = headingH + listPadTop + listPadBottom + rows.length * 46;
  const addActionH = showAddAction ? 48 : 0;
  const footerH = 44;
  const totalH = headerH + bodyH + addActionH + footerH;
  const clipModalId = `${idPrefix}-clip-${theme.slug}`;

  const searchIcon = icon(
    x + 20,
    y + 17,
    18,
    theme.textMuted,
    showBack ? ICONS.arrowLeft : ICONS.search,
  );
  const inputSvg = query
    ? `${text(x + 50, y + 31.5, query, { fill: theme.text, size: 15, weight: 400 })}
       <rect x="${x + 51 + Math.round(query.length * 7.15)}" y="${y + 16.5}" width="1.6" height="19" rx="0.8" fill="${theme.accent}"/>`
    : text(x + 50, y + 31.5, placeholder, { fill: theme.textDim, size: 15, weight: 400 });

  const listResult = renderPickerList(
    x,
    w,
    y + headerH + listPadTop,
    { idPrefix, groupHeading, rows, headingH, listPadBottom },
    theme,
  );
  let cursorY = listResult.nextY;

  let addActionSvg = '';
  if (showAddAction) {
    const ay = cursorY;
    addActionSvg = `
      <g id="${idPrefix}_bind_folder_action">
        <line x1="${x}" y1="${ay}" x2="${x + w}" y2="${ay}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
        <rect x="${x + 8}" y="${ay + 4}" width="${w - 16}" height="40" rx="7" fill="none"/>
        ${icon(x + 21, ay + 16, 16, theme.textMuted, ICONS.folderPlus)}
        ${text(x + 50, ay + 29, 'Add project folder…', { fill: theme.textSecondary, size: 14, weight: 400 })}
        ${text(x + w - 22, ay + 29, '⌘ O', { fill: theme.textMuted, size: 12, font: SANS, anchor: 'end' })}
      </g>
    `;
    cursorY += addActionH;
  }

  const footerSvg = renderPickerFooter(
    x,
    cursorY,
    w,
    footerH,
    idPrefix,
    showBack,
    rightFooterText,
    theme,
  );

  return {
    height: totalH,
    clipDef: `<clipPath id="${clipModalId}"><rect x="${x}" y="${y}" width="${w}" height="${totalH}" rx="12"/></clipPath>`,
    svg: `
      <g id="${idPrefix}_${theme.slug}">
        ${renderCommandSurface(x, y, w, totalH, 12, theme)}
        <g clip-path="url(#${clipModalId})">
          <g id="${idPrefix}_search_header">
            ${searchIcon}
            ${inputSvg}
            <line x1="${x}" y1="${y + headerH}" x2="${x + w}" y2="${y + headerH}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="0.75"/>
          </g>
          <g id="${idPrefix}_list">
            ${listResult.svg}
          </g>
          ${addActionSvg}
          ${footerSvg}
        </g>
      </g>
    `,
  };
}

function renderSpecCard(x, y, w, h, title, badgeText, rows, theme) {
  const rowStartY = y + 62;
  const rowStep = 34;
  const rowsSvg = rows
    .map((r, i) => {
      const ry = rowStartY + i * rowStep;
      const keyW = r.keyW ?? 132;
      const cap = renderKbdCap(x + 18, ry - 15.5, r.key, theme, {
        w: keyW,
        h: 24,
        fontSize: 11.5,
      });
      return `
        ${cap.svg}
        ${text(x + 18 + keyW + 14, ry, r.desc, { fill: theme.textSecondary, size: 12 })}
      `;
    })
    .join('\n');

  const badgeW = Math.round(badgeText.length * 7.2 + 20);
  return `
    <g>
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
      ${text(x + 18, y + 29, title, { fill: theme.text, size: 14, weight: 600 })}
      <rect x="${x + w - 18 - badgeW}" y="${y + 12}" width="${badgeW}" height="24" rx="6" fill="${theme.accentSurface}"/>
      ${text(x + w - 18 - badgeW / 2, y + 28, badgeText, { fill: theme.accent, size: 11.5, font: MONO, weight: 500, anchor: 'middle' })}
      <line x1="${x}" y1="${y + 44}" x2="${x + w}" y2="${y + 44}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${rowsSvg}
    </g>
  `;
}

function buildMainModalRows() {
  return [
    {
      id: 'batonai',
      monogram: 'BA',
      toneIndex: 0,
      title: 'chovy-ai/batonai',
      subtitle: 'Current · Local · /Users/zhengweibin/Desktop/new-multica',
      selected: true,
      isCurrent: true,
      pinState: 'pinned',
      pinHover: true,
      shortcut: '⌘ 1',
    },
    {
      id: 'no-project',
      isDefault: true,
      compact: true,
      title: 'No project',
      shortcut: '⌥ ⌘ N',
    },
    {
      id: 'chovy-multica',
      monogram: 'CM',
      toneIndex: 3,
      title: 'chovy-multica',
      subtitle: 'Local · /Users/zhengweibin/Desktop/chovy-multica',
      pinState: 'pinned',
      shortcut: '⌘ 2',
    },
    {
      id: 'multica',
      monogram: 'MA',
      toneIndex: 2,
      title: 'multica',
      subtitle: 'Local · /Users/zhengweibin/Desktop/share-workspace/multica',
      shortcut: '⌘ 3',
    },
    {
      id: 'baton-docs',
      monogram: 'BD',
      toneIndex: 5,
      title: 'baton-docs',
      subtitle: 'Local · /Users/zhengweibin/Desktop/baton-docs',
      shortcut: '⌘ 4',
    },
  ];
}

function buildRow3Specs(row3Y, cardW, card2BX, theme) {
  const specH = 262;
  const specA = renderSpecCard(
    0,
    row3Y,
    cardW,
    specH,
    'A. Entry Points, Scale & Creation Flow',
    'v2 · 1440×900 · 600px',
    [
      {
        key: 'Mac 14" Scale',
        keyW: 132,
        desc: '1440×900 window · 600px CommandDialog · 14 / 13 / 12 / 11px type, 16 / 14px icons',
      },
      {
        key: '+ New / ⌘ N',
        keyW: 132,
        desc: 'Opens Project Picker directly (52px search header, current project on row 1)',
      },
      {
        key: '⌘ K → New',
        keyW: 132,
        desc: 'Drills into Project Picker inside palette (18px ← Back icon & Backspace return)',
      },
      {
        key: 'TopBar + / ⌘ T',
        keyW: 132,
        desc: 'Configurable: open unified 600px Picker or create instant default draft tab',
      },
      {
        key: 'Empty Draft',
        keyW: 132,
        desc: 'Reuses existing untouched empty draft tab via setDraftDirectory(cwd)',
      },
      {
        key: 'Add Folder',
        keyW: 132,
        desc: '⌘ O invokes OS folder dialog → persists FolderProject → creates draft',
      },
    ],
    theme,
  );
  const specB = renderSpecCard(
    card2BX,
    row3Y,
    cardW,
    specH,
    'B. Row Metrics, Ordering & Keyboard Spec',
    '14 / 13 / 12 / 11px',
    [
      {
        key: 'Row Metrics',
        keyW: 132,
        desc: '46px row height · 22×22 icon (11px mono) · 14px title · 12px path · 16px pin/check',
      },
      {
        key: 'Row Order',
        keyW: 132,
        desc: 'Current project (Enter instant confirm) → No project → Pinned → Recent',
      },
      {
        key: '⌘ 1 … ⌘ 9',
        keyW: 132,
        desc: 'Direct jump to visible bound projects (only active while modal is open)',
      },
      {
        key: '⌥ ⌘ N',
        keyW: 132,
        desc: 'Immediate unassigned conversation using default workspace directory',
      },
      {
        key: 'Pin',
        keyW: 132,
        desc: 'Toggles local pinnedProjectIds order without triggering row selection',
      },
      {
        key: 'Esc / Focus',
        keyW: 132,
        desc: 'Closes modal and restores focus to trigger; confirming focuses composer',
      },
    ],
    theme,
  );
  return { specH, specA, specB };
}

function buildColumn(theme) {
  const W = 1440;
  const winH = 900;
  const slug = theme.slug;
  const label = slug === 'dark' ? 'Dark' : 'Light';

  const bgClipId = `clip-sheet-${slug}`;
  const winClipId = `clip-win-${slug}`;

  // Row 1: Full Desktop Context (1440x900) with centered 600px Project Picker Modal
  const row1LabelY = 20;
  const row1Y = 34;
  const modalW = 600;
  const modalX = Math.round((W - modalW) / 2);
  const modalY = row1Y + 148;

  const mainModal = renderProjectPickerModal(modalX, modalY, modalW, theme, {
    idPrefix: 'modal_direct',
    showBack: false,
    placeholder: 'Search projects or paths…',
    groupHeading: 'Projects',
    rows: buildMainModalRows(),
    showAddAction: true,
    rightFooterText: '4 bound projects',
  });

  // Row 2: State Variants (2 cards side-by-side: 708 + 24 + 708 = 1440)
  const row2LabelY = row1Y + winH + 44;
  const row2Y = row2LabelY + 14;
  const cardW = 708;
  const cardGap = 24;
  const cardH = 508;
  const varModalW = 600;
  const varModalInset = Math.round((cardW - varModalW) / 2);

  // Card 2A: Drill-in from ⌘K Command Palette (464px inner height, 370px modal → 47px top & bottom)
  const drillModal = renderProjectPickerModal(varModalInset, row2Y + 91, varModalW, theme, {
    idPrefix: 'modal_drillin',
    showBack: true,
    placeholder: 'Search…',
    groupHeading: 'Projects',
    rows: [
      {
        id: 'batonai_drill',
        monogram: 'BA',
        toneIndex: 0,
        title: 'chovy-ai/batonai',
        subtitle: 'Current · Local · /Users/zhengweibin/Desktop/new-multica',
        selected: true,
        isCurrent: true,
        pinState: 'hover',
        pinHover: true,
        shortcut: '⌘ 1',
      },
      {
        id: 'no_project_drill',
        isDefault: true,
        compact: true,
        title: 'No project',
        shortcut: '⌥ ⌘ N',
      },
      {
        id: 'chovy_multica_drill',
        monogram: 'CM',
        toneIndex: 3,
        title: 'chovy-multica',
        subtitle: 'Local · /Users/zhengweibin/Desktop/chovy-multica',
        pinState: 'pinned',
        shortcut: '⌘ 2',
      },
      {
        id: 'multica_drill',
        monogram: 'MA',
        toneIndex: 2,
        title: 'multica',
        subtitle: 'Local · /Users/zhengweibin/Desktop/share-workspace/multica',
        shortcut: '⌘ 3',
      },
    ],
    showAddAction: true,
  });

  // Card 2B: Search Filtering + Empty Match Preview (464px inner height, 278+22+114=414px → 25px top & bottom)
  const card2BX = cardW + cardGap;
  const filterModalY = row2Y + 69;
  const filterModal = renderProjectPickerModal(
    card2BX + varModalInset,
    filterModalY,
    varModalW,
    theme,
    {
      idPrefix: 'modal_filter',
      showBack: false,
      query: 'multica',
      groupHeading: 'Matching projects (2)',
      rows: [
        {
          id: 'chovy_multica_f',
          monogram: 'CM',
          toneIndex: 3,
          title: 'chovy-multica',
          subtitle: 'Local · /Users/zhengweibin/Desktop/chovy-multica',
          selected: true,
          pinState: 'pinned',
          shortcut: '⌘ 1',
        },
        {
          id: 'multica_f',
          monogram: 'MA',
          toneIndex: 2,
          title: 'multica',
          subtitle: 'Local · /Users/zhengweibin/Desktop/share-workspace/multica',
          shortcut: '⌘ 2',
        },
      ],
      showAddAction: true,
      rightFooterText: 'Filtered',
    },
  );

  const emptyPreviewY = filterModalY + filterModal.height + 22;
  const emptyPreviewH = 114;
  const emptyX = card2BX + varModalInset;
  const emptyPrimaryBtnX = emptyX + 18;
  const emptyPrimaryBtnW = 196;
  const emptySecondaryBtnX = emptyPrimaryBtnX + emptyPrimaryBtnW + 10;
  const emptySecondaryBtnW = 160;
  const emptyPreviewSvg = `
    <g id="empty_match_preview_${slug}">
      <rect x="${emptyX}" y="${emptyPreviewY}" width="${varModalW}" height="${emptyPreviewH}" rx="10" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1" stroke-dasharray="4 3"/>
      ${text(emptyX + 18, emptyPreviewY + 26, 'Empty / No-match fallback', { fill: theme.text, size: 13, weight: 600 })}
      ${text(emptyX + 18, emptyPreviewY + 48, 'Query misses all bound folders → offer Add project folder (⌘ O) or No project (⌥ ⌘ N)', { fill: theme.textMuted, size: 12 })}
      <rect x="${emptyPrimaryBtnX}" y="${emptyPreviewY + 66}" width="${emptyPrimaryBtnW}" height="30" rx="7" fill="${theme.actionFill}"/>
      ${icon(emptyPrimaryBtnX + 14, emptyPreviewY + 74, 14, theme.actionText, ICONS.folderPlus)}
      ${text(emptyPrimaryBtnX + 35, emptyPreviewY + 85.2, 'Add project folder… · ⌘ O', { fill: theme.actionText, size: 12, weight: 500 })}
      <rect x="${emptySecondaryBtnX}" y="${emptyPreviewY + 66}" width="${emptySecondaryBtnW}" height="30" rx="7" fill="${theme.popover}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.75"/>
      ${text(emptySecondaryBtnX + emptySecondaryBtnW / 2, emptyPreviewY + 85.2, 'No project · ⌥ ⌘ N', { fill: theme.textSecondary, size: 12, weight: 500, anchor: 'middle' })}
    </g>
  `;

  // Row 3: Spec Cards
  const row3Y = row2Y + cardH + 28;
  const { specH, specA, specB } = buildRow3Specs(row3Y, cardW, card2BX, theme);
  const totalColH = row3Y + specH;

  return {
    height: totalColH,
    defs: `
      <clipPath id="${bgClipId}"><rect x="48" y="40" width="${W - 48 - 6}" height="${winH - 40 - 6}" rx="10"/></clipPath>
      <clipPath id="${winClipId}"><rect x="0" y="0" width="${W}" height="${winH}" rx="12"/></clipPath>
      ${mainModal.clipDef}
      ${drillModal.clipDef}
      ${filterModal.clipDef}
    `,
    body: `
      ${text(2, row1LabelY, `01 · New Conversation Project Picker in Desktop Context — ${label}`, { fill: theme.text, size: 14, weight: 600 })}
      ${text(W - 2, row1LabelY, 'Direct trigger (⌘ N / Sidebar + New conversation) · 600px CommandDialog · 1440×900', { fill: theme.textMuted, size: 12, anchor: 'end' })}

      <g id="row1_desktop_modal_${slug}" transform="translate(0 ${row1Y})">
        <g clip-path="url(#${winClipId})">
          <g filter="url(#bg-soft-blur)">
            ${renderDesktopBackground(theme, bgClipId)}
          </g>
          <rect x="0" y="0" width="${W}" height="${winH}" fill="${theme.scrimFill}" fill-opacity="${theme.scrimOp}"/>
        </g>
        <rect x="0.5" y="0.5" width="${W - 1}" height="${winH - 1}" rx="12" fill="none" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
      </g>

      ${mainModal.svg}

      ${text(2, row2LabelY, `02 · Interaction Variants — Drill-in Mode & Search Filtering — ${label}`, { fill: theme.text, size: 14, weight: 600 })}
      ${text(W - 2, row2LabelY, 'T3 Code ← Back drill-in · 600px 1:1 modals · Live query match & empty fallback', { fill: theme.textMuted, size: 12, anchor: 'end' })}

      <g id="row2_card_drillin_${slug}">
        <rect x="0" y="${row2Y}" width="${cardW}" height="${cardH}" rx="12" fill="${theme.shell}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
        ${text(18, row2Y + 29, '02A · Drill-in from ⌘ K Command Palette (← Back & Pin Hover)', { fill: theme.text, size: 14, weight: 600 })}
        <line x1="0" y1="${row2Y + 44}" x2="${cardW}" y2="${row2Y + 44}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
        ${drillModal.svg}
      </g>

      <g id="row2_card_filter_${slug}">
        <rect x="${card2BX}" y="${row2Y}" width="${cardW}" height="${cardH}" rx="12" fill="${theme.shell}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
        ${text(card2BX + 18, row2Y + 29, '02B · Search Filtering & Empty / No-Match Fallback', { fill: theme.text, size: 14, weight: 600 })}
        <line x1="${card2BX}" y1="${row2Y + 44}" x2="${card2BX + cardW}" y2="${row2Y + 44}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
        ${filterModal.svg}
        ${emptyPreviewSvg}
      </g>

      ${specA}
      ${specB}
    `,
  };
}

function buildBoard() {
  const padX = 32;
  const padTop = 28;
  const padBottom = 40;
  const bannerH = 76;
  const colW = 1440;
  const colGap = 48;
  const totalW = padX * 2 + colW * 2 + colGap;

  const lightCol = buildColumn(LIGHT);
  const darkCol = buildColumn(DARK);
  const contentY = padTop + bannerH + 22;
  const totalH = contentY + Math.max(lightCol.height, darkCol.height) + padBottom;

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}" viewBox="0 0 ${totalW} ${totalH}">
  <title>BatonAI New Conversation Project Picker Spec v2 · Mac 14" Scale (1440×900)</title>
  <defs>
    ${buildDefs()}
    ${lightCol.defs}
    ${darkCol.defs}
  </defs>

  <rect x="0" y="0" width="${totalW}" height="${totalH}" fill="#eef1f5"/>
  <rect x="${padX + colW + colGap / 2}" y="${contentY - 12}" width="${colW + colGap / 2 + padX}" height="${totalH - contentY + 12}" fill="#0a0c10"/>

  <g id="Header_Banner" transform="translate(${padX} ${padTop})">
    <rect x="0" y="0" width="${colW * 2 + colGap}" height="${bannerH}" rx="12" fill="#ffffff" stroke="#0f1720" stroke-opacity="0.085" stroke-width="1"/>
    ${text(24, 34, 'BatonAI · New Conversation Project Picker v2 · Mac 14" Scale (1440×900)', { fill: '#111418', size: 20, weight: 600 })}
    ${text(24, 58, 'Left: Light Mode (1440×900)  ·  Right: Dark Mode (1440×900)  ·  600px CommandDialog  ·  14 / 13 / 12 / 11px Typography  ·  Self-Owned BatonAI Icons', { fill: '#646e7c', size: 13 })}
    <rect x="${colW * 2 + colGap - 266}" y="22" width="244" height="32" rx="16" fill="#edf7fe" stroke="#0369a1" stroke-opacity="0.22" stroke-width="1"/>
    ${text(colW * 2 + colGap - 144, 42, 'v2 · 1440×900 · 600px Dialog', { fill: '#0369a1', size: 12, weight: 600, anchor: 'middle' })}
  </g>

  <g id="Light_Mode_Column" transform="translate(${padX} ${contentY})">
    ${lightCol.body}
  </g>

  <g id="Dark_Mode_Column" transform="translate(${padX + colW + colGap} ${contentY})">
    ${darkCol.body}
  </g>
</svg>
`;

  return { totalW, totalH, svg };
}

fs.mkdirSync(OUT_DIR, { recursive: true });
const { totalW, totalH, svg } = buildBoard();
const outPath = path.join(OUT_DIR, `batonai-project-picker-v2-${totalW}x${totalH}.svg`);
fs.writeFileSync(outPath, svg, 'utf8');
process.stdout.write(
  `Written project picker v2 SVG: ${outPath} (${Buffer.byteLength(svg)} bytes)\n`,
);
