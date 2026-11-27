import { batonIcon } from './baton-icons-svg.mjs';

const IC = {
  panelLeft: batonIcon('PanelLeft'),
  panelRight: batonIcon('PanelRight'),
  chevUp: batonIcon('ChevronUp'),
  chevDown: batonIcon('ChevronDown'),
  chevRight: batonIcon('ChevronRight'),
  chevLeft: batonIcon('ChevronLeft'),
  arrowRight: batonIcon('ArrowRight'),
  arrowUp: batonIcon('ArrowUp'),
  plus: batonIcon('Plus'),
  atSign: batonIcon('AtSign'),
  paperclip: batonIcon('Paperclip'),
  folder: batonIcon('Folder'),
  gitBranch: batonIcon('GitBranch'),
  gitFork: batonIcon('GitFork'),
  gitDiff: batonIcon('GitDiff'),
  gitPr: batonIcon('GitPullRequest'),
  pencil: batonIcon('Pencil'),
  sparkle: batonIcon('Sparkle'),
  fileText: batonIcon('FileText'),
  search: batonIcon('Search'),
  maximize: batonIcon('Maximize2'),
  x: batonIcon('X'),
  check: batonIcon('Check'),
  grip: batonIcon('GripVertical'),
  bot: batonIcon('Bot'),
  sliders: batonIcon('SlidersHorizontal'),
  eye: batonIcon('Eye'),
  ellipsis: batonIcon('Ellipsis'),
};

function cardFrame(x, y, w, h, title, rightMeta, theme, hlp) {
  const { tx, MONO } = hlp;
  return `
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
    ${tx(x + 18, y + 27, title, { size: 14, weight: 600, fill: theme.text })}
    ${rightMeta ? tx(x + w - 18, y + 27, rightMeta, { size: 11.5, fill: theme.textMuted, font: MONO, anchor: 'end' }) : ''}
    <line x1="${x}" y1="${y + 42}" x2="${x + w}" y2="${y + 42}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>`;
}

function stepArrow(x, y, label, theme, hlp) {
  const { tx, MONO } = hlp;
  return `<g>
    <line x1="${x}" y1="${y}" x2="${x + 22}" y2="${y}" stroke="${theme.accent}" stroke-width="1.6" stroke-dasharray="3 2.5"/>
    <path d="M ${x + 18} ${y - 4} L ${x + 24} ${y} L ${x + 18} ${y + 4}" fill="none" stroke="${theme.accent}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
    ${label ? tx(x + 12, y - 8, label, { size: 11, weight: 600, fill: theme.accent, font: MONO, anchor: 'middle' }) : ''}
  </g>`;
}

function renderMonogramBadge(x, y, letters, tone, hlp) {
  const { tx } = hlp;
  return `<g data-monogram="true">
    <rect x="${x}" y="${y}" width="18" height="18" rx="4.5" fill="${tone.fill}"/>
    ${tx(x + 9, y + 12.5, letters, { size: 10, weight: 700, fill: tone.text, anchor: 'middle' })}
  </g>`;
}

function renderMiniQuotaRing(cx, cy, ratio, theme) {
  const r = 6;
  const strokeW = 1.9;
  const isDark = theme.slug === 'dark';
  const trackColor = isDark ? '#ffffff' : '#0f1720';
  const trackOp = isDark ? '0.16' : '0.14';
  const arcColor = isDark ? '#c5cdd8' : '#4b5563';
  const startAngle = -Math.PI / 2;
  const endAngle = startAngle + ratio * Math.PI * 2;
  const x1 = cx + r * Math.cos(startAngle);
  const y1 = cy + r * Math.sin(startAngle);
  const x2 = cx + r * Math.cos(endAngle);
  const y2 = cy + r * Math.sin(endAngle);
  const largeArc = ratio > 0.5 ? 1 : 0;
  return `<g>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${trackColor}" stroke-opacity="${trackOp}" stroke-width="${strokeW}"/>
    <path d="M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}" fill="none" stroke="${arcColor}" stroke-width="${strokeW}" stroke-linecap="round"/>
  </g>`;
}

function curvePlot(x, y, w, h, cp1, cp2, color, theme, hlp, label, token) {
  const { tx, MONO } = hlp;
  const x0 = x + 12;
  const y0 = y + h - 42;
  const pw = w - 24;
  const ph = h - 56;
  const x1 = x0 + pw;
  const y1 = y0 - ph;
  const c1x = x0 + cp1[0] * pw;
  const c1y = y0 - cp1[1] * ph;
  const c2x = x0 + cp2[0] * pw;
  const c2y = y0 - cp2[1] * ph;

  return `<g>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="0.8"/>
    <line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y0}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.8"/>
    <line x1="${x0}" y1="${y1}" x2="${x0}" y2="${y0}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.8"/>
    <line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.7" stroke-dasharray="2.5 2.5"/>
    <line x1="${x0}" y1="${y0}" x2="${c1x.toFixed(1)}" y2="${c1y.toFixed(1)}" stroke="${color}" stroke-opacity="0.35" stroke-width="1"/>
    <line x1="${x1}" y1="${y1}" x2="${c2x.toFixed(1)}" y2="${c2y.toFixed(1)}" stroke="${color}" stroke-opacity="0.35" stroke-width="1"/>
    <path d="M ${x0} ${y0} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${x1} ${y1}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="${c1x.toFixed(1)}" cy="${c1y.toFixed(1)}" r="2.6" fill="${color}"/>
    <circle cx="${c2x.toFixed(1)}" cy="${c2y.toFixed(1)}" r="2.6" fill="${color}"/>
    ${tx(x + 10, y + h - 24, label, { size: 11.5, weight: 600, fill: theme.text })}
    ${tx(x + 10, y + h - 10, token, { size: 11, fill: theme.textMuted, font: MONO })}
  </g>`;
}

/**
 * Section 01: Motion Token System, Cubic-Bezier Curves & Reduced-Motion Contract.
 */
