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
  { name: 'SquareCheck', label: 'Tasks' },
  { name: 'Bot', label: 'Agents' },
  { name: 'BookOpen', label: 'Skills' },
  { name: 'Folder', label: 'Projects' },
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

const CORE_STROKE_ICONS = [
  'PanelLeftClose',
  'PanelLeftOpen',
  'PanelRightClose',
  'PanelRightOpen',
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
  'LockOpen',
  'Question',
  'GripVertical',
  'CircleAlert',
  'CircleCheck',
  'LoaderCircle',
  'RefreshCw',
  'Layers',
  'List',
  'ArrowUp',
  'ArrowUpRight',
  'AtSign',
  'Quote',
  'Square',
  'Play',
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
      label: 'OpenAIBlossom',
      sub: '358² crop',
      svg: (cx, cy) => openaiBrandIcon(cx - 11, cy - 11, 22, theme.openai, 0.92),
    },
    {
      label: 'AntigravityLogo',
      sub: 'ACP Provider',
      svg: (cx, cy) => renderAntigravityLogo(cx - 11, cy - 11, 22, theme.text, 0.92),
    },
    {
      label: 'SendMessage',
      sub: 'Action',
      svg: (cx, cy) => renderSendMessage(cx - 12, cy - 12, 24, theme.actionFill, theme.actionText),
    },
    {
      label: 'StopRun',
      sub: 'Running',
      svg: (cx, cy) => renderStopRun(cx - 12, cy - 12, 24, theme.text, 0.92),
    },
  ];

  const tileGap = 8;
  const tileW = Math.floor((w - 32 - tileGap * (brandTiles.length - 1)) / brandTiles.length);
  const startX = x + 16;
  const brandY = y + 62;

  const brandSvg = brandTiles
    .map((tile, idx) => {
      const tx = startX + idx * (tileW + tileGap);
      const cx = tx + tileW / 2;
      return `<g>
        <rect x="${tx}" y="${brandY}" width="${tileW}" height="74" rx="8" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
        ${tile.svg(cx, brandY + 26)}
        ${text(cx, brandY + 52, tile.label, { fill: theme.text, size: 9.5, weight: 500, font: MONO, anchor: 'middle' })}
        ${text(cx, brandY + 65, tile.sub, { fill: theme.textMuted, size: 9, anchor: 'middle' })}
      </g>`;
    })
    .join('\n');

  const navY = y + 168;
  const navGap = 6;
  const navW = Math.floor((w - 32 - navGap * (NAV_ITEMS.length - 1)) / NAV_ITEMS.length);
  const navSvg = NAV_ITEMS.map((item, idx) => {
    const nx = startX + idx * (navW + navGap);
    const cx = nx + navW / 2;
    return `<g>
      <rect x="${nx}" y="${navY}" width="${navW}" height="104" rx="8" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${icon(cx - 9, navY + 12, 18, theme.textMuted, batonIcon(item.name))}
      ${text(cx, navY + 42, 'Regular', { fill: theme.textMuted, size: 8.5, anchor: 'middle', opacity: '0.78' })}
      <rect x="${cx - 18}" y="${navY + 50}" width="36" height="32" rx="7" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      ${icon(cx - 9, navY + 57, 18, theme.text, batonIcon(item.name, { weight: 'duotone' }))}
      ${text(cx, navY + 95, item.label, { fill: theme.text, size: 9.5, weight: 500, anchor: 'middle' })}
    </g>`;
  }).join('\n');

  return `<g id="v25_图标01_品牌与导航双色态_${theme.slug}">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
    ${text(x + 16, y + 25, '01 · Brand / Provider marks & Rail active duotone', { fill: theme.text, size: 12.5, weight: 600 })}
    <line x1="${x}" y1="${y + 38}" x2="${x + w}" y2="${y + 38}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(x + 16, y + 54, 'Self-owned brand & provider glyphs (Claude · OpenAI 358² crop · Antigravity ACP · BatonMark)', { fill: theme.textMuted, size: 10.5 })}
    ${brandSvg}
    ${text(x + 16, navY - 8, 'IconRail & TabBar active switch: regular → duotone (14% fill / 20% for Phosphor Bold Folder)', { fill: theme.textMuted, size: 10.5 })}
    ${navSvg}
  </g>`;
}

