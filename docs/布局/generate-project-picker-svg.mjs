import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '../..');
const OUT_DIR = SCRIPT_DIR;

const SANS = 'Inter, -apple-system, BlinkMacSystemFont, Helvetica Neue, Arial, sans-serif';
const MONO = 'SF Mono, Menlo, Monaco, monospace';

// Resolve Phosphor icon defs from worktree or main repo node_modules
function resolvePhosphorDefsDir() {
  const candidates = [
    path.resolve(REPO_ROOT, 'packages/ui/node_modules/@phosphor-icons/react/dist/defs'),
    path.resolve(REPO_ROOT, '../../../packages/ui/node_modules/@phosphor-icons/react/dist/defs'),
    '/Users/zhengweibin/Desktop/new-multica/packages/ui/node_modules/@phosphor-icons/react/dist/defs',
  ];
  for (const dir of candidates) {
    if (fs.existsSync(dir)) {
      return dir;
    }
  }
  throw new Error(`Could not locate @phosphor-icons/react defs in: ${candidates.join(', ')}`);
}

const PHOSPHOR_DEFS_DIR = resolvePhosphorDefsDir();
const phosphorCache = new Map();

function loadPhosphorWeights(defName) {
  let weights = phosphorCache.get(defName);
  if (weights) {
    return weights;
  }
  const filePath = path.join(PHOSPHOR_DEFS_DIR, `${defName}.es.js`);
  const source = fs.readFileSync(filePath, 'utf8');
  weights = new Map();
  const weightRegex = /\[\s*"(bold|duotone|fill|light|regular|thin)",([\s\S]*?)\n {2}\](?:,|\n\])/g;
  for (const match of source.matchAll(weightRegex)) {
    const [, weightName, body] = match;
    const paths = [];
    const pathRegex = /createElement\(\s*"path",\s*\{([\s\S]*?)\}\s*\)/g;
    for (const pMatch of body.matchAll(pathRegex)) {
      const attrs = pMatch[1];
      const dMatch = attrs.match(/\bd:\s*"([^"]+)"/);
      if (!dMatch) {
        continue;
      }
      const opMatch = attrs.match(/\bopacity:\s*"([^"]+)"/);
      const opAttr = opMatch ? ` fill-opacity="${opMatch[1]}"` : '';
      paths.push(`<path d="${dMatch[1]}"${opAttr}/>`);
    }
    weights.set(weightName, paths.join(''));
  }
  phosphorCache.set(defName, weights);
  return weights;
}

function ph(defName, options = {}) {
  return {
    phosphor: defName,
    weight: options.weight ?? 'regular',
    mirrored: options.mirrored ?? false,
  };
}

function icon(x, y, size, color, descriptor, opacity) {
  const weights = loadPhosphorWeights(descriptor.phosphor);
  const paths = weights.get(descriptor.weight ?? 'regular');
  if (!paths) {
    throw new Error(`Missing Phosphor weight "${descriptor.weight}" for ${descriptor.phosphor}`);
  }
  const scale = size / 256;
  const op = opacity !== undefined ? ` opacity="${opacity}"` : '';
  const mirror = descriptor.mirrored ? ' translate(256 0) scale(-1 1)' : '';
  return `<g transform="translate(${x} ${y}) scale(${scale.toFixed(5)})${mirror}" fill="${color}"${op}>${paths}</g>`;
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
  const scale = size / 360;
  const op = opacity < 1 ? ` fill-opacity="${opacity}"` : '';
  return `<g transform="translate(${x} ${y}) scale(${scale.toFixed(5)}) translate(-178 -178)"><path fill="${fill}"${op} d="${OPENAI_PATH_D}"/></g>`;
}

function renderBatonMark(x, y, size, color, opacity = 0.85) {
  const scale = size / 24;
  return `<g transform="translate(${x} ${y}) scale(${scale.toFixed(5)})" opacity="${opacity}" fill="none"><path d="M5 19L17.4 6.6" stroke="${color}" stroke-width="2.1" stroke-linecap="round"/><path d="M4.2 13.4C7 8.2 11.6 6.2 17 6.5" stroke="${color}" stroke-width="1.5" stroke-linecap="round" opacity="0.58"/><path d="M17.5 3.6L18.2 5.9L20.5 6.6L18.2 7.3L17.5 9.6L16.8 7.3L14.5 6.6L16.8 5.9Z" fill="${color}"/></g>`;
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
  folderPlus: ph('FolderPlus'),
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
  pinFill: ph('PushPin', { weight: 'fill' }),
  circleCheck: ph('CheckCircle'),
  loader: ph('CircleNotch'),
  gitBranch: ph('GitBranch'),
  arrowUp: ph('ArrowUp'),
  arrowDown: ph('ArrowDown'),
  arrowLeft: ph('ArrowLeft'),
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
    size = 13,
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
  if (opts.isDefault) {
    return `<rect x="${x + 0.5}" y="${y + 0.5}" width="17" height="17" rx="4" fill="none" stroke="${theme.borderControl}" stroke-opacity="${theme.slug === 'dark' ? '0.44' : '0.42'}" stroke-width="1.2" stroke-dasharray="2.6 2"/>`;
  }
  const tone = theme.badgeTones[opts.toneIndex ?? 0];
  return `<rect x="${x}" y="${y}" width="18" height="18" rx="4" fill="${tone.fill}"/>
    ${text(x + 9, y + 12.6, opts.monogram, {
      fill: tone.text,
      size: 10,
      weight: 600,
      font: MONO,
      anchor: 'middle',
    })}`;
}