export function renderSection01Tokens(x, y, w, theme, hlp) {
  const { tx, pill, MONO } = hlp;
  const h = 376;
  const gap = 20;
  const cW = Math.floor((w - gap * 2) / 3); // 466

  const c1x = x;
  const c2x = x + cW + gap;
  const c3x = x + (cW + gap) * 2;
  const plotW = Math.floor((cW - 36 - 12) / 2);
  const plotH = 122;

  const c1 = `<g>
    ${cardFrame(c1x, y, cW, h, '01A · 4-Tier Motion Token Ladder', 'Zero bounce', theme, hlp)}
    ${curvePlot(c1x + 18, y + 56, plotW, plotH, [0, 0], [0.58, 1], theme.textSecondary, theme, hlp, 'Micro · 100ms', 'ease-out (0,0,0.58,1)')}
    ${curvePlot(c1x + 18 + plotW + 12, y + 56, plotW, plotH, [0.16, 1], [0.3, 1], theme.accent, theme, hlp, 'Overlay · 120ms', '--baton-ease-overlay')}
    ${curvePlot(c1x + 18, y + 190, plotW, plotH, [0.22, 1], [0.36, 1], theme.successText, theme, hlp, 'Panel · 220ms', '--baton-ease-panel')}
    ${curvePlot(c1x + 18 + plotW + 12, y + 190, plotW, plotH, [0.42, 0], [0.58, 1], theme.warningText, theme, hlp, 'Ambient · 1.4s', 'ease-in-out · Running')}
    ${tx(c1x + 18, y + 336, 'tokens.css (--baton-duration-* / --baton-ease-*)', { size: 11, fill: theme.textMuted, font: MONO })}
    ${tx(c1x + 18, y + 356, 'Overlay upgrades 100ms→120ms · cubic-bezier(0.16, 1, 0.3, 1) on sync', { size: 11, fill: theme.accent })}
  </g>`;

  const rules = [
    ['GPU-Only First', 'Animate transform, opacity & grid-template-rows; avoid layout thrash'],
    ['Zero Overshoot', 'Fast-out cubic-bezier(0.22, 1, 0.36, 1); never spring bounce'],
    ['Zero Focus Outline', 'Inputs & cards never flash blue outline; subtle shadow contrast only'],
    ['Mid-Flight Safe', 'Rapid toggle reverses cleanly from current frame with no snap'],
    ['No Text Reflow', 'Sidebars/drawers lock inner width so copy never re-wraps while sliding'],
    ['Running Restraint', 'Only active Running agents pulse/spin; completed & idle UI stay still'],
  ];
  const rulesSvg = rules
    .map(([tag, desc], i) => {
      const ry = y + 56 + i * 50;
      const p = pill(c2x + 18, ry, tag, {
        h: 21,
        px: 8,
        bg: theme.surfaceMuted,
        textColor: theme.text,
        borderColor: theme.borderControl,
        borderOp: '0.1',
        size: 11,
        weight: 600,
      });
      const divider =
        i < rules.length - 1
          ? `<line x1="${c2x + 18}" y1="${ry + 43}" x2="${c2x + cW - 18}" y2="${ry + 43}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>`
          : '';
      return `${p.svg}
        ${tx(c2x + 18, ry + 35, desc, { size: 11.5, fill: theme.textSecondary })}
        ${divider}`;
    })
    .join('\n');

  const c2 = `<g>
    ${cardFrame(c2x, y, cW, h, '01B · Physicality & Restraint Rules', '60fps / 120Hz', theme, hlp)}
    ${rulesSvg}
  </g>`;

  const fallbacks = [
    ['Micro / Hover', '90–120ms ease-out', '0ms color swap'],
    ['Overlays / ⌘K', '120ms scale + fade', '0ms instant reveal'],
    ['Panels & Drawers', '220ms slide + fade', '0ms instant snap'],
    ['Archived Drawer', '220ms rise upward ↑', '0ms instant reveal'],
    ['Composer Morph', '220ms 2→1 layer', '0ms instant switch'],
    ['Peek / Accordions', '220ms glide / grid', '0ms instant toggle'],
    ['Running Spinner', '1.4s spin / pulse', 'Static status dot'],
  ];
  const fbSvg = fallbacks
    .map(([name, std, red], i) => {
      const ry = y + 92 + i * 36;
      return `
        ${tx(c3x + 18, ry, name, { size: 12, weight: 500, fill: theme.text })}
        ${tx(c3x + 142, ry, std, { size: 11, fill: theme.textMuted, font: MONO })}
        ${pill(c3x + 298, ry - 14, red, { h: 21, px: 8, bg: theme.accentBg, textColor: theme.accent, size: 11, font: MONO }).svg}
        ${i < fallbacks.length - 1 ? `<line x1="${c3x + 18}" y1="${ry + 13}" x2="${c3x + cW - 18}" y2="${ry + 13}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>` : ''}`;
    })
    .join('\n');

  const c3 = `<g>
    ${cardFrame(c3x, y, cW, h, '01C · prefers-reduced-motion Fallback', '@media query', theme, hlp)}
    ${tx(c3x + 18, y + 64, 'Surface', { size: 11, weight: 600, fill: theme.textMuted, font: MONO })}
    ${tx(c3x + 142, y + 64, 'Default Motion', { size: 11, weight: 600, fill: theme.textMuted, font: MONO })}
    ${tx(c3x + 298, y + 64, 'Reduced Motion', { size: 11, weight: 600, fill: theme.accent, font: MONO })}
    ${fbSvg}
    ${tx(c3x + 18, y + 356, 'Wrap animated classes in motion-safe: and honor OS reduced-motion.', { size: 11.5, fill: theme.textMuted })}
  </g>`;

  return { height: h, svg: `${c1}${c2}${c3}` };
}

function miniShellFrame(x, y, w, h, theme, hlp, cfg) {
  const { tx, icon, addClip, MONO } = hlp;
  const { id, leftW, rightW, label, sub, dimLeft = false, dimRight = false, fullSideW = 54 } = cfg;
  const hdrH = 26;
  const mainX = x + leftW;
  const mainW = w - leftW - rightW;

  const frameClip = addClip(
    `clip-02a-${theme.slug}-${id}`,
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8"/>`,
  );

  let leftPaneSvg = '';
  if (leftW > 0) {
    const leftClip = addClip(
      `clip-02a-l-${theme.slug}-${id}`,
      `<rect x="${x}" y="${y}" width="${leftW}" height="${h}"/>`,
    );
    // Fixed full-width inner elements clipped by sliding container (truthful zero-reflow)
    const innerOriginX = x - (fullSideW - leftW);
    leftPaneSvg = `
      <rect x="${x}" y="${y}" width="${leftW}" height="${h}" fill="${theme.sidebar}" fill-opacity="${dimLeft ? '0.68' : '1'}"/>
      <g clip-path="url(#${leftClip})" opacity="${dimLeft ? '0.58' : '1'}">
        <rect x="${innerOriginX + 7}" y="${y + 34}" width="${fullSideW - 14}" height="12" rx="3" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
        <rect x="${innerOriginX + 7}" y="${y + 52}" width="${fullSideW - 22}" height="8" rx="3" fill="${theme.borderControl}" fill-opacity="0.14"/>
        <rect x="${innerOriginX + 7}" y="${y + 66}" width="${fullSideW - 18}" height="8" rx="3" fill="${theme.borderControl}" fill-opacity="0.14"/>
      </g>
      <line x1="${mainX}" y1="${y}" x2="${mainX}" y2="${y + h}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>`;
  }

  let rightPaneSvg = '';
  if (rightW > 0) {
    const rightX = x + w - rightW;
    const rightClip = addClip(
      `clip-02a-r-${theme.slug}-${id}`,
      `<rect x="${rightX}" y="${y}" width="${rightW}" height="${h}"/>`,
    );
    rightPaneSvg = `
      <rect x="${rightX}" y="${y}" width="${rightW}" height="${h}" fill="${theme.sidebar}" fill-opacity="${dimRight ? '0.68' : '1'}"/>
      <g clip-path="url(#${rightClip})" opacity="${dimRight ? '0.58' : '1'}">
        <rect x="${rightX + 7}" y="${y + 14}" width="${fullSideW - 14}" height="10" rx="3" fill="${theme.borderControl}" fill-opacity="0.16"/>
        <rect x="${rightX + 7}" y="${y + 32}" width="${fullSideW - 16}" height="28" rx="4" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
      </g>
      <line x1="${rightX}" y1="${y}" x2="${rightX}" y2="${y + h}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>`;
  }

  return `<g>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${theme.canvas}"/>
    <g clip-path="url(#${frameClip})">
      ${leftPaneSvg}
      ${rightPaneSvg}
      <line x1="${mainX}" y1="${y + hdrH}" x2="${mainX + mainW}" y2="${y + hdrH}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
      ${icon(mainX + 8, y + 6, 13, theme.text, IC.panelLeft)}
      ${icon(mainX + mainW - 21, y + 6, 13, theme.text, IC.panelRight)}
      <rect x="${mainX + 12}" y="${y + 42}" width="${Math.max(20, mainW - 24)}" height="12" rx="4" fill="${theme.bubbleBg}"/>
      <rect x="${mainX + 12}" y="${y + 62}" width="${Math.max(16, mainW - 44)}" height="8" rx="3" fill="${theme.borderControl}" fill-opacity="0.14"/>
      <rect x="${mainX + 12}" y="${y + 76}" width="${Math.max(14, mainW - 32)}" height="8" rx="3" fill="${theme.borderControl}" fill-opacity="0.1"/>
      <rect x="${mainX + 12}" y="${y + h - 30}" width="${Math.max(20, mainW - 24)}" height="20" rx="5" fill="${theme.composerInner}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.7"/>
    </g>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="none" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.9"/>
    ${tx(x, y + h + 18, label, { size: 12, weight: 600, fill: theme.text })}
    ${tx(x, y + h + 34, sub, { size: 11, fill: theme.textMuted, font: MONO })}
  </g>`;
}

