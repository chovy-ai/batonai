import {
  batonIcon,
  renderAntigravityLogo,
  renderBatonMark,
  renderSendMessage,
  renderStopRun,
} from './baton-icons-svg.mjs';

const NAV_ITEMS = [
  { name: 'MessageSquare', label: 'Chat' },
  { name: 'Search', label: 'Search' },
  { name: 'Inbox', label: 'Inbox' },
  { name: 'SquareKanban', label: 'Tasks' },
  { name: 'Bot', label: 'Agents' },
  { name: 'BookOpen', label: 'Skills' },
  { name: 'Settings', label: 'Settings' },
];

const PHOSPHOR_BOLD_8 = [
  'Folder',
  'FolderOpen',
  'FolderPlus',
  'GitPullRequest',
  'Link',
  'ListChecks',
  'SlidersHorizontal',
  'Lightning',
];

const PAUSE_STROKE =
  '<rect x="14" y="4" width="4" height="16" rx="1"/><rect x="6" y="4" width="4" height="16" rx="1"/>';

const CORE_STROKE_ICONS = [
  'PanelLeft',
  'PanelRight',
  'ArrowLeft',
  'Paperclip',
  'ChevronLeft',
  'ChevronRight',
  'ChevronDown',
  'ChevronUp',
  'Plus',
  'X',
  'Check',
  'Copy',
  'Pencil',
  'Pin',
  'Ellipsis',
  'Trash',
  'GitBranch',
  'GitDiff',
  'GitFork',
  'Terminal',
  'FileText',
  'FileCode',
  'Archive',
  'Download',
  'Maximize2',
  'Eye',
  'Wrench',
  'Sparkle',
  'ShieldCheck',
  'ShieldWarning',
  'Lock',
  'LockOpen',
  'Question',
  'GripVertical',
  'CircleAlert',
  'CircleCheck',
  'LoaderCircle',
  'RefreshCw',
  'Layers',
  'List',
  'ListFilter',
  'SquareKanban',
  'ArrowUp',
  'ArrowUpRight',
  'AtSign',
  'Quote',
  'Square',
  'Play',
  'Pause',
  'Clock',
  'TriangleAlert',
  'ChatCenteredText',
  'ImagePlus',
  'Monitor',
];