function renderCard02PhosphorBoldAndSizes(x, y, w, h, theme, helpers) {
  const { text, icon, MONO } = helpers;
  const startX = x + 16;
  const gridY = y + 62;
  const gapX = 10;
  const gapY = 10;
  const colW = Math.floor((w - 32 - gapX * 3) / 4);
  const rowH = 54;

  const tilesSvg = PHOSPHOR_BOLD_8.map((name, idx) => {
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    const tx = startX + col * (colW + gapX);
    const ty = gridY + row * (rowH + gapY);
    const cx = tx + colW / 2;
    return `<g>
      <rect x="${tx}" y="${ty}" width="${colW}" height="${rowH}" rx="8" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${icon(cx - 24, ty + 9, 18, theme.text, batonIcon(name))}
      ${icon(cx + 6, ty + 9, 18, theme.text, batonIcon(name, { weight: 'duotone' }))}
      ${text(cx, ty + 43, name, { fill: theme.text, size: 9.5, weight: 500, font: MONO, anchor: 'middle' })}
    </g>`;
  }).join('\n');

  const scaleY = y + 202;
  const sizeSteps = [
    { size: 12, label: '12px', desc: 'Meta · Pin · Dismiss X' },
    { size: 14, label: '14px', desc: 'Compact · Chevron · Tab' },
    { size: 16, label: '16px', desc: 'Buttons · Menu · Brand' },
    { size: 18, label: '18px', desc: 'Left IconRail primary' },
  ];

  const sizeW = colW;
  const sizeSvg = sizeSteps
    .map((step, idx) => {
      const sx = startX + idx * (sizeW + gapX);
      return `<g>
        <rect x="${sx}" y="${scaleY}" width="${sizeW}" height="70" rx="8" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
        ${icon(sx + 14, scaleY + 12 + (18 - step.size) / 2, step.size, theme.text, batonIcon('MessageSquare'))}
        ${icon(sx + 40, scaleY + 12 + (18 - step.size) / 2, step.size, theme.text, batonIcon('Folder'))}
        ${icon(sx + 66, scaleY + 12 + (18 - step.size) / 2, step.size, theme.text, batonIcon('ChevronRight'))}
        ${text(sx + 14, scaleY + 46, step.label, { fill: theme.text, size: 11, weight: 600, font: MONO })}
        ${text(sx + 14, scaleY + 60, step.desc, { fill: theme.textMuted, size: 8.5 })}
      </g>`;
    })
    .join('\n');

  return `<g id="v25_图标02_精选几何与字号阶梯_${theme.slug}">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
    ${text(x + 16, y + 25, '02 · 8 Curated Phosphor Bold icons & UI sizing tiers', { fill: theme.text, size: 12.5, weight: 600 })}
    <line x1="${x}" y1="${y + 38}" x2="${x + w}" y2="${y + 38}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(x + 16, y + 54, 'Retained Phosphor Bold paths (regular + duotone) in packages/ui/src/icons/sets/*.ts', { fill: theme.textMuted, size: 10.5 })}
    ${tilesSvg}
    ${text(x + 16, scaleY - 8, 'Optical icon sizing tiers aligned with commit 3407f94 (zero runtime icon dependency)', { fill: theme.textMuted, size: 10.5 })}
    ${sizeSvg}
  </g>`;
}

function renderCard03CoreStrokeCatalog(x, y, w, h, theme, helpers) {
  const { text, icon, MONO } = helpers;
  const cols = 12;
  const padX = 16;
  const cellW = Math.floor((w - padX * 2) / cols);
  const cellH = 54;
  const startY = y + 58;

  const cellsSvg = CORE_STROKE_ICONS.map((name, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const cx = x + padX + col * cellW + cellW / 2;
    const cy = startY + row * cellH;
    return `<g>
      <rect x="${x + padX + col * cellW + 3}" y="${cy}" width="${cellW - 6}" height="${cellH - 6}" rx="7" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="0.75"/>
      ${icon(cx - 8, cy + 9, 16, theme.text, batonIcon(name))}
      ${text(cx, cy + 39, name, { fill: theme.textMuted, size: 7.8, font: MONO, anchor: 'middle' })}
    </g>`;
  }).join('\n');

  return `<g id="v25_图标03_Lucide描边主会话全集_${theme.slug}">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
    ${text(x + 16, y + 25, '03 · Self-owned Lucide 2.0 stroke icons (24×24 · 2px stroke · round caps/joins)', { fill: theme.text, size: 12.5, weight: 600 })}
    ${text(x + w - 16, y + 25, 'Single source: packages/ui/src/icons/sets/*.ts', { fill: theme.textMuted, size: 10.5, font: MONO, anchor: 'end' })}
    <line x1="${x}" y1="${y + 38}" x2="${x + w}" y2="${y + 38}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${cellsSvg}
  </g>`;
}

export function buildIconSystemV25Board(theme, helpers) {
  const { text } = helpers;
  const W = 1280;
  const titleLabel = theme.slug === 'dark' ? 'Dark' : 'Light';
  const headerH = 44;
  const topRowH = 290;
  const gap = 24;
  const bottomRowH = 290;
  const cardW = 628;
  const totalH = headerH + topRowH + gap + bottomRowH;

  return {
    height: totalH,
    body: `
      <g id="v25_图标体系板块标题_${theme.slug}">
        <rect x="0" y="0" width="${W}" height="34" rx="8" fill="${theme.composerTray}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="1"/>
        ${text(14, 21.5, `v25 · Self-Owned Icon System (Lucide 2.0 + 8 Phosphor Bold + Providers) · ${titleLabel}`, { fill: theme.text, size: 13, weight: 600 })}
      </g>
      <g transform="translate(0 ${headerH})">
        ${renderCard01BrandAndNav(0, 0, cardW, topRowH, theme, helpers)}
        ${renderCard02PhosphorBoldAndSizes(cardW + gap, 0, cardW, topRowH, theme, helpers)}
        ${renderCard03CoreStrokeCatalog(0, topRowH + gap, W, bottomRowH, theme, helpers)}
      </g>
    `,
  };
}