function archivedSidebarFrame(x, y, w, h, theme, hlp, mode) {
  const { tx, icon, addClip, MONO } = hlp;
  const frameClip = addClip(
    `clip-02b-${theme.slug}-${mode}`,
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8"/>`,
  );

  const activeCards = `
    <rect x="${x + 8}" y="${y + 10}" width="${w - 16}" height="32" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
    <rect x="${x + 15}" y="${y + 18}" width="14" height="14" rx="3.5" fill="${theme.badgeTones[0].fill}"/>
    ${tx(x + 35, y + 29, 'Align workspace…', { size: 11.5, weight: 500, fill: theme.text })}
    <rect x="${x + 8}" y="${y + 48}" width="${w - 16}" height="28" rx="6" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="0.7"/>
    <rect x="${x + 15}" y="${y + 55}" width="14" height="14" rx="3.5" fill="${theme.badgeTones[1].fill}"/>
    ${tx(x + 35, y + 66, 'Quota ring token', { size: 11.5, fill: theme.textSecondary })}`;

  let drawerSvg = '';
  if (mode === 'collapsed') {
    const dy = y + h - 32;
    drawerSvg = `
      <rect x="${x}" y="${dy}" width="${w}" height="32" fill="${theme.canvas}"/>
      <line x1="${x}" y1="${dy}" x2="${x + w}" y2="${dy}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
      ${tx(x + 12, dy + 20, 'Archived', { size: 11.5, weight: 500, fill: theme.textMuted })}
      ${tx(x + w - 28, dy + 20, '136', { size: 11, fill: theme.textMuted, font: MONO, anchor: 'end' })}
      ${icon(x + w - 22, dy + 10, 12, theme.textMuted, IC.chevUp)}`;
  } else if (mode === 'rising') {
    const dy = y + h - 94;
    drawerSvg = `
      <rect x="${x}" y="${dy}" width="${w}" height="94" fill="${theme.canvas}"/>
      <line x1="${x}" y1="${dy}" x2="${x + w}" y2="${dy}" stroke="${theme.accent}" stroke-opacity="0.55" stroke-width="1.2"/>
      ${icon(x + w / 2 - 7, dy - 18, 14, theme.accent, IC.arrowUp)}
      ${tx(x + 12, dy + 20, 'Archived', { size: 11.5, weight: 600, fill: theme.text })}
      ${tx(x + w - 28, dy + 20, '136', { size: 11, fill: theme.textMuted, font: MONO, anchor: 'end' })}
      ${icon(x + w - 22, dy + 10, 12, theme.accent, IC.chevDown)}
      <g opacity="0.72">
        <rect x="${x + 8}" y="${dy + 30}" width="${w - 16}" height="24" rx="5" fill="none"/>
        <rect x="${x + 14}" y="${dy + 35}" width="14" height="14" rx="3.5" fill="${theme.surfaceMuted}"/>
        ${tx(x + 34, dy + 46, 'Antigravity ACP…', { size: 11, fill: theme.textMuted })}
        <rect x="${x + 8}" y="${dy + 56}" width="${w - 16}" height="24" rx="5" fill="${theme.hover}" fill-opacity="${theme.hoverOp}"/>
        <rect x="${x + 14}" y="${dy + 61}" width="14" height="14" rx="3.5" fill="${theme.surfaceMuted}"/>
        ${tx(x + 34, dy + 72, 'GitHub core layer…', { size: 11, fill: theme.textSecondary })}
      </g>`;
  } else {
    const dy = y + h - 134;
    drawerSvg = `
      <rect x="${x}" y="${dy}" width="${w}" height="134" fill="${theme.canvas}"/>
      <line x1="${x}" y1="${dy}" x2="${x + w}" y2="${dy}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderControlOp}"/>
      ${tx(x + 12, dy + 20, 'Archived', { size: 11.5, weight: 600, fill: theme.text })}
      ${tx(x + w - 28, dy + 20, '136', { size: 11, fill: theme.textMuted, font: MONO, anchor: 'end' })}
      ${icon(x + w - 22, dy + 10, 12, theme.textMuted, IC.chevDown)}
      <rect x="${x + 8}" y="${dy + 30}" width="${w - 16}" height="24" rx="5" fill="none"/>
      <rect x="${x + 14}" y="${dy + 35}" width="14" height="14" rx="3.5" fill="${theme.surfaceMuted}"/>
      ${tx(x + 34, dy + 46, 'Antigravity ACP…', { size: 11, fill: theme.textMuted })}
      <rect x="${x + 8}" y="${dy + 56}" width="${w - 16}" height="24" rx="5" fill="${theme.hover}" fill-opacity="${theme.hoverOp}"/>
      <rect x="${x + 14}" y="${dy + 61}" width="14" height="14" rx="3.5" fill="${theme.badgeTones[0].fill}"/>
      ${tx(x + 34, dy + 72, 'GitHub core layer…', { size: 11, weight: 500, fill: theme.text })}
      <rect x="${x + 8}" y="${dy + 82}" width="${w - 16}" height="24" rx="5" fill="none"/>
      <rect x="${x + 14}" y="${dy + 87}" width="14" height="14" rx="3.5" fill="${theme.surfaceMuted}"/>
      ${tx(x + 34, dy + 98, 'Agent scheduler…', { size: 11, fill: theme.textMuted })}
      ${icon(x + 14, dy + 113, 12, theme.textMuted, IC.chevDown)}
      ${tx(x + 30, dy + 123, 'Show 25 more', { size: 11, fill: theme.textMuted })}`;
  }

  return `<g>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${theme.canvas}"/>
    <g clip-path="url(#${frameClip})">
      ${activeCards}
      ${drawerSvg}
    </g>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="none" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.9"/>
  </g>`;
}

/**
 * Section 02: Global Shell, Left/Right Panel Collapse & Bottom-Docked Archived Drawer Upward Expand.
 */
export function renderSection02ShellAndArchived(x, y, w, theme, hlp) {
  const { tx, MONO } = hlp;
  const h = 426;
  const gap = 24;
  const halfW = Math.floor((w - gap) / 2); // 708
  const rX = x + halfW + gap;

  const fw = 196;
  const fh = 180;
  const fy = y + 62;

  const leftCard = `<g>
    ${cardFrame(x, y, halfW, h, '02A · Left Sidebar (PanelLeft) & Right Inspector (PanelRight) Collapse', '220ms ease-panel', theme, hlp)}
    ${miniShellFrame(x + 18, fy, fw, fh, theme, hlp, {
      id: 'f1',
      leftW: 54,
      rightW: 54,
      label: 't = 0ms · 3-Pane Open',
      sub: '276/256 | flex-1 | 380/320',
    })}
    ${stepArrow(x + 18 + fw + 8, fy + fh / 2, '110ms', theme, hlp)}
    ${miniShellFrame(x + 18 + fw + 40, fy, fw, fh, theme, hlp, {
      id: 'f2',
      leftW: 26,
      rightW: 26,
      dimLeft: true,
      dimRight: true,
      label: 't = 110ms · Mid-Glide',
      sub: 'clip + translate (no reflow)',
    })}
    ${stepArrow(x + 18 + (fw + 40) * 2 - 32, fy + fh / 2, '220ms', theme, hlp)}
    ${miniShellFrame(x + 18 + (fw + 40) * 2, fy, fw, fh, theme, hlp, {
      id: 'f3',
      leftW: 0,
      rightW: 0,
      label: 't = 220ms · Collapsed',
      sub: 'Main col expands cleanly',
    })}
    <line x1="${x + 18}" y1="${y + 302}" x2="${x + halfW - 18}" y2="${y + 302}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${tx(x + 18, y + 328, '• Pure Left–Right (headerPlacement="content"): right divider slides full height', { size: 12, fill: theme.textSecondary })}
    ${tx(x + 18, y + 352, '• Inner pane locks fixed width (276/256px left · 380/320px right) so copy never wraps', { size: 12, fill: theme.textSecondary })}
    ${tx(x + 18, y + 376, '• IconRail active indicator slides vertically (140ms ease-out) + duotone fade (100ms)', { size: 12, fill: theme.textSecondary })}
    ${tx(x + 18, y + 400, '• Toggle icons unified everywhere: PanelLeft (left) & PanelRight (right)', { size: 12, fill: theme.accent, font: MONO })}
  </g>`;

  const aw = 196;
  const ah = 212;
  const ay = y + 62;

  const rightCard = `<g>
    ${cardFrame(rX, y, halfW, h, '02B · Bottom-Docked Archived Drawer (Animates Upward ↑)', '220ms ease-panel', theme, hlp)}
    ${archivedSidebarFrame(rX + 18, ay, aw, ah, theme, hlp, 'collapsed')}
    ${tx(rX + 18, ay + ah + 18, 'Default · Pinned Bottom', { size: 12, weight: 600, fill: theme.text })}
    ${tx(rX + 18, ay + ah + 34, '40px dock · Archived 136 ⌃', { size: 11, fill: theme.textMuted, font: MONO })}
    ${stepArrow(rX + 18 + aw + 8, ay + ah / 2, 'Click', theme, hlp)}
    ${archivedSidebarFrame(rX + 18 + aw + 40, ay, aw, ah, theme, hlp, 'rising')}
    ${tx(rX + 18 + aw + 40, ay + ah + 18, 't = 110ms · Rising Upward', { size: 12, weight: 600, fill: theme.accent })}
    ${tx(rX + 18 + aw + 40, ay + ah + 34, 'grid-rows 0fr→1fr + fade', { size: 11, fill: theme.textMuted, font: MONO })}
    ${stepArrow(rX + 18 + (aw + 40) * 2 - 32, ay + ah / 2, '220ms', theme, hlp)}
    ${archivedSidebarFrame(rX + 18 + (aw + 40) * 2, ay, aw, ah, theme, hlp, 'expanded')}
    ${tx(rX + 18 + (aw + 40) * 2, ay + ah + 18, 'Expanded · Compact Rows', { size: 12, weight: 600, fill: theme.text })}
    ${tx(rX + 18 + (aw + 40) * 2, ay + ah + 34, 'Hover restores badge color', { size: 11, fill: theme.textMuted, font: MONO })}
    <line x1="${rX + 18}" y1="${y + 328}" x2="${rX + halfW - 18}" y2="${y + 328}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${tx(rX + 18, y + 352, '• Collapsed by default at sidebar bottom; never crowds active conversations above', { size: 12, fill: theme.textSecondary })}
    ${tx(rX + 18, y + 376, '• Chevron rotates 180deg (⌃ → ⌄, 160ms); drawer animates upward from bottom (220ms)', { size: 12, fill: theme.textSecondary })}
    ${tx(rX + 18, y + 400, '• Row hover crossfades desaturated gray badge → full project tone in 100ms ease-out', { size: 12, fill: theme.textSecondary })}
  </g>`;

  return { height: h, svg: `${leftCard}${rightCard}` };
}