function renderCard01BrandAndNav(x, y, w, h, theme, helpers) {
  const { text, icon, claudeBrandIcon, openaiBrandIcon, MONO } = helpers;
  const brandTiles = [
    {
      label: 'BatonMark',
      sub: 'Welcome',
      svg: (cx, cy) => renderBatonMark(cx - 12, cy - 12, 24, theme.text, 0.9),
    },
    {
      label: 'ClaudeLogo',
      sub: 'Claude Code',
      svg: (cx, cy) => claudeBrandIcon(cx - 11, cy - 11, 22, theme.claude, 1),
    },
    {
      label: 'OpenAI',
      sub: '358² crop',
      svg: (cx, cy) => openaiBrandIcon(cx - 11, cy - 11, 22, theme.openai, 0.92),
    },
    {
      label: 'Antigravity',
      sub: 'ACP Logo',
      svg: (cx, cy) => renderAntigravityLogo(cx - 12, cy - 12, 24, theme.text, 0.92),
    },
    {
      label: 'Send',
      sub: 'Primary',
      svg: (cx, cy) => renderSendMessage(cx - 12, cy - 12, 24, theme.actionFill, theme.actionText),
    },
    {
      label: 'StopRun',
      sub: 'Running',
      svg: (cx, cy) => renderStopRun(cx - 12, cy - 12, 24, theme.text, 0.92),
    },
  ];

  const tileGap = 8;
  const tileW = Math.floor((w - 36 - tileGap * (brandTiles.length - 1)) / brandTiles.length);
  const startX = x + 18;
  const brandY = y + 70;

  const brandSvg = brandTiles
    .map((tile, idx) => {
      const tx = startX + idx * (tileW + tileGap);
      const cx = tx + tileW / 2;
      return `<g>
        <rect x="${tx}" y="${brandY}" width="${tileW}" height="84" rx="8" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
        ${tile.svg(cx, brandY + 28)}
        ${text(cx, brandY + 57, tile.label, { fill: theme.text, size: 11, weight: 500, font: MONO, anchor: 'middle' })}
        ${text(cx, brandY + 74, tile.sub, { fill: theme.textMuted, size: 11, anchor: 'middle' })}
      </g>`;
    })
    .join('\n');

  const navY = y + 190;
  const navGap = 7;
  const navW = Math.floor((w - 36 - navGap * (NAV_ITEMS.length - 1)) / NAV_ITEMS.length);
  const navSvg = NAV_ITEMS.map((item, idx) => {
    const nx = startX + idx * (navW + navGap);
    const cx = nx + navW / 2;
    return `<g>
      <rect x="${nx}" y="${navY}" width="${navW}" height="124" rx="8" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${icon(cx - 10, navY + 12, 20, theme.textMuted, batonIcon(item.name))}
      ${text(cx, navY + 48, 'Regular', { fill: theme.textMuted, size: 11, anchor: 'middle', opacity: '0.82' })}
      <rect x="${cx - 19}" y="${navY + 58}" width="38" height="36" rx="8" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      ${icon(cx - 10, navY + 66, 20, theme.text, batonIcon(item.name, { weight: 'duotone' }))}
      ${text(cx, navY + 112, item.label, { fill: theme.text, size: 11.5, weight: 500, anchor: 'middle' })}
    </g>`;
  }).join('\n');

  return `<g id="v26_图标01_品牌与导航双色态_${theme.slug}">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
    ${text(x + 18, y + 27, '01 · Brand / Provider marks & Rail active duotone', { fill: theme.text, size: 14, weight: 600 })}
    <line x1="${x}" y1="${y + 42}" x2="${x + w}" y2="${y + 42}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(x + 18, y + 60, 'Self-owned brand & provider glyphs (Claude · OpenAI 358² · Antigravity · BatonMark)', { fill: theme.textMuted, size: 12 })}
    ${brandSvg}
    ${text(x + 18, navY - 10, 'IconRail & TabBar active switch: regular → duotone (20px rail · 14% / 20% fill)', { fill: theme.textMuted, size: 12 })}
    ${navSvg}
  </g>`;
}

function renderCard02PhosphorBoldAndSizes(x, y, w, h, theme, helpers) {
  const { text, icon, MONO } = helpers;
  const startX = x + 18;
  const gridY = y + 70;
  const gapX = 10;
  const gapY = 10;
  const colW = Math.floor((w - 36 - gapX * 3) / 4);
  const rowH = 62;

  const tilesSvg = PHOSPHOR_BOLD_8.map((name, idx) => {
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    const tx = startX + col * (colW + gapX);
    const ty = gridY + row * (rowH + gapY);
    const cx = tx + colW / 2;
    return `<g>
      <rect x="${tx}" y="${ty}" width="${colW}" height="${rowH}" rx="8" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${icon(cx - 26, ty + 10, 20, theme.text, batonIcon(name))}
      ${icon(cx + 6, ty + 10, 20, theme.text, batonIcon(name, { weight: 'duotone' }))}
      ${text(cx, ty + 50, name, { fill: theme.text, size: 11, weight: 500, font: MONO, anchor: 'middle' })}
    </g>`;
  }).join('\n');

  const scaleY = y + 230;
  const sizeSteps = [
    { size: 12, label: '12px', desc: 'Micro chevron · Badge' },
    { size: 14, label: '14px', desc: 'Inline meta · Tool' },
    { size: 16, label: '16px', desc: 'Primary nav · Button' },
    { size: 20, label: '20px', desc: 'Left IconRail primary' },
  ];

  const sizeW = colW;
  const sizeSvg = sizeSteps
    .map((step, idx) => {
      const sx = startX + idx * (sizeW + gapX);
      const topPad = 14 + (20 - step.size) / 2;
      return `<g>
        <rect x="${sx}" y="${scaleY}" width="${sizeW}" height="84" rx="8" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
        ${icon(sx + 16, scaleY + topPad, step.size, theme.text, batonIcon('MessageSquare'))}
        ${icon(sx + 48, scaleY + topPad, step.size, theme.text, batonIcon('Folder'))}
        ${icon(sx + 80, scaleY + topPad, step.size, theme.text, batonIcon('ChevronRight'))}
        ${text(sx + 14, scaleY + 54, step.label, { fill: theme.text, size: 12.5, weight: 600, font: MONO })}
        ${text(sx + 14, scaleY + 72, step.desc, { fill: theme.textMuted, size: 11 })}
      </g>`;
    })
    .join('\n');

  return `<g id="v26_图标02_精选几何与字号阶梯_${theme.slug}">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
    ${text(x + 18, y + 27, '02 · 8 Curated Phosphor Bold icons & Mac 14" size ladder', { fill: theme.text, size: 14, weight: 600 })}
    <line x1="${x}" y1="${y + 42}" x2="${x + w}" y2="${y + 42}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(x + 18, y + 60, 'Retained Phosphor Bold paths (regular + duotone) in packages/ui/src/icons/sets/*.ts', { fill: theme.textMuted, size: 12 })}
    ${tilesSvg}
    ${text(x + 18, scaleY - 10, 'Mac 14" optical icon sizing ladder (12 / 14 / 16 / 20px · zero <12px icons)', { fill: theme.textMuted, size: 12 })}
    ${sizeSvg}
  </g>`;
}