function renderKbdCap(x, y, label, theme, opts = {}) {
  const h = opts.h ?? 20;
  const fontSize = opts.fontSize ?? 11;
  const padX = opts.padX ?? 6;
  const w = opts.w ?? Math.max(20, Math.round(label.length * (fontSize * 0.62) + padX * 2));
  return {
    w,
    svg: `<g>
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4.5" fill="${theme.kbdFill}" stroke="${theme.kbdStroke}" stroke-opacity="${theme.kbdStrokeOp}" stroke-width="0.75"/>
      ${text(x + w / 2, y + h / 2 + 3.8, label, {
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
  const w = 20;
  const h = 20;
  return {
    w,
    svg: `<g>
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4.5" fill="${theme.kbdFill}" stroke="${theme.kbdStroke}" stroke-opacity="${theme.kbdStrokeOp}" stroke-width="0.75"/>
      ${icon(x + 4.5, y + 4.5, 11, theme.textSecondary, iconDesc)}
    </g>`,
  };
}

function renderSidebarCard(c, cx, cy, cw, theme) {
  const selectedRect = c.selected
    ? `<rect x="${cx}" y="${cy}" width="${cw}" height="68" rx="8" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
    : '';
  const badge = renderProjectBadge(
    cx + 12,
    cy + 9,
    { isDefault: !c.monogram, monogram: c.monogram, toneIndex: c.toneIndex },
    theme,
  );
  let rightLine1 = '';
  if (c.state === 'done') {
    rightLine1 =
      icon(cx + cw - 54, cy + 12, 12, theme.successText, ICONS.circleCheck) +
      text(cx + cw - 12, cy + 21.5, 'Done', {
        fill: theme.successText,
        size: 11,
        weight: 500,
        anchor: 'end',
      });
  } else if (c.state === 'working') {
    rightLine1 =
      icon(cx + cw - 92, cy + 12, 12, theme.accent, ICONS.loader) +
      text(cx + cw - 12, cy + 21.5, `Running ${c.time}`, {
        fill: theme.accent,
        size: 11,
        weight: 500,
        anchor: 'end',
      });
  } else {
    rightLine1 =
      (c.pinned ? icon(cx + cw - 44, cy + 13, 10, theme.textMuted, ICONS.pin) : '') +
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

  return `<g>
    ${selectedRect}
    ${badge}
    ${text(cx + 36, cy + 21.5, c.project, { fill: theme.textMuted, size: 11 })}
    ${rightLine1}
    ${text(cx + 12, cy + 40, c.title, { fill: theme.text, size: 12, weight: 500 })}
    ${text(cx + 12, cy + 57, c.cwd, { fill: theme.textMuted, size: 11, font: MONO })}
    ${providerSvg}
  </g>`;
}

function renderDesktopBackground(theme, clipId) {
  const W = 1280;
  const H = 820;
  const railW = 48;
  const topH = 40;
  const gutter = 6;
  const sheetR = 10;
  const sheetX = railW;
  const sheetY = topH;
  const sheetW = W - railW - gutter;
  const sheetH = H - topH - gutter;
  const sideW = 288;
  const mainX = sheetX + sideW;
  const mainW = sheetW - sideW;

  const railItems = [
    { glyph: ICONS.chatActive, active: true },
    { glyph: ICONS.search, active: false },
    { glyph: ICONS.inbox, active: false },
    { glyph: ICONS.tasks, active: false },
    { glyph: ICONS.bot, active: false },
    { glyph: ICONS.skills, active: false },
    { glyph: ICONS.folder, active: false },
  ];

  const railSvg = railItems
    .map((item, idx) => {
      const y = topH + 8 + idx * 42;
      const activeMarkup = item.active
        ? `<rect x="2" y="${y + 8}" width="2" height="20" rx="1" fill="${theme.text}"/>` +
          `<rect x="6" y="${y}" width="36" height="36" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
        : '';
      return `${activeMarkup}${icon(15, y + 9, 18, item.active ? theme.text : theme.textMuted, item.glyph)}`;
    })
    .join('\n');

  const tabs = [
    { title: 'Project picker modal', icon: ICONS.chatActive, active: true },
    { title: 'New conversation', icon: ICONS.pencil, active: false },
  ];
  const tabsSvg = tabs
    .map((t, i) => {
      const tx = 172 + i * 184;
      const tw = 178;
      const ty = 6;
      const th = 28;
      const bg = t.active
        ? `<rect x="${tx}" y="${ty}" width="${tw}" height="${th}" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="1"/>`
        : '';
      return `${bg}
        ${icon(tx + 9, ty + 8, 12, t.active ? theme.text : theme.textMuted, t.icon, 0.85)}
        ${text(tx + 27, ty + 18, t.title, { fill: t.active ? theme.text : theme.textMuted, size: 12, weight: t.active ? 500 : 400 })}
        ${t.active ? icon(tx + tw - 18, ty + 9, 10, theme.textMuted, ICONS.close) : ''}`;
    })
    .join('\n');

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
      title: 'Verify workpanel tree persistence',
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
    cwd: '~/Desktop/share-workspace/multica',
    provider: 'claude',
  };

  const completedStartY = sheetY + 76;
  const completedSvg = completedCards
    .map((c, idx) =>
      renderSidebarCard(c, sheetX + 6, completedStartY + idx * 72, sideW - 12, theme),
    )
    .join('\n');
  const settledY = sheetY + sheetH - 26;
  const workingHeaderY = settledY - 94;
  const workingCardSvg = renderSidebarCard(
    workingCard,
    sheetX + 6,
    workingHeaderY + 24,
    sideW - 12,
    theme,
  );

  const podW = 720;
  const podH = 132;
  const podX = mainX + Math.round((mainW - podW) / 2);
  const podY = sheetY + sheetH - podH - 24;
  const innerX = podX + 4;
  const innerY = podY + 36;
  const innerW = podW - 8;
  const innerH = podH - 40;
  const mainCenterX = mainX + Math.round(mainW / 2);
  const welcomeY = sheetY + 310;
  const isDark = theme.slug === 'dark';

  return `
    <g id="desktop-bg-${theme.slug}">
      <rect x="0" y="0" width="${W}" height="${H}" rx="12" fill="${theme.shell}"/>
      <g id="topbar-${theme.slug}">
        <circle cx="20" cy="19" r="6" fill="#ff5f57"/>
        <circle cx="40" cy="19" r="6" fill="#febc2e"/>
        <circle cx="60" cy="19" r="6" fill="#28c840"/>
        ${icon(84, 13, 14, theme.textMuted, ICONS.panelLeftClose)}
        ${icon(114, 13, 14, theme.textMuted, ICONS.chevLeft)}
        ${icon(142, 13, 14, theme.textMuted, ICONS.chevRight, 0.4)}
        ${tabsSvg}
        ${icon(172 + tabs.length * 184 + 6, 13, 14, theme.textMuted, ICONS.plus)}
      </g>
      <g id="icon-rail-${theme.slug}">
        ${railSvg}
        ${icon(15, H - 34, 18, theme.textMuted, ICONS.settings)}
      </g>
      <g clip-path="url(#${clipId})">
        <rect x="${sheetX}" y="${sheetY}" width="${sheetW}" height="${sheetH}" rx="${sheetR}" fill="${theme.canvas}"/>
        <rect x="${sheetX}" y="${sheetY}" width="${sideW}" height="${sheetH}" fill="${theme.sidebar}"/>
        <line x1="${mainX}" y1="${sheetY}" x2="${mainX}" y2="${sheetY + sheetH}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

        ${text(sheetX + 12, sheetY + 25, 'Conversations', { fill: theme.text, size: 14, weight: 500 })}
        ${icon(mainX - 26, sheetY + 13, 14, theme.textMuted, ICONS.ellipsis)}

        <!-- Sidebar New conversation button (pressed/trigger state highlight) -->
        <rect x="${sheetX + 10}" y="${sheetY + 40}" width="${sideW - 20}" height="28" rx="6" fill="${theme.secondary}" stroke="${theme.accent}" stroke-opacity="0.45" stroke-width="1"/>
        ${icon(sheetX + 18, sheetY + 47, 14, theme.text, ICONS.plus)}
        ${text(sheetX + 38, sheetY + 58.5, 'New conversation', { fill: theme.text, size: 13, weight: 500 })}
        ${text(mainX - 18, sheetY + 58, '⌘ N', { fill: theme.textMuted, size: 12, font: MONO, anchor: 'end', opacity: '0.85' })}

        ${completedSvg}

        ${text(sheetX + 18, workingHeaderY + 15, 'In progress', { fill: theme.textMuted, size: 11, weight: 500 })}
        ${icon(mainX - 23, workingHeaderY + 6, 10, theme.textMuted, ICONS.chevDown)}
        ${workingCardSvg}

        ${text(sheetX + 18, settledY + 15, 'Archived', { fill: theme.textMuted, size: 11, weight: 400 })}
        ${icon(mainX - 23, settledY + 6, 10, theme.textMuted, ICONS.chevRight)}

        <!-- Main Canvas -->
        ${icon(mainX + mainW - 28, sheetY + 15, 14, theme.textMuted, ICONS.panelRightOpen)}
        ${renderBatonMark(mainCenterX - 18, welcomeY - 56, 36, theme.text, 0.72)}
        ${text(mainCenterX, welcomeY + 6, 'Ready when you are. What shall we build?', { fill: theme.text, size: 22, weight: 600, anchor: 'middle' })}

        <!-- Bottom Composer Tray -->
        <rect x="${podX}" y="${podY + 4}" width="${podW}" height="${podH}" rx="18" fill="${isDark ? '#000000' : '#0f1720'}" fill-opacity="${isDark ? '0.40' : '0.08'}" filter="url(#${isDark ? 'shadow-composer-tray-dark' : 'shadow-composer-tray-light'})"/>
        <rect x="${podX}" y="${podY}" width="${podW}" height="${podH}" rx="18" fill="${theme.composerTray}" stroke="${theme.borderSubtle}" stroke-opacity="0.07" stroke-width="0.6"/>
        ${icon(podX + 17, podY + 11.5, 13, theme.textMuted, ICONS.folder)}
        ${text(podX + 36, podY + 22, 'new-multica', { fill: theme.textMuted, size: 12 })}
        ${icon(podX + 124, podY + 11.5, 13, theme.textMuted, ICONS.gitBranch)}
        ${text(podX + 142, podY + 22, 'codex/conversation-project-picker', { fill: theme.textMuted, size: 12, font: MONO })}
        <rect x="${innerX}" y="${innerY}" width="${innerW}" height="${innerH}" rx="14" fill="${theme.composerInner}" stroke="${theme.borderSubtle}" stroke-opacity="${isDark ? '0.11' : '0.1'}" stroke-width="0.5"/>
        ${text(innerX + 16, innerY + 28, 'Describe what you want to build, @ to reference files or skills, / for commands', { fill: theme.textMuted, size: 13.5, opacity: '0.78' })}
        ${icon(innerX + 14, innerY + 62, 15, theme.textMuted, ICONS.plus)}
        <rect x="${innerX + 36}" y="${innerY + 55}" width="178" height="28" rx="7" fill="${theme.selection}" fill-opacity="${theme.selectionSoftOp}"/>
        ${claudeBrandIcon(innerX + 44, innerY + 62, 14, theme.claude, 1)}
        ${text(innerX + 64, innerY + 73.5, 'Claude Sonnet 4.6', { fill: theme.text, size: 12.5, weight: 500 })}
        ${text(innerX + 179, innerY + 73.5, 'High', { fill: theme.textMuted, size: 12.5 })}
        <circle cx="${innerX + innerW - 22}" cy="${innerY + 69}" r="14" fill="${theme.actionFill}"/>
        ${icon(innerX + innerW - 29, innerY + 62, 14, theme.actionText, ICONS.arrowUp)}
      </g>
      <rect x="${sheetX + 0.5}" y="${sheetY + 0.5}" width="${sheetW - 1}" height="${sheetH - 1}" rx="${sheetR}" fill="none" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
    </g>
  `;
}

function renderPickerEmptyState(x, w, cursorY, idPrefix, emptyQuery, theme) {
  return `
      <g id="${idPrefix}_empty_state">
        ${text(x + w / 2, cursorY + 38, `No bound projects matching "${emptyQuery}"`, {
          fill: theme.textMuted,
          size: 13,
          weight: 500,
          anchor: 'middle',
        })}
        ${text(x + w / 2, cursorY + 58, 'Bind a local folder or start an unassigned conversation', {
          fill: theme.textDim,
          size: 12,
          anchor: 'middle',
        })}
        <rect x="${x + w / 2 - 144}" y="${cursorY + 74}" width="136" height="30" rx="7" fill="${theme.actionFill}"/>
        ${text(x + w / 2 - 76, cursorY + 93, 'Bind folder… ⌘O', {
          fill: theme.actionText,
          size: 12,
          weight: 500,
          anchor: 'middle',
        })}
        <rect x="${x + w / 2 + 4}" y="${cursorY + 74}" width="144" height="30" rx="7" fill="${theme.secondary}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.75"/>
        ${text(x + w / 2 + 76, cursorY + 93, 'No project ⌥⌘N', {
          fill: theme.text,
          size: 12,
          weight: 500,
          anchor: 'middle',
        })}
      </g>
    `;
}

function renderPickerRowPin(rightEdgeX, cursorY, rh, row, theme) {
  if (row.pinState !== 'pinned' && row.pinState !== 'hover') {
    return '';
  }
  const pinX = rightEdgeX - 54;
  const pinY = cursorY + rh / 2 - 11;
  const pinBg = row.pinHover
    ? `<rect x="${pinX - 3}" y="${pinY - 1}" width="22" height="22" rx="5" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
    : '';
  const pinColor = row.pinState === 'pinned' ? theme.textSecondary : theme.textDim;
  const pinDesc = row.pinState === 'pinned' ? ICONS.pinFill : ICONS.pin;
  return `${pinBg}${icon(pinX + 1.5, pinY + 3.5, 13, pinColor, pinDesc)}`;
}

function renderPickerRow(x, w, cursorY, idPrefix, row, theme) {
  const rh = row.compact ? 40 : 54;
  const rx = x + 8;
  const rw = w - 16;
  const bg = row.selected
    ? `<rect x="${rx}" y="${cursorY}" width="${rw}" height="${rh}" rx="8" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
    : '';
  const badgeY = row.compact ? cursorY + 11 : cursorY + 10;
  const badge = renderProjectBadge(rx + 10, badgeY, row, theme);
  const titleY = row.compact ? cursorY + 24.5 : cursorY + 23.5;
  const titleWeight = row.highlightPrefix || row.selected ? 500 : 400;
  const titleSvg = text(rx + 38, titleY, row.title, {
    fill: theme.text,
    size: 13.5,
    weight: titleWeight,
  });
  const subtitleSvg =
    !row.compact && row.subtitle
      ? text(rx + 38, cursorY + 42, row.subtitle, {
          fill: theme.textMuted,
          size: 11.5,
          weight: 400,
        })
      : '';
  const rightEdgeX = rx + rw - 12;
  const shortcutSvg = row.shortcut
    ? text(rightEdgeX, cursorY + rh / 2 + 4, row.shortcut, {
        fill: theme.textMuted,
        size: 12,
        font: MONO,
        anchor: 'end',
      })
    : '';
  const pinSvg = renderPickerRowPin(rightEdgeX, cursorY, rh, row, theme);
  return {
    rh,
    svg: `<g id="${idPrefix}_row_${esc(row.id)}">
        ${bg}
        ${badge}
        ${titleSvg}
        ${subtitleSvg}
        ${pinSvg}
        ${shortcutSvg}
      </g>\n`,
  };
}

function renderPickerList(x, w, startY, bodyH, cfg, theme) {
  const { idPrefix, groupHeading, rows, emptyQuery, headingH, listPadTop, listPadBottom } = cfg;
  if (emptyQuery) {
    return {
      svg: renderPickerEmptyState(x, w, startY, idPrefix, emptyQuery, theme),
      nextY: startY + bodyH - listPadTop,
    };
  }
  let cursorY = startY;
  let markup = '';
  if (groupHeading) {
    markup += text(x + 18, cursorY + 17, groupHeading, {
      fill: theme.textMuted,
      size: 11.5,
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

/**
 * Renders the T3-Code-inspired New Conversation Project Picker Modal.
 * Pure vector, structured into named SVG groups for clean editing in Affinity.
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
    emptyQuery = null,
    rightFooterText = '',
  } = cfg;

  const headerH = 48;
  const headingH = groupHeading ? 26 : 6;
  const listPadTop = 2;
  const listPadBottom = 8;

  const bodyH = emptyQuery
    ? 128
    : headingH +
      listPadTop +
      listPadBottom +
      rows.reduce((sum, row) => sum + (row.compact ? 40 : 54), 0);
  const addActionH = showAddAction ? 44 : 0;
  const footerH = 40;
  const totalH = headerH + bodyH + addActionH + footerH;
  const clipModalId = `${idPrefix}-clip-${theme.slug}`;

  const searchIcon = icon(
    x + 18,
    y + 17,
    14.5,
    theme.textMuted,
    showBack ? ICONS.arrowLeft : ICONS.search,
  );
  const inputSvg = query
    ? `${text(x + 42, y + 29, query, { fill: theme.text, size: 14.5, weight: 400 })}
       <rect x="${x + 43 + Math.round(query.length * 7.1)}" y="${y + 15.5}" width="1.5" height="17" rx="0.75" fill="${theme.accent}"/>`
    : text(x + 42, y + 29, placeholder, { fill: theme.textDim, size: 14.5, weight: 400 });

  const listResult = renderPickerList(
    x,
    w,
    y + headerH + listPadTop,
    bodyH,
    { idPrefix, groupHeading, rows, emptyQuery, headingH, listPadTop, listPadBottom },
    theme,
  );
  const listMarkup = listResult.svg;
  let cursorY = listResult.nextY;

  // Secondary bottom action row: Bind another project folder...
  let addActionSvg = '';
  if (showAddAction) {
    const ay = cursorY;
    addActionSvg = `
      <g id="${idPrefix}_bind_folder_action">
        <line x1="${x}" y1="${ay}" x2="${x + w}" y2="${ay}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
        <rect x="${x + 8}" y="${ay + 4}" width="${w - 16}" height="36" rx="7" fill="none"/>
        ${icon(x + 19, ay + 14.5, 15, theme.textMuted, ICONS.folderPlus)}
        ${text(x + 42, ay + 26.5, 'Add project folder…', { fill: theme.textSecondary, size: 13, weight: 400 })}
        ${text(x + w - 20, ay + 26.5, '⌘ O', { fill: theme.textMuted, size: 12, font: MONO, anchor: 'end' })}
      </g>
    `;
    cursorY += addActionH;
  }

  // Footer shortcut hint strip
  const fy = cursorY;
  let fx = x + 16;
  const kbdY = fy + 10;
  const labelY = fy + 24;

  const upCap = renderKbdIconCap(fx, kbdY, ICONS.arrowUp, theme);
  fx += upCap.w + 4;
  const downCap = renderKbdIconCap(fx, kbdY, ICONS.arrowDown, theme);
  fx += downCap.w + 7;
  const navLabel = text(fx, labelY, 'Navigate', { fill: theme.textMuted, size: 12 });
  fx += 60;

  const enterCap = renderKbdCap(fx, kbdY, 'Enter', theme, { sans: true, padX: 7 });
  fx += enterCap.w + 7;
  const selLabel = text(fx, labelY, 'Select', { fill: theme.textMuted, size: 12 });
  fx += 46;

  let backSvg = '';
  if (showBack) {
    const backCap = renderKbdCap(fx, kbdY, 'Backspace', theme, { sans: true, padX: 7 });
    fx += backCap.w + 7;
    backSvg = `${backCap.svg}${text(fx, labelY, 'Back', { fill: theme.textMuted, size: 12 })}`;
    fx += 38;
  }

  const escCap = renderKbdCap(fx, kbdY, 'Esc', theme, { sans: true, padX: 7 });
  fx += escCap.w + 7;
  const closeLabel = text(fx, labelY, 'Close', { fill: theme.textMuted, size: 12 });

  const rightFooterSvg = rightFooterText
    ? text(x + w - 18, labelY, rightFooterText, {
        fill: theme.textDim,
        size: 11.5,
        anchor: 'end',
      })
    : '';

  return {
    height: totalH,
    clipDef: `<clipPath id="${clipModalId}"><rect x="${x}" y="${y}" width="${w}" height="${totalH}" rx="12"/></clipPath>`,
    svg: `
      <g id="${idPrefix}_${theme.slug}">
        ${renderCommandSurface(x, y, w, totalH, 12, theme)}
        <g clip-path="url(#${clipModalId})">
          <!-- Search Header (48px) -->
          <g id="${idPrefix}_search_header">
            ${searchIcon}
            ${inputSvg}
            <line x1="${x}" y1="${y + headerH}" x2="${x + w}" y2="${y + headerH}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="0.75"/>
          </g>

          <!-- Project List -->
          <g id="${idPrefix}_list">
            ${listMarkup}
          </g>

          <!-- Bind Folder Action -->
          ${addActionSvg}

          <!-- Footer Bar (40px) -->
          <g id="${idPrefix}_footer">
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
          </g>
        </g>
      </g>
    `,
  };
}

function renderSpecCard(x, y, w, h, title, rows, theme) {
  const rowStartY = y + 52;
  const rowStep = 30;
  const rowsSvg = rows
    .map((r, i) => {
      const ry = rowStartY + i * rowStep;
      const cap = renderKbdCap(x + 16, ry - 14, r.key, theme, {
        w: r.keyW ?? 116,
        h: 21,
        fontSize: 10.5,
      });
      return `
        ${cap.svg}
        ${text(x + 16 + (r.keyW ?? 116) + 14, ry, r.desc, { fill: theme.textSecondary, size: 12 })}
      `;
    })
    .join('\n');

  return `
    <g>
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
      ${text(x + 16, y + 25, title, { fill: theme.text, size: 12.5, weight: 600 })}
      <line x1="${x}" y1="${y + 38}" x2="${x + w}" y2="${y + 38}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${rowsSvg}
    </g>
  `;
}

function buildColumn(theme) {
  const W = 1280;
  const winH = 820;
  const slug = theme.slug;
  const label = slug === 'dark' ? 'Dark' : 'Light';

  const bgClipId = `clip-sheet-${slug}`;
  const winClipId = `clip-win-${slug}`;

  // Row 1: Full Desktop Context (1280x820) with centered Project Picker Modal
  const row1LabelY = 18;
  const row1Y = 30;
  const modalW = 556;
  const modalX = Math.round((W - modalW) / 2);
  const modalY = row1Y + 118;

  const mainModal = renderProjectPickerModal(modalX, modalY, modalW, theme, {
    idPrefix: 'modal_direct',
    showBack: false,
    placeholder: 'Search projects or paths…',
    groupHeading: 'Projects',
    rows: [
      {
        id: 'batonai',
        monogram: 'BA',
        toneIndex: 0,
        title: 'chovy-ai/batonai',
        subtitle: 'Current · Local · /Users/zhengweibin/Desktop/new-multica',
        selected: true,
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
    ],
    showAddAction: true,
    rightFooterText: '4 bound projects',
  });

  // Row 2: State Variants (2 cards side-by-side: 628 + 24 + 628 = 1280)
  const row2LabelY = row1Y + winH + 40;
  const row2Y = row2LabelY + 12;
  const cardW = 628;
  const cardGap = 24;
  const cardH = 466;
  const varModalW = 548;

  // Card 2A: Drill-in from ⌘K Command Palette (with ← Back + Backspace Back, exact T3 Code flow)
  const drillModal = renderProjectPickerModal(40, row2Y + 70, varModalW, theme, {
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
        pinState: 'hover',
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

  // Card 2B: Search Filtering + Empty Match Preview
  const card2BX = cardW + cardGap;
  const filterModal = renderProjectPickerModal(card2BX + 40, row2Y + 52, varModalW, theme, {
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
  });

  // Compact Empty State strip inside Card 2B below the filtered modal
  const emptyPreviewY = row2Y + 52 + filterModal.height + 20;
  const emptyPreviewH = 100;
  const emptyPreviewSvg = `
    <g id="empty_match_preview_${slug}">
      <rect x="${card2BX + 40}" y="${emptyPreviewY}" width="${varModalW}" height="${emptyPreviewH}" rx="10" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1" stroke-dasharray="4 3"/>
      ${text(card2BX + 56, emptyPreviewY + 24, 'Empty / No-match fallback', { fill: theme.text, size: 11.5, weight: 600 })}
      ${text(card2BX + 56, emptyPreviewY + 44, 'Query misses all bound folders → offer one-click Bind folder (⌘O) or No project (⌥⌘N)', { fill: theme.textMuted, size: 11 })}
      <rect x="${card2BX + 56}" y="${emptyPreviewY + 58}" width="132" height="26" rx="6" fill="${theme.actionFill}"/>
      ${text(card2BX + 122, emptyPreviewY + 75, 'Add folder… ⌘ O', { fill: theme.actionText, size: 11, weight: 500, anchor: 'middle' })}
      <rect x="${card2BX + 196}" y="${emptyPreviewY + 58}" width="142" height="26" rx="6" fill="${theme.popover}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.75"/>
      ${text(card2BX + 267, emptyPreviewY + 75, 'No project · ⌥ ⌘ N', { fill: theme.textSecondary, size: 11, weight: 500, anchor: 'middle' })}
    </g>
  `;

  // Row 3: Spec Cards (2 cards side-by-side)
  const row3Y = row2Y + cardH + 28;
  const specH = 212;
  const specA = renderSpecCard(
    0,
    row3Y,
    cardW,
    specH,
    'A. Entry Points & Creation Flow',
    [
      {
        key: '+ New / ⌘ N',
        keyW: 112,
        desc: 'Opens Project Picker directly (Search icon header, current project on row 1)',
      },
      {
        key: '⌘ K → New',
        keyW: 112,
        desc: 'Drills into Project Picker inside palette (← Back button & Backspace return)',
      },
      {
        key: 'TopBar + / ⌘ T',
        keyW: 112,
        desc: 'Configurable: open Picker (unified) or instant default draft tab',
      },
      {
        key: 'Empty Draft',
        keyW: 112,
        desc: 'Reuses existing untouched empty draft tab via setDraftDirectory(cwd)',
      },
      {
        key: 'Add Folder',
        keyW: 112,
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
    'B. Ordering, Pinning & Keyboard Spec',
    [
      {
        key: 'Row Order',
        keyW: 112,
        desc: 'Current project (Enter instant confirm) → No project → Pinned → Recent',
      },
      {
        key: '⌘ 1 … ⌘ 9',
        keyW: 112,
        desc: 'Direct jump to visible bound projects (only active while modal is open)',
      },
      {
        key: '⌥ ⌘ N',
        keyW: 112,
        desc: 'Immediate unassigned conversation using default workspace directory',
      },
      {
        key: 'PushPin',
        keyW: 112,
        desc: 'Toggles local pinnedProjectIds order without triggering row selection',
      },
      {
        key: 'Esc / Focus',
        keyW: 112,
        desc: 'Closes modal and restores focus to trigger; confirming focuses composer',
      },
    ],
    theme,
  );

  const totalColH = row3Y + specH;

  return {
    height: totalColH,
    defs: `
      <clipPath id="${bgClipId}"><rect x="48" y="40" width="1226" height="774" rx="10"/></clipPath>
      <clipPath id="${winClipId}"><rect x="0" y="0" width="${W}" height="${winH}" rx="12"/></clipPath>
      ${mainModal.clipDef}
      ${drillModal.clipDef}
      ${filterModal.clipDef}
    `,
    body: `
      <!-- Row 1 Section Caption -->
      ${text(2, row1LabelY, `01 · New Conversation Project Picker in Desktop Context — ${label}`, { fill: theme.text, size: 13, weight: 600 })}
      ${text(W - 2, row1LabelY, 'Direct trigger (⌘ N / Sidebar + New conversation) · 556px CommandDialog', { fill: theme.textMuted, size: 11.5, anchor: 'end' })}

      <!-- Row 1: Full Desktop Window + Scrim + Modal -->
      <g id="row1_desktop_modal_${slug}" transform="translate(0 ${row1Y})">
        <g clip-path="url(#${winClipId})">
          <g filter="url(#bg-soft-blur)">
            ${renderDesktopBackground(theme, bgClipId)}
          </g>
          <!-- Soft Backdrop Scrim -->
          <rect x="0" y="0" width="${W}" height="${winH}" fill="${theme.scrimFill}" fill-opacity="${theme.scrimOp}"/>
        </g>
        <rect x="0.5" y="0.5" width="${W - 1}" height="${winH - 1}" rx="12" fill="none" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
      </g>

      <!-- Centered Project Picker Modal (crisp above scrim, unblurred) -->
      ${mainModal.svg}

      <!-- Row 2 Section Caption -->
      ${text(2, row2LabelY, `02 · Interaction Variants — Drill-in Mode & Search Filtering — ${label}`, { fill: theme.text, size: 13, weight: 600 })}
      ${text(W - 2, row2LabelY, 'T3 Code ← Back drill-in · Live query match · Empty-state fallback', { fill: theme.textMuted, size: 11.5, anchor: 'end' })}

      <!-- Card 2A: Drill-in from ⌘K -->
      <g id="row2_card_drillin_${slug}">
        <rect x="0" y="${row2Y}" width="${cardW}" height="${cardH}" rx="12" fill="${theme.shell}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
        ${text(16, row2Y + 25, '02A · Drill-in from ⌘ K Command Palette (← Back & Pin Hover)', { fill: theme.text, size: 12.5, weight: 600 })}
        <line x1="0" y1="${row2Y + 38}" x2="${cardW}" y2="${row2Y + 38}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
        ${drillModal.svg}
      </g>

      <!-- Card 2B: Search Filtering + Empty Fallback -->
      <g id="row2_card_filter_${slug}">
        <rect x="${card2BX}" y="${row2Y}" width="${cardW}" height="${cardH}" rx="12" fill="${theme.shell}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
        ${text(card2BX + 16, row2Y + 25, '02B · Search Filtering & Empty / No-Match Fallback', { fill: theme.text, size: 12.5, weight: 600 })}
        <line x1="${card2BX}" y1="${row2Y + 38}" x2="${card2BX + cardW}" y2="${row2Y + 38}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
        ${filterModal.svg}
        ${emptyPreviewSvg}
      </g>

      <!-- Row 3: Spec Cards -->
      ${specA}
      ${specB}
    `,
  };
}

function buildBoard() {
  const padX = 32;
  const padTop = 28;
  const padBottom = 36;
  const bannerH = 68;
  const colW = 1280;
  const colGap = 48;
  const totalW = padX * 2 + colW * 2 + colGap;

  const lightCol = buildColumn(LIGHT);
  const darkCol = buildColumn(DARK);
  const contentY = padTop + bannerH + 20;
  const totalH = contentY + Math.max(lightCol.height, darkCol.height) + padBottom;

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}" viewBox="0 0 ${totalW} ${totalH}">
  <title>BatonAI New Conversation Project Picker Spec v1 (Light &amp; Dark)</title>
  <defs>
    ${buildDefs()}
    ${lightCol.defs}
    ${darkCol.defs}
  </defs>

  <!-- Canvas Backdrop -->
  <rect x="0" y="0" width="${totalW}" height="${totalH}" fill="#eef1f5"/>
  <!-- Dark half subtle backdrop strip -->
  <rect x="${padX + colW + colGap / 2}" y="${contentY - 12}" width="${colW + colGap / 2 + padX}" height="${totalH - contentY + 12}" fill="#0a0c10"/>

  <!-- Top Header Banner -->
  <g id="Header_Banner" transform="translate(${padX} ${padTop})">
    <rect x="0" y="0" width="${colW * 2 + colGap}" height="${bannerH}" rx="12" fill="#ffffff" stroke="#0f1720" stroke-opacity="0.085" stroke-width="1"/>
    ${text(22, 30, 'BatonAI · New Conversation Project Picker (T3 Code Reference)', { fill: '#111418', size: 18, weight: 600 })}
    ${text(22, 51, 'Left: Light Mode (1280×820)  ·  Right: Dark Mode (1280×820)  ·  Reuses CommandDialog + ProjectIcon tokens  ·  Pinned Projects & Keyboard Shortcuts', { fill: '#646e7c', size: 12.5 })}
    <rect x="${colW * 2 + colGap - 224}" y="20" width="204" height="28" rx="14" fill="#edf7fe" stroke="#0369a1" stroke-opacity="0.22" stroke-width="1"/>
    ${text(colW * 2 + colGap - 122, 38, 'v1 · Additive · Affinity Editable', { fill: '#0369a1', size: 11.5, weight: 600, anchor: 'middle' })}
  </g>

  <!-- Light Mode Column -->
  <g id="Light_Mode_Column" transform="translate(${padX} ${contentY})">
    ${lightCol.body}
  </g>

  <!-- Dark Mode Column -->
  <g id="Dark_Mode_Column" transform="translate(${padX + colW + colGap} ${contentY})">
    ${darkCol.body}
  </g>
</svg>
`;

  return { totalW, totalH, svg };
}

fs.mkdirSync(OUT_DIR, { recursive: true });
const { totalW, totalH, svg } = buildBoard();
const outPath = path.join(OUT_DIR, `batonai-project-picker-v1-${totalW}x${totalH}.svg`);
fs.writeFileSync(outPath, svg, 'utf8');
process.stdout.write(`Written: ${outPath} (${Buffer.byteLength(svg)} bytes)\n`);