/**
 * Section 03: Agent Conversation Page — Composer 2→1 Layer Morph, Queue Tray & Execution Accordions.
 */
export function renderSection03ConversationMotion(x, y, w, theme, hlp) {
  const { tx, icon, pill, pillRight, claudeIcon, MONO } = hlp;
  const h = 440;
  const gap = 24;
  const halfW = Math.floor((w - gap) / 2); // 708
  const rX = x + halfW + gap;

  const bx1 = x + 18;
  const bw = 314;
  const bx2 = x + halfW - 18 - bw;
  const by = y + 62;

  // Dynamic growth-ladder pills inside 03A bottom band
  const growthSteps = [
    { label: '1–2L · 52px', accent: false },
    { label: '4L · 98px', accent: false },
    { label: '7–8L · 176px', accent: false },
    { label: '9+ · MAX 204px scroll', accent: true },
  ];
  let gx = x + 32;
  const growthSvgParts = [];
  for (let i = 0; i < growthSteps.length; i += 1) {
    const step = growthSteps[i];
    const p = pill(gx, y + 266, step.label, {
      h: 24,
      px: 9,
      bg: step.accent ? theme.accentBg : theme.canvas,
      textColor: step.accent ? theme.accent : theme.textSecondary,
      borderColor: step.accent ? null : theme.borderControl,
      borderOp: '0.12',
      size: 11.5,
      font: MONO,
    });
    growthSvgParts.push(p.svg);
    gx += p.w + 9;
    if (i < growthSteps.length - 1) {
      growthSvgParts.push(
        tx(gx + 5, y + 282, '→', { size: 13, fill: theme.accent, anchor: 'middle' }),
      );
      gx += 19;
    }
  }

  const leftCard = `<g>
    ${cardFrame(x, y, halfW, h, '03A · Composer Morph (2-Layer Draft → 1-Layer Active) & Growth', '220ms ease-panel', theme, hlp)}
    ${tx(bx1, by + 12, 'Before Send · Centered 2-Layer Draft', { size: 12, weight: 600, fill: theme.textSecondary })}
    <rect x="${bx1}" y="${by + 22}" width="${bw}" height="122" rx="14" fill="${theme.composerTray}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.8"/>
    ${icon(bx1 + 12, by + 31, 13, theme.textMuted, IC.folder)}
    ${tx(bx1 + 30, by + 41.5, 'new-multica', { size: 11.5, fill: theme.textMuted })}
    ${icon(bx1 + 114, by + 31, 13, theme.textMuted, IC.gitBranch)}
    ${tx(bx1 + 131, by + 41.5, 'codex/motion-spec', { size: 11.5, fill: theme.textMuted, font: MONO })}
    <rect x="${bx1 + 4}" y="${by + 53}" width="${bw - 8}" height="87" rx="11" fill="${theme.composerInner}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.8"/>
    ${tx(bx1 + 15, by + 77, 'Describe what you want to build…', { size: 12, fill: theme.textMuted })}
    ${icon(bx1 + 14, by + 111, 14, theme.textMuted, IC.plus)}
    ${icon(bx1 + 33, by + 111, 14, theme.textMuted, IC.atSign)}
    <rect x="${bx1 + 52}" y="${by + 106}" width="166" height="24" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
    ${claudeIcon(bx1 + 58, by + 111, 14, theme.claude)}
    ${tx(bx1 + 76, by + 122, 'Claude Sonnet 4.6', { size: 11, weight: 500, fill: theme.text })}
    ${tx(bx1 + 185, by + 122, 'High', { size: 11, fill: theme.textMuted })}
    ${renderMiniQuotaRing(bx1 + bw - 48, by + 118, 0.38, theme)}
    <circle cx="${bx1 + bw - 22}" cy="${by + 118}" r="12" fill="${theme.actionFill}"/>
    ${icon(bx1 + bw - 28, by + 112, 12, theme.actionText, IC.arrowUp)}

    ${stepArrow(bx1 + bw + 10, by + 83, 'Send', theme, hlp)}

    ${tx(bx2, by + 12, 'After Send · Bottom-Docked 1-Layer', { size: 12, weight: 600, fill: theme.accent })}
    <rect x="${bx2 + 74}" y="${by + 22}" width="${bw - 74}" height="31" rx="10" fill="${theme.bubbleBg}"/>
    ${tx(bx2 + 86, by + 41.5, 'User bubble rises (+10px→0, 160ms)', { size: 11.5, fill: theme.text })}
    <rect x="${bx2}" y="${by + 62}" width="${bw}" height="82" rx="13" fill="${theme.composerInner}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.8"/>
    ${tx(bx2 + 14, by + 87, 'Continue conversation, @ files…', { size: 12, fill: theme.textMuted })}
    ${icon(bx2 + 12, by + 113, 14, theme.textMuted, IC.plus)}
    ${icon(bx2 + 30, by + 113, 14, theme.textMuted, IC.atSign)}
    <rect x="${bx2 + 48}" y="${by + 108}" width="128" height="24" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
    ${claudeIcon(bx2 + 54, by + 113, 14, theme.claude)}
    ${tx(bx2 + 72, by + 124, 'Sonnet 4.6', { size: 11, weight: 500, fill: theme.text })}
    ${tx(bx2 + 145, by + 124, 'High', { size: 11, fill: theme.textMuted })}
    ${renderMiniQuotaRing(bx2 + 190, by + 120, 0.64, theme)}
    <rect x="${bx2 + 205}" y="${by + 109}" width="54" height="22" rx="11" fill="${theme.selection}" fill-opacity="${theme.selectionOp}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.75"/>
    ${tx(bx2 + 232, by + 123.5, 'Queue', { size: 11, weight: 500, fill: theme.text, anchor: 'middle' })}
    <circle cx="${bx2 + bw - 22}" cy="${by + 120}" r="12" fill="${theme.actionFill}"/>
    <rect x="${bx2 + bw - 26.5}" y="${by + 115.5}" width="9" height="9" rx="1.8" fill="${theme.actionText}"/>

    <!-- Upward growth bar -->
    <rect x="${x + 18}" y="${y + 228}" width="${halfW - 36}" height="80" rx="10" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${tx(x + 32, y + 252, 'Multi-Line Upward Height Growth (Bottom-Anchored · 140ms ease-out)', { size: 12.5, weight: 600, fill: theme.text })}
    ${growthSvgParts.join('\n')}

    ${tx(x + 18, y + 336, '• Centered welcome hero + 2-layer draft settles to bottom-docked 1-layer card (220ms)', { size: 12, fill: theme.textSecondary })}
    ${tx(x + 18, y + 360, '• Top 38px context strip collapses cleanly as first user turn rises into 740px column', { size: 12, fill: theme.textSecondary })}
    ${tx(x + 18, y + 384, '• Focus state never shows outline; subtle border contrast shifts over 120ms ease-out', { size: 12, fill: theme.textSecondary })}
    ${tx(x + 18, y + 408, '• Send button swaps ↑ → ■ Stop via 100ms crossfade + scale(0.92→1)', { size: 12, fill: theme.textSecondary })}
  </g>`;

  const qx = rX + 18;
  const qw = halfW - 36;
  const isDark = theme.slug === 'dark';

  const rightCard = `<g>
    ${cardFrame(rX, y, halfW, h, '03B · Inline Queue, Tool Accordions & Resource Rail Morph', '140–220ms', theme, hlp)}

    <!-- Stream-Bottom Queued Bubbles: In-Place Edit & Reorder -->
    <rect x="${qx}" y="${y + 56}" width="${qw}" height="90" rx="10" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${tx(qx + 14, y + 77, '1. Stream-Bottom Queued Bubbles (In-Place Edit & Reorder)', { size: 12.5, weight: 600, fill: theme.text })}
    ${pillRight(qx + qw - 14, y + 62, '180ms ease-panel', { h: 21, px: 8, bg: theme.accentBg, textColor: theme.accent, size: 11, font: MONO }).svg}
    ${icon(qx + 12, y + 99, 12, theme.textMuted, IC.grip)}
    <rect x="${qx + 26}" y="${y + 90}" width="166" height="30" rx="8" fill="${theme.canvas}" stroke="${theme.borderControl}" stroke-opacity="${isDark ? '0.28' : '0.26'}" stroke-width="1" stroke-dasharray="4 3"/>
    ${tx(qx + 36, y + 109, 'Run tests after edits', { size: 11.5, fill: theme.text })}
    ${icon(qx + 86, y + 124.5, 10.5, theme.textMuted, IC.arrowUp)}
    ${tx(qx + 98, y + 133.5, 'Send now', { size: 10.5, fill: theme.textMuted })}
    ${icon(qx + 150, y + 124.5, 11, theme.textMuted, IC.pencil)}
    ${icon(qx + 166, y + 124.5, 11, theme.textMuted, IC.x)}
    ${icon(qx + 181, y + 124.5, 11, theme.textMuted, IC.ellipsis)}
    ${stepArrow(qx + 202, y + 105, 'Edit', theme, hlp)}
    <rect x="${qx + 236}" y="${y + 90}" width="184" height="30" rx="8" fill="${theme.accentBg}" fill-opacity="${isDark ? '0.42' : '0.48'}" stroke="${theme.accent}" stroke-opacity="${isDark ? '0.84' : '0.72'}" stroke-width="1.2" stroke-dasharray="4 3"/>
    ${tx(qx + 246, y + 109, 'Run tests after edits', { size: 11.5, fill: theme.text })}
    ${tx(qx + 420, y + 133.5, 'Editing in composer · Cancel', { size: 10.5, weight: 500, fill: theme.text, anchor: 'end' })}
    ${tx(qx + 432, y + 101, 'Keeps node in-place;', { size: 11, fill: theme.textSecondary })}
    ${tx(qx + 432, y + 117, 're-send updates same slot', { size: 11, fill: theme.textMuted })}
    ${tx(qx + 432, y + 133, 'drag grip · ⋯ ↑↓ & Side', { size: 10.5, fill: theme.textMuted, font: MONO })}

    <!-- Execution timeline fold -->
    <rect x="${qx}" y="${y + 158}" width="${qw}" height="104" rx="10" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${tx(qx + 14, y + 179, '2. Live Execution Steps → Collapsed Summary Fold', { size: 12.5, weight: 600, fill: theme.text })}
    ${pillRight(qx + qw - 14, y + 164, '180–220ms panel', { h: 21, px: 8, bg: theme.accentBg, textColor: theme.accent, size: 11, font: MONO }).svg}
    <line x1="${qx + 20}" y1="${y + 194}" x2="${qx + 20}" y2="${y + 248}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="1.2"/>
    ${icon(qx + 30, y + 194, 13, theme.textMuted, IC.sparkle)}
    ${tx(qx + 48, y + 204.5, 'Thought · 8s', { size: 11.5, fill: theme.textMuted })}
    ${icon(qx + 30, y + 215, 13, theme.textMuted, IC.fileText)}
    ${tx(qx + 48, y + 225.5, 'Read module.go', { size: 11.5, fill: theme.textMuted, font: MONO })}
    <circle cx="${qx + 36}" cy="${y + 243}" r="3" fill="${theme.accent}"/>
    ${tx(qx + 48, y + 247, 'go test -race…', { size: 11.5, fill: theme.textMuted, font: MONO })}
    ${stepArrow(qx + 214, y + 222, 'Done', theme, hlp)}
    <rect x="${qx + 250}" y="${y + 200}" width="${qw - 264}" height="44" rx="8" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderControlOp}"/>
    ${tx(qx + 264, y + 226, 'Worked for 48s · Edited 2 files', { size: 12, fill: theme.textMuted })}
    ${tx(qx + 452, y + 226, '+64', { size: 11.5, weight: 600, fill: theme.diffAdd, font: MONO })}
    ${tx(qx + 482, y + 226, '-14', { size: 11.5, weight: 600, fill: theme.diffDel, font: MONO })}
    ${icon(qx + qw - 34, y + 215, 13, theme.textMuted, IC.chevRight)}

    <!-- Resource overview card -> Full inspector -->
    <rect x="${qx}" y="${y + 274}" width="${qw}" height="82" rx="10" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${tx(qx + 14, y + 295, '3. 280px Resource Card ↔ 380px Docked Inspector', { size: 12.5, weight: 600, fill: theme.text })}
    ${pillRight(qx + qw - 14, y + 280, '220ms ease-panel', { h: 21, px: 8, bg: theme.accentBg, textColor: theme.accent, size: 11, font: MONO }).svg}
    ${icon(qx + 16, y + 312, 14, theme.textSecondary, IC.gitDiff)}
    ${tx(qx + 36, y + 323.5, 'Changes', { size: 12, fill: theme.text })}
    ${tx(qx + 93, y + 323.5, '+124', { size: 11.5, weight: 600, fill: theme.diffAdd, font: MONO })}
    ${tx(qx + 128, y + 323.5, '-75', { size: 11.5, weight: 600, fill: theme.diffDel, font: MONO })}
    ${tx(qx + 157, y + 323.5, '›', { size: 12, fill: theme.textMuted })}
    ${icon(qx + 184, y + 312, 14, theme.textSecondary, IC.gitPr)}
    ${tx(qx + 204, y + 323.5, 'PR #64 ›', { size: 12, fill: theme.text })}
    ${icon(qx + 282, y + 312, 14, theme.textSecondary, IC.eye)}
    ${tx(qx + 302, y + 323.5, 'Preview ›', { size: 12, fill: theme.text })}
    ${tx(qx + 16, y + 344, 'Hover nudges chevron +2px (100ms); click swaps rail → full Changes/Files/Preview tab', { size: 11.5, fill: theme.textMuted })}

    ${tx(rX + 18, y + 384, '• Accordion expand uses CSS grid-template-rows (0fr → 1fr) for exact height without JS', { size: 12, fill: theme.textSecondary })}
    ${tx(rX + 18, y + 408, '• Streaming reply chunks fade in cleanly; active status dot pulses gently (1.4s ease-in-out)', { size: 12, fill: theme.textSecondary })}
  </g>`;

  return { height: h, svg: `${leftCard}${rightCard}` };
}