function renderCard03CoreStrokeCatalog(x, y, w, h, theme, helpers) {
  const { text, icon, MONO } = helpers;
  const cols = 9;
  const padX = 18;
  const cellW = Math.floor((w - padX * 2) / cols);
  const cellH = 60;
  const startY = y + 60;

  const cellsSvg = CORE_STROKE_ICONS.map((name, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const cx = x + padX + col * cellW + cellW / 2;
    const cy = startY + row * cellH;
    const glyph = name === 'Pause' ? PAUSE_STROKE : batonIcon(name);
    return `<g>
      <rect x="${x + padX + col * cellW + 4}" y="${cy}" width="${cellW - 8}" height="${cellH - 8}" rx="8" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="0.75"/>
      ${icon(cx - 8, cy + 9, 16, theme.text, glyph, 2)}
      ${text(cx, cy + 43, name, { fill: theme.textMuted, size: 11, font: MONO, anchor: 'middle' })}
    </g>`;
  }).join('\n');

  return `<g id="v26_图标03_Lucide描边主会话全集_${theme.slug}">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
    ${text(x + 18, y + 27, '03 · Self-owned Lucide 2.0 stroke icons (24×24 · 2px stroke · round caps/joins)', { fill: theme.text, size: 14, weight: 600 })}
    ${text(x + w - 18, y + 27, 'Single source: packages/ui/src/icons/sets/*.ts', { fill: theme.textMuted, size: 12, font: MONO, anchor: 'end' })}
    <line x1="${x}" y1="${y + 42}" x2="${x + w}" y2="${y + 42}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${cellsSvg}
  </g>`;
}

export function buildIconSystemV26Board(theme, helpers) {
  const { text } = helpers;
  const W = 1440;
  const titleLabel = theme.slug === 'dark' ? 'Dark' : 'Light';
  const headerH = 48;
  const topRowH = 336;
  const gap = 24;
  const bottomRowH = 436;
  const cardW = 708;
  const totalH = headerH + topRowH + gap + bottomRowH;

  return {
    height: totalH,
    body: `
      <g id="v26_图标体系板块标题_${theme.slug}">
        <rect x="0" y="0" width="${W}" height="38" rx="8" fill="${theme.composerTray}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="1"/>
        ${text(16, 24, `v26 · Self-Owned Icon System (12 / 14 / 16 / 20px Mac 14" Ladder) · ${titleLabel}`, { fill: theme.text, size: 14, weight: 600 })}
      </g>
      <g transform="translate(0 ${headerH})">
        ${renderCard01BrandAndNav(0, 0, cardW, topRowH, theme, helpers)}
        ${renderCard02PhosphorBoldAndSizes(cardW + gap, 0, cardW, topRowH, theme, helpers)}
        ${renderCard03CoreStrokeCatalog(0, topRowH + gap, W, bottomRowH, theme, helpers)}
      </g>
    `,
  };
}