/**
 * Section 04: Task Board — Floating Peek, Pure Left-Right Detail, Kanban Drag & @Agent Reply.
 */
export function renderSection04TaskBoardMotion(x, y, w, theme, hlp) {
  const { tx, icon, pill, pillRight, claudeIcon, addClip, MONO } = hlp;
  const h = 440;
  const gap = 24;
  const halfW = Math.floor((w - gap) / 2); // 708
  const rX = x + halfW + gap;

  const fy = y + 58;
  const fw = 196;
  const fh = 172;

  const f1x = x + 18;
  const f2x = x + 18 + fw + 40;
  const f3x = x + 18 + (fw + 40) * 2;
  const shadowFilter = theme.slug === 'dark' ? 'shadow-floating-dark' : 'shadow-floating-light';
  const shadowOp = theme.slug === 'dark' ? '0.52' : '0.16';

  const f1Clip = addClip(
    `clip-04a-f1-${theme.slug}`,
    `<rect x="${f1x}" y="${fy}" width="${fw}" height="${fh}" rx="8"/>`,
  );
  const f3Clip = addClip(
    `clip-04a-f3-${theme.slug}`,
    `<rect x="${f3x}" y="${fy}" width="${fw}" height="${fh}" rx="8"/>`,
  );

  const leftCard = `<g>
    ${cardFrame(x, y, halfW, h, '04A · Floating Peek Slide-In, J/K/H/L Step & Pure Left–Right Detail', '200ms / 150ms', theme, hlp)}

    <!-- Frame 1: Single-row IssueViewHeader + Board with ring-2 source card + 520px Peek sliding in below header -->
    <rect x="${f1x}" y="${fy}" width="${fw}" height="${fh}" rx="8" fill="${theme.canvas}"/>
    <g clip-path="url(#${f1Clip})">
      <rect x="${f1x}" y="${fy}" width="${fw}" height="24" fill="${theme.canvas}"/>
      <line x1="${f1x}" y1="${fy + 24}" x2="${f1x + fw}" y2="${fy + 24}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
      ${tx(f1x + 8, fy + 16, 'Issues', { size: 11, weight: 600, fill: theme.text })}
      <rect x="${f1x + 122}" y="${fy + 6}" width="30" height="12" rx="3" fill="${theme.surfaceMuted}"/>
      <rect x="${f1x + 156}" y="${fy + 6}" width="32" height="12" rx="3" fill="${theme.surfaceMuted}"/>
      <rect x="${f1x + 6}" y="${fy + 30}" width="64" height="${fh - 36}" rx="5" fill="${theme.sidebar}"/>
      <rect x="${f1x + 76}" y="${fy + 30}" width="54" height="${fh - 36}" rx="5" fill="${theme.sidebar}"/>
      <!-- Source card highlighted with neutral ring-2 (zero blue focus outline) -->
      <rect x="${f1x + 10}" y="${fy + 38}" width="56" height="40" rx="5" fill="${theme.canvas}" stroke="${theme.text}" stroke-opacity="0.34" stroke-width="1.8"/>
      <rect x="${f1x + 10}" y="${fy + 38}" width="56" height="40" rx="5" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      <rect x="${f1x + 16}" y="${fy + 46}" width="34" height="6" rx="2" fill="${theme.text}" fill-opacity="0.28"/>
      <rect x="${f1x + 16}" y="${fy + 57}" width="42" height="5" rx="2" fill="${theme.textMuted}" fill-opacity="0.24"/>
      <rect x="${f1x + 16}" y="${fy + 66}" width="24" height="5" rx="2" fill="${theme.textMuted}" fill-opacity="0.18"/>
      <rect x="${f1x + 10}" y="${fy + 84}" width="56" height="32" rx="5" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.7"/>
      <!-- 520px Peek floats BELOW single-row IssueViewHeader -->
      <rect x="${f1x + 86}" y="${fy + 31}" width="104" height="${fh - 34}" rx="7" fill="${theme.shadowColor}" fill-opacity="${shadowOp}" filter="url(#${shadowFilter})"/>
      <rect x="${f1x + 86}" y="${fy + 28}" width="104" height="${fh - 34}" rx="7" fill="${theme.popover}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.9"/>
      ${tx(f1x + 94, fy + 45, 'BAT-142', { size: 11, weight: 600, fill: theme.text, font: MONO })}
      ${icon(f1x + 172, fy + 35, 12, theme.textMuted, IC.x)}
      <rect x="${f1x + 94}" y="${fy + 55}" width="88" height="10" rx="3" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      <rect x="${f1x + 94}" y="${fy + 72}" width="78" height="28" rx="4" fill="${theme.sidebar}"/>
      <rect x="${f1x + 94}" y="${fy + 107}" width="88" height="24" rx="4" fill="${theme.accentBg}"/>
      ${tx(f1x + 101, fy + 123, '520px Peek', { size: 11, weight: 500, fill: theme.accent, font: MONO })}
    </g>
    <rect x="${f1x}" y="${fy}" width="${fw}" height="${fh}" rx="8" fill="none" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.9"/>
    ${tx(f1x, fy + fh + 18, '1. Peek Slide-In (520px)', { size: 12, weight: 600, fill: theme.text })}
    ${tx(f1x, fy + fh + 35, 'translateX(16→0) 200ms', { size: 11, fill: theme.textMuted, font: MONO })}
    ${tx(f1x, fy + fh + 50, 'exit 8px 150ms · ring-2', { size: 11, fill: theme.textMuted, font: MONO })}

    ${stepArrow(f1x + fw + 8, fy + fh / 2, 'J/K', theme, hlp)}

    <!-- Frame 2: In-place J/K/H/L step inside Peek (shell stays stationary) -->
    <rect x="${f2x}" y="${fy}" width="${fw}" height="${fh}" rx="8" fill="${theme.canvas}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.9"/>
    <rect x="${f2x + 10}" y="${fy + 8}" width="${fw - 20}" height="${fh - 16}" rx="7" fill="${theme.popover}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}"/>
    ${icon(f2x + 16, fy + 15, 12, theme.accent, IC.chevUp)}
    ${icon(f2x + 30, fy + 15, 12, theme.accent, IC.chevDown)}
    ${tx(f2x + 46, fy + 25, 'BAT-143 · J/K', { size: 11, weight: 600, fill: theme.text, font: MONO })}
    ${icon(f2x + fw - 28, fy + 15, 12, theme.accent, IC.maximize)}
    <rect x="${f2x + 18}" y="${fy + 39}" width="${fw - 36}" height="44" rx="5" fill="${theme.accentBg}"/>
    ${tx(f2x + 26, fy + 57, 'Instant in-place swap', { size: 11, weight: 600, fill: theme.accent })}
    ${tx(f2x + 26, fy + 74, 'Shell stays · 0ms jump', { size: 11, fill: theme.accent })}
    <rect x="${f2x + 18}" y="${fy + 92}" width="${fw - 36}" height="62" rx="5" fill="${theme.sidebar}"/>
    ${tx(f2x + 26, fy + 112, '@Claude comment', { size: 11, fill: theme.textSecondary })}
    ${tx(f2x + 26, fy + 129, 'CommentTriggerChips', { size: 11, fill: theme.textSecondary })}
    ${tx(f2x + 26, fy + 145, '+ borderless stream', { size: 11, fill: theme.textMuted })}
    ${tx(f2x, fy + fh + 18, '2. Peek J/K/H/L Step', { size: 12, weight: 600, fill: theme.text })}
    ${tx(f2x, fy + fh + 35, 'Shell stays · instant', { size: 11, fill: theme.textMuted, font: MONO })}
    ${tx(f2x, fy + fh + 50, 'in-place swap', { size: 11, fill: theme.textMuted, font: MONO })}

    ${stepArrow(f3x - 32, fy + fh / 2, '↗ Full', theme, hlp)}

    <!-- Frame 3: Pure Left-Right Full-Page Issue Detail (810px Main + Minimap | 320px Inspector) -->
    <rect x="${f3x}" y="${fy}" width="${fw}" height="${fh}" rx="8" fill="${theme.canvas}"/>
    <g clip-path="url(#${f3Clip})">
      <rect x="${f3x + 132}" y="${fy}" width="64" height="${fh}" fill="${theme.sidebar}"/>
      <line x1="${f3x + 132}" y1="${fy}" x2="${f3x + 132}" y2="${fy + fh}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="1"/>
      <line x1="${f3x}" y1="${fy + 26}" x2="${f3x + 132}" y2="${fy + 26}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
      ${tx(f3x + 8, fy + 17.5, 'BAT-142', { size: 11, weight: 600, fill: theme.text, font: MONO })}
      ${icon(f3x + 114, fy + 7, 12, theme.text, IC.panelRight)}
      <rect x="${f3x + 10}" y="${fy + 36}" width="100" height="13" rx="3" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      <rect x="${f3x + 10}" y="${fy + 56}" width="100" height="40" rx="5" fill="${theme.sidebar}"/>
      <rect x="${f3x + 10}" y="${fy + 103}" width="100" height="24" rx="5" fill="${theme.accentBg}"/>
      ${tx(f3x + 16, fy + 119, '@Claude reply', { size: 11, weight: 500, fill: theme.accent })}
      <rect x="${f3x + 10}" y="${fy + 135}" width="100" height="26" rx="6" fill="${theme.composerInner}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.7"/>
      <!-- Reading Minimap ticks along right edge of Main column -->
      <rect x="${f3x + 117}" y="${fy + 42}" width="9" height="2.2" rx="1" fill="${theme.borderControl}" fill-opacity="0.28"/>
      <rect x="${f3x + 117}" y="${fy + 53}" width="9" height="2.2" rx="1" fill="${theme.borderControl}" fill-opacity="0.28"/>
      <rect x="${f3x + 117}" y="${fy + 64}" width="9" height="2.2" rx="1" fill="${theme.accent}"/>
      <rect x="${f3x + 117}" y="${fy + 75}" width="9" height="2.2" rx="1" fill="${theme.borderControl}" fill-opacity="0.28"/>
      ${tx(f3x + 140, fy + 20, 'Props', { size: 11, weight: 600, fill: theme.textMuted })}
      <rect x="${f3x + 140}" y="${fy + 30}" width="46" height="12" rx="3" fill="${theme.warningBg}"/>
      <rect x="${f3x + 140}" y="${fy + 52}" width="46" height="40" rx="4" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    </g>
    <rect x="${f3x}" y="${fy}" width="${fw}" height="${fh}" rx="8" fill="none" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.9"/>
    ${tx(f3x, fy + fh + 18, '3. Pure Left–Right /tasks/:id', { size: 12, weight: 600, fill: theme.text })}
    ${tx(f3x, fy + fh + 35, '810px Main + Minimap', { size: 11, fill: theme.textMuted, font: MONO })}
    ${tx(f3x, fy + fh + 50, '| 320px Inspector', { size: 11, fill: theme.textMuted, font: MONO })}

    <line x1="${x + 18}" y1="${y + 304}" x2="${x + halfW - 18}" y2="${y + 304}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${tx(x + 18, y + 330, '• Space on hovered card (or Shift+Click) toggles 520px Peek (200ms in / 150ms pointer-events-none exit)', { size: 12, fill: theme.textSecondary })}
    ${tx(x + 18, y + 356, '• J/K/H/L steps cards in place without re-animating Peek shell; /tasks/:id collapses 320px Inspector', { size: 12, fill: theme.textSecondary })}
    ${tx(x + 18, y + 382, '• Single-layer comment composer previews live CommentTriggerChips; @agent comment fades in (140ms)', { size: 12, fill: theme.textSecondary })}
    ${tx(x + 18, y + 408, '• @Agent reply streams inline using identical borderless Agent Conversation timeline motion', { size: 12, fill: theme.textSecondary })}
  </g>`;

  const bx = rX + 18;
  const bw = halfW - 36;
  const mentionPill = pill(bx + 14, y + 323, '@Claude Code', {
    h: 21,
    px: 7,
    bg: theme.accentBg,
    textColor: theme.accent,
    size: 11,
    weight: 600,
  });

  const rightCard = `<g>
    ${cardFrame(rX, y, halfW, h, '04B · Kanban Drag, Batch Bar, Micro-Interactions & @Reply', '90–220ms', theme, hlp)}

    <!-- 1. Kanban Drag Lift & Drop Settle -->
    <rect x="${bx}" y="${y + 56}" width="${bw}" height="114" rx="10" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${tx(bx + 14, y + 77, '1. Kanban Card Drag Lift, Drop Indicator & Reorder Settle', { size: 12.5, weight: 600, fill: theme.text })}
    ${pillRight(bx + bw - 14, y + 62, '120–180ms out', { h: 21, px: 8, bg: theme.accentBg, textColor: theme.accent, size: 11, font: MONO }).svg}

    <rect x="${bx + 14}" y="${y + 92}" width="136" height="62" rx="7" fill="none" stroke="${theme.borderControl}" stroke-opacity="0.35" stroke-dasharray="4 3"/>
    ${tx(bx + 82, y + 127, 'Drop slot (180ms)', { size: 11, fill: theme.textMuted, font: MONO, anchor: 'middle' })}

    <g transform="translate(${bx + 164} ${y + 88}) rotate(-1.2)">
      <rect x="0" y="4" width="184" height="58" rx="7" fill="${theme.shadowColor}" fill-opacity="${shadowOp}" filter="url(#${shadowFilter})"/>
      <rect x="0" y="0" width="184" height="58" rx="7" fill="${theme.canvas}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.9"/>
      ${tx(10, 21, 'BAT-142 · Lifted', { size: 11, weight: 600, fill: theme.text, font: MONO })}
      ${tx(10, 41, 'scale(1.015) · shadow-floating', { size: 11, fill: theme.textSecondary })}
    </g>

    ${stepArrow(bx + 362, y + 123, '180ms', theme, hlp)}
    <rect x="${bx + 398}" y="${y + 90}" width="${bw - 412}" height="66" rx="7" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderControlOp}"/>
    ${tx(bx + 410, y + 107, 'In Progress  3', { size: 11.5, weight: 600, fill: theme.text })}
    ${icon(bx + bw - 52, y + 96, 12, theme.textMuted, IC.ellipsis)}
    ${icon(bx + bw - 34, y + 96, 12, theme.textMuted, IC.plus)}
    <rect x="${bx + 410}" y="${y + 115}" width="${bw - 436}" height="2" rx="1" fill="${theme.accent}"/>
    <rect x="${bx + 410}" y="${y + 122}" width="${bw - 436}" height="24" rx="5" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${tx(bx + 418, y + 138, 'BAT-142 · Settle (0° · 180ms)', { size: 11, fill: theme.textSecondary, font: MONO })}

    <!-- 2. Batch SelectionBar + WorkPanel Rest -> Hover Swap -->
    <rect x="${bx}" y="${y + 182}" width="${bw}" height="96" rx="10" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${tx(bx + 14, y + 203, '2. Batch SelectionBar Rise & WorkPanel Zero-Shift Hover', { size: 12.5, weight: 600, fill: theme.text })}
    ${pillRight(bx + bw - 14, y + 188, '90–180ms out', { h: 21, px: 8, bg: theme.accentBg, textColor: theme.accent, size: 11, font: MONO }).svg}

    <rect x="${bx + 14}" y="${y + 220}" width="236" height="42" rx="9" fill="${theme.popover}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}"/>
    ${tx(bx + 24, y + 245, '2 selected', { size: 11.5, weight: 500, fill: theme.textMuted })}
    ${pill(bx + 90, y + 230, 'Status ▾', { h: 22, px: 8, bg: theme.surfaceMuted, textColor: theme.text, size: 11 }).svg}
    ${pill(bx + 162, y + 230, 'Assignee ▾', { h: 22, px: 8, bg: theme.surfaceMuted, textColor: theme.text, size: 11 }).svg}
    <!-- Rise arrow cleanly outside SelectionBar -->
    ${icon(bx + 261, y + 234, 14, theme.accent, IC.arrowUp)}

    <!-- WorkPanel Rest -> Hover micro comparison -->
    <rect x="${bx + 286}" y="${y + 220}" width="172" height="42" rx="8" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderControlOp}"/>
    ${renderMonogramBadge(bx + 296, y + 232, 'BA', theme.badgeTones[0], hlp)}
    ${tx(bx + 320, y + 245, 'Desktop App', { size: 11.5, weight: 500, fill: theme.text })}
    ${tx(bx + 446, y + 245, '6', { size: 11, fill: theme.textMuted, font: MONO, anchor: 'end' })}
    ${tx(bx + 470, y + 245, '→', { size: 12, fill: theme.accent, anchor: 'middle' })}
    <rect x="${bx + 482}" y="${y + 220}" width="${bw - 496}" height="42" rx="8" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderControlOp}"/>
    <rect x="${bx + 483}" y="${y + 221}" width="${bw - 498}" height="40" rx="7" fill="${theme.hover}" fill-opacity="${theme.hoverOp}"/>
    ${icon(bx + 492, y + 234.5, 13, theme.text, IC.chevRight)}
    ${tx(bx + 511, y + 245, 'Desktop App', { size: 11.5, weight: 500, fill: theme.text })}
    <rect x="${bx + bw - 42}" y="${y + 230}" width="22" height="22" rx="5" fill="${theme.surfaceMuted}"/>
    ${icon(bx + bw - 37, y + 235, 12, theme.text, IC.plus)}

    <!-- 3. @Agent comment -> reply -->
    <rect x="${bx}" y="${y + 290}" width="${bw}" height="68" rx="10" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${tx(bx + 14, y + 311, '3. Task @Agent Comment → Inline Agent Reply Stream', { size: 12.5, weight: 600, fill: theme.text })}
    ${pillRight(bx + bw - 14, y + 296, 'CommentTriggerChips · live routing', { h: 21, px: 8, bg: theme.accentBg, textColor: theme.accent, size: 11, font: MONO }).svg}
    ${mentionPill.svg}
    ${tx(bx + 14 + mentionPill.w + 10, y + 337.5, 'Comment fades in (140ms) →', { size: 11.5, fill: theme.textSecondary })}
    ${claudeIcon(bx + 302, y + 326, 14, theme.claude)}
    ${tx(bx + 322, y + 337.5, 'Reused borderless reply stream (140ms)', { size: 11.5, fill: theme.text })}

    ${tx(rX + 18, y + 382, '• Zero-shift hover: WorkPanel BA↔▸ / count↔+ (90ms) · Sub-issues 16×16 Priority⇄Checkbox (120ms)', { size: 12, fill: theme.textSecondary })}
    ${tx(rX + 18, y + 408, '• WorkPanel tree uses grid-rows (180ms ease-panel) · Comment hover actions fade cleanly (120ms)', { size: 12, fill: theme.textSecondary })}
  </g>`;

  return { height: h, svg: `${leftCard}${rightCard}` };
}

/**
 * Section 05: Overlays / CommandDialog Drill-In & Full-App Page Motion Inventory Matrix.
 */
export function renderSection05OverlaysAndMatrix(x, y, w, theme, hlp) {
  const { tx, icon, pill, pillRight, MONO } = hlp;
  const h = 438;
  const gap = 24;
  const halfW = Math.floor((w - gap) / 2); // 708
  const rX = x + halfW + gap;

  const mx = x + 18;
  const mw = halfW - 36;

  // Box 3 evenly spaced 2-row pills covering Dropdown/Filter/Display, Toast/SelectionBar, Tooltip, Create Modal, Toggle, Theme
  const row1Specs = [
    { label: 'Dropdown / Filter / Display: 120ms overlay', accent: false },
    { label: 'Toast & SelectionBar: 160ms panel', accent: false },
    { label: 'Tooltip: 280ms → 90ms', accent: false },
  ];
  const row2Specs = [
    { label: 'Create Modal: 220ms Manual↔Agent', accent: true },
    { label: 'Toggle: 140ms thumb', accent: false },
    { label: 'Light ↔ Dark: 0ms atomic swap', accent: true },
  ];
  const buildPillRow = (specs, startX, py) => {
    let cx = startX;
    return specs
      .map((s) => {
        const p = pill(cx, py, s.label, {
          h: 24,
          px: 8,
          bg: s.accent ? theme.accentBg : theme.canvas,
          textColor: s.accent ? theme.accent : theme.textSecondary,
          borderColor: s.accent ? null : theme.borderControl,
          borderOp: '0.1',
          size: 11.5,
          weight: s.accent ? 500 : 400,
        });
        cx += p.w + 9;
        return p.svg;
      })
      .join('\n');
  };

  const leftCard = `<g>
    ${cardFrame(x, y, halfW, h, '05A · CommandDialog (⌘K / Picker), Menus & Drill-In Push', '90–220ms', theme, hlp)}

    <!-- Modal Enter & Drill-in -->
    <rect x="${mx}" y="${y + 58}" width="306" height="174" rx="10" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${tx(mx + 14, y + 79, '1. ⌘K / Picker Enter', { size: 12, weight: 600, fill: theme.text })}
    ${pillRight(mx + 306 - 12, y + 64, '120ms overlay', { h: 21, px: 8, bg: theme.accentBg, textColor: theme.accent, size: 11, font: MONO }).svg}
    <rect x="${mx + 22}" y="${y + 96}" width="262" height="118" rx="9" fill="${theme.popover}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}"/>
    ${icon(mx + 34, y + 109, 13, theme.textMuted, IC.search)}
    ${tx(mx + 52, y + 119.5, 'Search projects or paths…', { size: 11.5, fill: theme.textMuted })}
    <line x1="${mx + 22}" y1="${y + 132}" x2="${mx + 284}" y2="${y + 132}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    <rect x="${mx + 30}" y="${y + 140}" width="246" height="28" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
    ${renderMonogramBadge(mx + 38, y + 145, 'BA', theme.badgeTones[0], hlp)}
    ${tx(mx + 63, y + 158, 'chovy-ai/batonai', { size: 11.5, weight: 500, fill: theme.text })}
    ${icon(mx + 256, y + 147, 13, theme.accent, IC.check)}
    ${tx(mx + 38, y + 186, 'scale(0.98) Y(-6px) → 1 / 0', { size: 11, fill: theme.accent, font: MONO })}
    ${tx(mx + 38, y + 203, 'Command scrim fade (100ms)', { size: 11, fill: theme.textMuted, font: MONO })}

    ${stepArrow(mx + 314, y + 146, 'Drill', theme, hlp)}

    <rect x="${mx + 346}" y="${y + 58}" width="${mw - 346}" height="174" rx="10" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${tx(mx + 360, y + 79, '2. Sub-View Push', { size: 12, weight: 600, fill: theme.text })}
    ${pillRight(mx + mw - 12, y + 64, '160ms panel', { h: 21, px: 8, bg: theme.accentBg, textColor: theme.accent, size: 11, font: MONO }).svg}
    <rect x="${mx + 364}" y="${y + 96}" width="${mw - 382}" height="118" rx="9" fill="${theme.popover}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}"/>
    ${icon(mx + 374, y + 109, 13, theme.textMuted, IC.chevLeft)}
    ${tx(mx + 392, y + 119.5, 'Choose branch / folder', { size: 11.5, weight: 500, fill: theme.text })}
    <line x1="${mx + 364}" y1="${y + 132}" x2="${mx + mw - 18}" y2="${y + 132}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${tx(mx + 378, y + 156, 'Forward: X(+16px → 0)', { size: 11, fill: theme.accent, font: MONO })}
    ${tx(mx + 378, y + 176, 'Back: X(-16px → 0)', { size: 11, fill: theme.textSecondary, font: MONO })}
    ${tx(mx + 378, y + 196, 'Zero jump · height interpolates', { size: 11, fill: theme.textMuted })}

    <!-- 3. Popovers, Menus, Modals & Settings -->
    <rect x="${mx}" y="${y + 246}" width="${mw}" height="112" rx="10" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${tx(mx + 14, y + 268, '3. Popovers, Menus, Modals & Settings', { size: 12.5, weight: 600, fill: theme.text })}
    ${buildPillRow(row1Specs, mx + 14, y + 282)}
    ${buildPillRow(row2Specs, mx + 14, y + 316)}

    ${tx(mx, y + 384, '• Active row highlight in ⌘K & menus updates instantaneously on ArrowUp/Down (0ms)', { size: 12, fill: theme.textSecondary })}
    ${tx(mx, y + 408, '• Exit animations are always 20–30% faster than enter (90ms vs 120ms) for snappy feel', { size: 12, fill: theme.textSecondary })}
  </g>`;

  const pages = [
    [
      'Desktop Shell',
      'Tabs, Rail, PanelLeft/Right, Toast',
      '90–220ms',
      'Duotone fade · toast · sidebar glide',
    ],
    [
      'Conversations',
      'Archived ↑, Composer, Attach/Approve',
      '120–220ms',
      'Bottom-up drawer · cards & accordions',
    ],
    ['Task Board', 'Peek, Create Modal, Drag, @Reply', '90–220ms', 'Pure L–R · 220ms Manual↔Agent'],
    [
      'Agents / Skills',
      '3-Step Wizard, Detail Inspector',
      '140–220ms',
      'Wizard step push · ready checkmark',
    ],
    [
      'Inbox & Search',
      'Unread fade, Filter pills, ⌘K Drill',
      '100–160ms',
      '120ms overlay · 160ms sub-view push',
    ],
    [
      'Settings Modal',
      'Category tabs, Switches, Theme',
      '0–140ms',
      '140ms thumb · 0ms atomic theme swap',
    ],
  ];

  const rowsSvg = pages
    .map(([page, scope, dur, detail], i) => {
      const ry = y + 90 + i * 50;
      return `
        <rect x="${rX + 18}" y="${ry - 15}" width="${halfW - 36}" height="42" rx="8" fill="${i % 2 === 0 ? theme.sidebar : theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="0.7"/>
        ${tx(rX + 28, ry + 10, page, { size: 12.5, weight: 600, fill: theme.text })}
        ${tx(rX + 136, ry + 10, scope, { size: 11.5, fill: theme.textSecondary })}
        ${pill(rX + 366, ry - 5, dur, { h: 22, px: 8, bg: theme.accentBg, textColor: theme.accent, size: 11, font: MONO }).svg}
        ${tx(rX + 454, ry + 10, detail, { size: 11.5, fill: theme.textMuted })}`;
    })
    .join('\n');

  const rightCard = `<g>
    ${cardFrame(rX, y, halfW, h, '05B · Full-App Page Motion Inventory (All 6 Surfaces)', 'Mac 14" & 27"', theme, hlp)}
    ${tx(rX + 28, y + 64, 'Page / Surface', { size: 11, weight: 600, fill: theme.textMuted, font: MONO })}
    ${tx(rX + 136, y + 64, 'Animated Interactions', { size: 11, weight: 600, fill: theme.textMuted, font: MONO })}
    ${tx(rX + 366, y + 64, 'Timing', { size: 11, weight: 600, fill: theme.accent, font: MONO })}
    ${tx(rX + 454, y + 64, 'Signature Behavior', { size: 11, weight: 600, fill: theme.textMuted, font: MONO })}
    ${rowsSvg}
    ${tx(rX + 18, y + 408, 'Tiers: 90–120ms micro · 120ms overlay · 160–220ms panel · identical contract on 14" & 27".', { size: 11.5, fill: theme.textMuted })}
  </g>`;

  return { height: h, svg: `${leftCard}${rightCard}` };
}
