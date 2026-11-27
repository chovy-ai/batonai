import { batonIcon, ph } from './baton-icons-svg.mjs';

const V26_ICONS = {
  chatActive: ph('ChatCircle', { weight: 'duotone' }),
  search: ph('MagnifyingGlass'),
  inbox: ph('Tray'),
  tasks: batonIcon('SquareKanban'),
  agents: ph('Robot'),
  skills: batonIcon('BookOpen'),
  settings: ph('GearSix'),
  panelLeftClose: batonIcon('PanelLeft'),
  panelRightOpen: batonIcon('PanelRight'),
  chevLeft: ph('CaretLeft'),
  chevRight: ph('CaretRight'),
  chevDown: ph('CaretDown'),
  chevUp: ph('CaretUp'),
  plus: ph('Plus'),
  at: ph('At'),
  x: ph('X'),
  ellipsis: ph('DotsThree'),
  folder: ph('Folder'),
  folderOpen: ph('FolderOpen'),
  gitDiff: ph('GitDiff'),
  gitPr: ph('GitPullRequest'),
  eye: ph('Eye'),
  copy: ph('Copy'),
  grip: ph('DotsSixVertical'),
  arrowUp: ph('ArrowUp'),
  gitFork: ph('GitFork'),
  pencil: ph('PencilSimple'),
  stop: ph('Stop', { weight: 'fill' }),
  loaderCircle: batonIcon('LoaderCircle'),
  play: ph('Play'),
  check: ph('Check'),
  wrench: ph('Wrench'),
  warnTri: batonIcon('TriangleAlert'),
};

function v26Palette(theme) {
  const isDark = theme.slug === 'dark';
  return {
    isDark,
    bubbleBg: isDark ? '#1a1f2a' : '#f3f6f9',
    pillBg: isDark ? '#202632' : '#eef1f5',
    pillText: isDark ? '#aeb7c4' : '#576270',
    accentBg: isDark ? '#132030' : '#edf7fe',
    accentText: isDark ? '#7dd3fc' : '#0369a1',
    diffAdd: isDark ? '#6ee7b7' : '#15803d',
    diffDel: isDark ? '#fda4af' : '#c81e1e',
    warnBg: isDark ? '#332412' : '#fef3c7',
    warnText: isDark ? '#fbbf24' : '#b45309',
  };
}

function renderMonogram(x, y, label, tone, helpers) {
  const { text, MONO } = helpers;
  return `<g>
    <rect x="${x}" y="${y}" width="20" height="20" rx="5" fill="${tone.fill}"/>
    ${text(x + 10, y + 13.5, label, { fill: tone.text, size: 10, weight: 700, font: MONO, anchor: 'middle' })}
  </g>`;
}

function renderArchivedBadge(x, y, letters, tone, theme, helpers, opts = {}) {
  const { text, MONO } = helpers;
  const isDark = theme.slug === 'dark';
  const hovered = opts.hovered === true;
  if (!letters) {
    return `<rect x="${x + 0.5}" y="${y + 0.5}" width="17" height="17" rx="4.5" fill="none" stroke="${theme.textMuted}" stroke-opacity="${hovered ? '0.82' : '0.45'}" stroke-width="1" stroke-dasharray="2.5 2"/>`;
  }
  const fill = hovered ? tone.fill : isDark ? '#202531' : '#edf0f4';
  const ink = hovered ? tone.text : isDark ? '#6d7686' : '#94a3b8';
  return `<g>
    <rect x="${x}" y="${y}" width="18" height="18" rx="4.5" fill="${fill}"/>
    ${text(x + 9, y + 12.4, letters, { fill: ink, size: 10, weight: 700, font: MONO, anchor: 'middle' })}
  </g>`;
}

function renderArchivedRow(x, y, w, item, theme, helpers) {
  const { text, MONO } = helpers;
  const isDark = theme.slug === 'dark';
  const hovered = item.hovered === true;
  const hoverBg = isDark ? '#1f2533' : '#f3f5f8';
  const bg = hovered
    ? `<rect x="${x}" y="${y}" width="${w}" height="32" rx="7" fill="${hoverBg}"/>`
    : '';
  const titleFill = hovered ? theme.text : theme.textMuted;
  const titleWeight = hovered ? 500 : 400;
  const titleOp = hovered ? '1' : '0.84';
  const timeOp = hovered ? '0.92' : '0.72';
  return `<g>
    ${bg}
    ${renderArchivedBadge(x + 8, y + 7, item.badge, item.tone, theme, helpers, { hovered })}
    ${text(x + 34, y + 20.5, item.title, { fill: titleFill, size: 13, weight: titleWeight, opacity: titleOp })}
    ${text(x + w - 8, y + 20.5, item.time, { fill: theme.textMuted, size: 12, font: MONO, anchor: 'end', opacity: timeOp })}
  </g>`;
}

function renderResourceOverviewCard(x, y, w, theme, helpers, opts = {}) {
  const { text, icon, MONO, renderPanelSurface } = helpers;
  const p = v26Palette(theme);
  const {
    workspace = 'new-multica',
    monogram = 'NM',
    tone = theme.badgeTones[0],
    additions = 124,
    deletions = 75,
    prMeta = '#64',
    prOpen = true,
    filesMeta = 'workspace',
    previewMeta = 'localhost:5173',
    hoverRow = 'changes',
  } = opts;

  const compact = w < 230;
  const h = 216;
  const rowX = x + 6;
  const rowW = w - 12;
  const hasDiff = additions > 0 || deletions > 0;
  const labelSize = compact ? 13 : 13.5;
  const metaSize = compact ? 11.5 : 12;

  const prTextW = prMeta.length * metaSize * 0.602;
  const prDotCx = Number((rowX + rowW - 22 - prTextW - 9.2).toFixed(1));
  const prMetaSvg = prOpen
    ? `<circle cx="${prDotCx}" cy="${y + 114}" r="3.2" fill="${p.diffAdd}"/>
       ${text(rowX + rowW - 22, y + 118.5, prMeta, { fill: p.diffAdd, size: metaSize, weight: 500, font: MONO, anchor: 'end' })}`
    : text(rowX + rowW - 22, y + 118.5, prMeta, {
        fill: theme.textMuted,
        size: metaSize,
        anchor: 'end',
        opacity: '0.82',
      });

  const addOffset = compact ? 50 : 54;
  const rows = [
    {
      id: 'changes',
      y: y + 58,
      ic: V26_ICONS.gitDiff,
      label: 'Changes',
      metaSvg: hasDiff
        ? `${text(rowX + rowW - addOffset, y + 80.5, `+${additions}`, { fill: p.diffAdd, size: metaSize, weight: 500, font: MONO, anchor: 'end' })}
           ${text(rowX + rowW - 22, y + 80.5, `-${deletions}`, { fill: p.diffDel, size: metaSize, weight: 500, font: MONO, anchor: 'end' })}`
        : text(rowX + rowW - 22, y + 80.5, 'None', {
            fill: theme.textMuted,
            size: metaSize,
            anchor: 'end',
            opacity: '0.82',
          }),
    },
    {
      id: 'pr',
      y: y + 96,
      ic: V26_ICONS.gitPr,
      label: 'Pull Requests',
      metaSvg: prMetaSvg,
    },
    {
      id: 'files',
      y: y + 134,
      ic: V26_ICONS.folder,
      label: 'Files',
      metaSvg: text(rowX + rowW - 22, y + 156.5, filesMeta, {
        fill: theme.textMuted,
        size: metaSize,
        anchor: 'end',
      }),
    },
    {
      id: 'preview',
      y: y + 172,
      ic: V26_ICONS.eye,
      label: 'Preview',
      metaSvg: text(rowX + rowW - 22, y + 194.5, previewMeta, {
        fill: previewMeta === 'Open' ? theme.textMuted : p.accentText,
        size: metaSize,
        font: previewMeta === 'Open' ? undefined : MONO,
        anchor: 'end',
        opacity: previewMeta === 'Open' ? '0.82' : '1',
      }),
    },
  ];

  const rowsSvg = rows
    .map((r) => {
      const hoverBg =
        hoverRow === r.id
          ? `<rect x="${rowX}" y="${r.y}" width="${rowW}" height="34" rx="7" fill="${theme.hover}" fill-opacity="${theme.hoverOp}"/>`
          : '';
      return `<g>
        ${hoverBg}
        ${icon(rowX + 8, r.y + 9, 16, hoverRow === r.id ? theme.text : theme.textMuted, r.ic, 1.75)}
        ${text(rowX + 30, r.y + 22, r.label, { fill: theme.text, size: labelSize, weight: 500 })}
        ${r.metaSvg}
        ${icon(rowX + rowW - 18, r.y + 11, 12, theme.textMuted, V26_ICONS.chevRight, 2, hoverRow === r.id ? 0.9 : 0.58)}
      </g>`;
    })
    .join('\n');

  return `<g id="v26_右上角资源概览浮框_${theme.slug}_${hoverRow || 'idle'}">
    ${renderPanelSurface(x, y, w, h, 12, theme, 'sm')}
    <g>
      ${renderMonogram(rowX + 6, y + 14, monogram, tone, helpers)}
      ${text(rowX + 32, y + 29, workspace, { fill: theme.text, size: 13.5, weight: 600 })}
      ${icon(rowX + rowW - 22, y + 16, 16, theme.textMuted, V26_ICONS.folderOpen, 1.75)}
    </g>
    <line x1="${x + 10}" y1="${y + 48}" x2="${x + w - 10}" y2="${y + 48}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${rowsSvg}
  </g>`;
}

function renderInlineQueuedBubble(rightX, y, w, theme, helpers, opts = {}) {
  const { text, icon, MONO } = helpers;
  const p = v26Palette(theme);
  const {
    mode = 'default',
    body = 'Run typecheck and unit tests after editing',
    height = 42,
    timestamp = '13:29',
  } = opts;
  const bx = rightX - w;
  const isEditing = mode === 'editing';
  const fill = isEditing ? p.accentBg : p.bubbleBg;
  const fillOp = isEditing ? (p.isDark ? '0.38' : '0.42') : p.isDark ? '0.62' : '0.52';
  const stroke = isEditing ? p.accentText : theme.borderControl;
  const strokeOp = isEditing ? (p.isDark ? '0.84' : '0.72') : p.isDark ? '0.28' : '0.26';
  const strokeW = isEditing ? '1.2' : '1';
  const footY = y + height + 16;

  const gripSvg = !isEditing
    ? icon(bx - 18, y + height / 2 - 7, 14, theme.textMuted, V26_ICONS.grip, 1.75, 0.72)
    : '';

  const footerSvg = isEditing
    ? `
      ${text(rightX - 190, footY, timestamp, { fill: theme.textMuted, size: 11.5, font: MONO, anchor: 'end', opacity: '0.82' })}
      ${text(rightX - 50, footY, 'Editing in the composer', { fill: theme.text, size: 11.5, weight: 500, anchor: 'end' })}
      ${text(rightX, footY, 'Cancel', { fill: theme.text, size: 11.5, weight: 500, anchor: 'end' })}
    `
    : `
      ${icon(rightX - 156, footY - 10, 12, theme.textMuted, V26_ICONS.arrowUp, 1.9)}
      ${text(rightX - 141, footY, 'Send now', { fill: theme.textMuted, size: 11.5 })}
      ${icon(rightX - 74, footY - 10.5, 13, theme.textMuted, V26_ICONS.pencil, 1.8)}
      ${icon(rightX - 46, footY - 10.5, 13, theme.textMuted, V26_ICONS.x, 1.85)}
      ${icon(rightX - 18, footY - 10.5, 13, theme.textMuted, V26_ICONS.ellipsis, 1.85)}
    `;

  return `<g id="v26_行内排队气泡_${mode}_${theme.slug}">
    ${gripSvg}
    <rect x="${bx}" y="${y}" width="${w}" height="${height}" rx="12" fill="${fill}" fill-opacity="${fillOp}" stroke="${stroke}" stroke-opacity="${strokeOp}" stroke-width="${strokeW}" stroke-dasharray="4.5 3.5"/>
    ${text(bx + 14, y + height / 2 + 4.5, body, { fill: theme.text, size: 13.5 })}
    ${footerSvg}
  </g>`;
}

function renderCollapsedComposer(x, y, w, theme, helpers, opts = {}) {
  const { text, icon, claudeBrandIcon, renderQuotaRing, renderSingleLayerComposerRect } = helpers;
  const p = v26Palette(theme);
  const editing = opts.editing === true;
  const h = 112;
  const sendCx = x + w - 23;
  const actionW = editing ? 66 : 62;
  const actionX = sendCx - 15 - 8 - actionW;
  const ringX = actionX - 8 - 14;

  const editorLine = editing
    ? `
      <rect x="${x + 14}" y="${y + 13}" width="66" height="20" rx="5" fill="${p.accentBg}"/>
      ${text(x + 47, y + 26.5, 'Editing #2', { fill: p.accentText, size: 11, weight: 600, anchor: 'middle' })}
      ${text(x + 88, y + 27, 'Summarize UI token updates into design.md', { fill: theme.text, size: 13.5 })}
      <line x1="${x + 368}" y1="${y + 15}" x2="${x + 368}" y2="${y + 31}" stroke="${theme.text}" stroke-width="1.4"/>
    `
    : text(x + 16, y + 30, 'Continue conversation, @ to mention, / for commands', {
        fill: theme.textMuted,
        size: 14,
        opacity: '0.78',
      });

  const secondaryAction = editing
    ? `
      <rect x="${actionX}" y="${y + 66}" width="${actionW}" height="28" rx="14" fill="${theme.actionFill}"/>
      ${text(actionX + actionW / 2, y + 84, 'Save ↵', { fill: theme.actionText, size: 12, weight: 600, anchor: 'middle' })}
    `
    : `<g opacity="0.45">
      <rect x="${actionX}" y="${y + 66}" width="${actionW}" height="28" rx="14" fill="${theme.selection}" fill-opacity="${theme.selectionOp}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.75"/>
      ${text(actionX + actionW / 2, y + 84, 'Queue', { fill: theme.text, size: 12.5, weight: 500, anchor: 'middle' })}
    </g>`;

  return `<g id="v26_发送后单层输入框_${theme.slug}">
    ${renderSingleLayerComposerRect(x, y, w, h, 15, theme)}
    ${editorLine}

    ${icon(x + 14, y + 72, 16, theme.textMuted, V26_ICONS.plus, 1.85)}
    ${icon(x + 40, y + 72, 16, theme.textMuted, V26_ICONS.at, 1.8)}
    <rect x="${x + 66}" y="${y + 65}" width="208" height="30" rx="8" fill="${theme.selection}" fill-opacity="${theme.selectionSoftOp}"/>
    ${claudeBrandIcon(x + 75, y + 72, 16, theme.claude, 1)}
    ${text(x + 97, y + 84.5, 'Claude Sonnet 4.6', { fill: theme.text, size: 13.5, weight: 500 })}
    ${text(x + 231, y + 84.5, 'High', { fill: theme.textMuted, size: 13 })}

    ${renderQuotaRing(ringX, y + 80, 0.34, theme, { r: 7.9, strokeW: 2.2, hitR: 14 })}
    ${secondaryAction}
    <circle cx="${sendCx}" cy="${y + 80}" r="15" fill="${theme.actionFill}"/>
    <rect x="${sendCx - 5}" y="${y + 75}" width="10" height="10" rx="2" fill="${theme.actionText}"/>
  </g>`;
}

function renderFullActiveWindow(yOff, theme, helpers) {
  const {
    text,
    icon,
    claudeBrandIcon,
    openaiBrandIcon,
    MONO,
    renderMergedTabFill,
    renderMergedSheetOutline,
  } = helpers;
  const p = v26Palette(theme);
  const W = 1440;
  const H = 900;
  const topH = 40;
  const railW = 48;
  const pad = 6;
  const sheetX = railW;
  const sheetY = topH;
  const sheetW = W - railW - pad;
  const sheetH = H - topH - pad;
  const sideW = 276;
  const mainX = sheetX + sideW;
  const mainW = sheetW - sideW;
  const headerH = 44;
  const bodyY = sheetY + headerH;
  const activeTabX = 174;
  const activeTabY = 5;
  const activeTabW = 214;

  // 48 rail + 276 sidebar + 830 center (centered 740px col) + 280 right rail + 6 pad = 1440
  const rightRailW = 280;
  const streamW = mainW - rightRailW;
  const streamColW = 740;
  const streamColX = mainX + Math.round((streamW - streamColW) / 2);
  const composerX = streamColX;
  const composerW = streamColW;
  const rightRailX = mainX + streamW;
  const cardX = rightRailX + 12;
  const cardW = rightRailW - 24;

  const clipId = `clip-v26-active-window-${theme.slug}`;

  const railIcons = [
    { ic: V26_ICONS.chatActive, active: true },
    { ic: V26_ICONS.search, active: false },
    { ic: V26_ICONS.inbox, active: false },
    { ic: V26_ICONS.tasks, active: false },
    { ic: V26_ICONS.agents, active: false },
    { ic: V26_ICONS.skills, active: false },
  ]
    .map((item, idx) => {
      const iy = topH + 10 + idx * 44;
      const bar = item.active
        ? `<rect x="2" y="${iy + 8}" width="2.5" height="20" rx="1.25" fill="${theme.text}"/>`
        : '';
      const bg = item.active
        ? `<rect x="6" y="${iy}" width="36" height="36" rx="8" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
        : '';
      return `${bar}${bg}${icon(14, iy + 8, 20, item.active ? theme.text : theme.textMuted, item.ic, 1.75)}`;
    })
    .join('\n');

  const sessions = [
    {
      badge: 'NM',
      tone: theme.badgeTones[0],
      project: 'new-multica',
      title: 'Align workspace & queue',
      cwd: '~/Desktop/new-multica',
      provider: 'claude',
      selected: true,
      running: true,
      meta: 'Running 4m',
      metaFill: p.accentText,
    },
    {
      badge: 'BA',
      tone: theme.badgeTones[1],
      project: 'batonai',
      title: 'Refactor composer quota ring',
      cwd: '~/Desktop/new-multica',
      provider: 'claude',
      selected: false,
      running: false,
      meta: '12m',
      metaFill: theme.textMuted,
    },
    {
      badge: 'CM',
      tone: theme.badgeTones[5],
      project: 'chovy-multica',
      title: 'Compare kanban card tokens',
      cwd: '~/Desktop/chovy-multica',
      provider: 'openai',
      selected: false,
      running: false,
      meta: '2h',
      metaFill: theme.textMuted,
    },
  ];

  const sessionsSvg = sessions
    .map((s, idx) => {
      const cy = sheetY + 90 + idx * 84;
      const bg = s.selected
        ? `<rect x="${sheetX + 6}" y="${cy}" width="${sideW - 12}" height="78" rx="8" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
        : '';
      const prov =
        s.provider === 'claude'
          ? claudeBrandIcon(mainX - 30, cy + 52, 16, theme.claude, 0.94)
          : openaiBrandIcon(mainX - 30, cy + 52, 16, theme.openai, 0.78);
      const statusMeta = s.running
        ? `${icon(mainX - 101, cy + 12, 14, s.metaFill, V26_ICONS.loaderCircle, 2)}
           ${text(mainX - 14, cy + 23, s.meta, { fill: s.metaFill, size: 11.5, weight: 500, anchor: 'end' })}`
        : text(mainX - 14, cy + 23, s.meta, {
            fill: s.metaFill,
            size: 11.5,
            font: MONO,
            anchor: 'end',
          });
      return `<g>
        ${bg}
        ${renderMonogram(sheetX + 14, cy + 9, s.badge, s.tone, helpers)}
        ${text(sheetX + 40, cy + 23, s.project, { fill: theme.textMuted, size: 12, weight: 500 })}
        ${statusMeta}
        ${text(sheetX + 14, cy + 45.5, s.title, { fill: theme.text, size: 13.5, weight: 500 })}
        ${text(sheetX + 14, cy + 65, s.cwd, { fill: theme.textMuted, size: 12, font: MONO, opacity: '0.84' })}
        ${prov}
      </g>`;
    })
    .join('\n');

  const archivedDockH = 40;
  const archivedDockY = sheetY + sheetH - archivedDockH;

  const composerY = sheetY + sheetH - 130;
  const queued1Y = composerY - 178;
  const queued2Y = composerY - 96;

  return {
    clipDef: `<clipPath id="${clipId}"><rect x="${sheetX}" y="${sheetY}" width="${sheetW}" height="${sheetH}" rx="10"/></clipPath>`,
    height: H,
    body: `<g id="v26_完整对话页_${theme.slug}" transform="translate(0 ${yOff})">
      <rect x="0" y="0" width="${W}" height="${H}" rx="12" fill="${theme.shell}"/>

      <circle cx="20" cy="20" r="6" fill="#ff5f57"/>
      <circle cx="40" cy="20" r="6" fill="#febc2e"/>
      <circle cx="60" cy="20" r="6" fill="#28c840"/>
      ${icon(84, 12, 16, theme.textMuted, V26_ICONS.panelLeftClose, 1.75)}
      ${icon(114, 12, 16, theme.textMuted, V26_ICONS.chevLeft, 1.8)}
      ${icon(142, 12, 16, theme.textMuted, V26_ICONS.chevRight, 1.8, 0.4)}
      ${renderMergedTabFill(activeTabX, activeTabY, activeTabW, sheetY, theme.canvas, { topRadius: 8, flareRadius: 9 })}
      ${icon(activeTabX + 11, activeTabY + 10, 15, theme.text, V26_ICONS.chatActive, 1.75)}
      ${text(activeTabX + 32, activeTabY + 22, 'Align workspace…', { fill: theme.text, size: 13, weight: 500 })}
      ${icon(activeTabX + activeTabW - 22, activeTabY + 11.5, 12, theme.textMuted, V26_ICONS.x, 2, 0.8)}
      ${icon(408, 12.5, 15, theme.textMuted, V26_ICONS.agents, 2, 0.75)}
      ${text(430, 25, 'Agents', { fill: theme.textMuted, size: 13 })}
      ${icon(492, 12, 16, theme.textMuted, V26_ICONS.plus, 1.8)}

      ${railIcons}
      ${icon(15, H - 34, 18, theme.textMuted, V26_ICONS.settings, 1.75)}

      <g clip-path="url(#${clipId})">
        <rect x="${sheetX}" y="${sheetY}" width="${sheetW}" height="${sheetH}" rx="10" fill="${theme.canvas}"/>

        <rect x="${sheetX}" y="${sheetY}" width="${sideW}" height="${sheetH}" fill="${theme.canvas}"/>
        <line x1="${mainX}" y1="${sheetY}" x2="${mainX}" y2="${sheetY + sheetH}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
        ${text(sheetX + 14, sheetY + 27, 'Conversations', { fill: theme.text, size: 15, weight: 600 })}
        ${icon(mainX - 28, sheetY + 14, 16, theme.textMuted, V26_ICONS.ellipsis, 1.8)}
        <rect x="${sheetX + 10}" y="${sheetY + 50}" width="${sideW - 20}" height="32" rx="7" fill="${theme.slug === 'dark' ? theme.popover : theme.secondary}"/>
        ${icon(sheetX + 19, sheetY + 58, 16, theme.textMuted, V26_ICONS.plus, 1.8)}
        ${text(sheetX + 41, sheetY + 71, 'New conversation', { fill: theme.text, size: 14, weight: 500 })}
        ${text(mainX - 18, sheetY + 70.5, '⌘ N', { fill: theme.textMuted, size: 12, font: MONO, anchor: 'end', opacity: '0.8' })}
        ${sessionsSvg}

        ${text(sheetX + 16, archivedDockY - 18, 'In progress', { fill: theme.textMuted, size: 12, weight: 500 })}
        ${icon(mainX - 28, archivedDockY - 29, 14, theme.textMuted, V26_ICONS.chevRight, 1.8)}

        <g id="侧栏_已归档底置折叠栏_${theme.slug}">
          <line x1="${sheetX}" y1="${archivedDockY}" x2="${mainX}" y2="${archivedDockY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
          ${text(sheetX + 16, archivedDockY + 24.5, 'Archived', { fill: theme.textMuted, size: 12.5, weight: 500 })}
          ${text(mainX - 36, archivedDockY + 24.5, '136', { fill: theme.textMuted, size: 11.5, font: MONO, anchor: 'end', opacity: '0.72' })}
          ${icon(mainX - 28, archivedDockY + 13, 14, theme.textMuted, V26_ICONS.chevUp, 1.8, 0.72)}
        </g>

        <rect x="${mainX}" y="${sheetY}" width="${mainW}" height="${headerH}" fill="${theme.canvas}"/>
        <line x1="${mainX}" y1="${bodyY}" x2="${mainX + mainW}" y2="${bodyY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
        ${renderMonogram(mainX + 16, sheetY + 12, 'NM', theme.badgeTones[0], helpers)}
        ${text(mainX + 44, sheetY + 27, 'new-multica', { fill: theme.textMuted, size: 14, weight: 400 })}
        ${text(mainX + 132, sheetY + 27, '/', { fill: theme.textMuted, size: 14, opacity: '0.45' })}
        ${text(mainX + 146, sheetY + 27, 'Align workspace & queue', { fill: theme.text, size: 14, weight: 500 })}
        ${icon(mainX + mainW - 60, sheetY + 14, 16, theme.textMuted, V26_ICONS.ellipsis, 1.8)}
        ${icon(mainX + mainW - 30, sheetY + 14, 16, theme.textMuted, V26_ICONS.panelRightOpen, 1.75)}

        <g id="对话流主列">
          <rect x="${streamColX + streamColW - 396}" y="${bodyY + 28}" width="396" height="46" rx="12" fill="${p.bubbleBg}"/>
          ${text(streamColX + streamColW - 378, bodyY + 56, 'Make the right resource card occupy its own space.', { fill: theme.text, size: 14 })}

          ${text(streamColX, bodyY + 110, 'Done — the resource overview card now lives in a dedicated 280px right column, so the', { fill: theme.text, size: 14.5 })}
          ${text(streamColX, bodyY + 133, 'conversation turns, user bubbles, inline queued bubbles, and composer share one 740px', { fill: theme.text, size: 14.5 })}
          ${text(streamColX, bodyY + 156, 'column with zero overlap. Clicking Changes, Files, or Preview expands the full inspector.', { fill: theme.text, size: 14.5 })}
          ${icon(streamColX, bodyY + 174, 14, theme.textMuted, V26_ICONS.copy, 1.75, 0.78)}
          ${text(streamColX + 22, bodyY + 185, '2m ago', { fill: theme.textMuted, size: 12, font: MONO, opacity: '0.8' })}

          <line x1="${streamColX}" y1="${bodyY + 210}" x2="${streamColX + streamColW}" y2="${bodyY + 210}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

          <rect x="${streamColX + streamColW - 356}" y="${bodyY + 232}" width="356" height="46" rx="12" fill="${p.bubbleBg}"/>
          ${text(streamColX + streamColW - 338, bodyY + 260, 'Also polish the inline queued bubble states.', { fill: theme.text, size: 14 })}

          ${icon(streamColX, bodyY + 306, 15, theme.textMuted, V26_ICONS.wrench, 1.75)}
          ${text(streamColX + 22, bodyY + 318, 'Updated 3 files · conversation-queue.tsx', { fill: theme.textMuted, size: 12.5 })}
          ${icon(streamColX + 278, bodyY + 306.5, 14, theme.textMuted, V26_ICONS.chevRight, 1.8, 0.72)}

          ${icon(streamColX, bodyY + 343, 14, p.accentText, V26_ICONS.loaderCircle, 2)}
          ${text(streamColX + 22, bodyY + 354.5, 'Refining stream-bottom queued bubbles & in-place edit…', { fill: theme.textMuted, size: 13 })}

          ${renderInlineQueuedBubble(streamColX + streamColW, queued1Y, 444, theme, helpers, {
            mode: 'default',
            body: 'Run typecheck and unit tests after editing',
          })}
          ${renderInlineQueuedBubble(streamColX + streamColW, queued2Y, 444, theme, helpers, {
            mode: 'editing',
            body: 'Summarize UI token updates into design.md',
            timestamp: '13:29',
          })}
          ${renderCollapsedComposer(composerX, composerY, composerW, theme, helpers, { editing: true })}
        </g>

        <g id="右侧资源占位栏_280px">
          ${renderResourceOverviewCard(cardX, bodyY + 20, cardW, theme, helpers, {
            workspace: 'new-multica',
            monogram: 'NM',
            tone: theme.badgeTones[0],
            additions: 124,
            deletions: 75,
            prMeta: '#64 · Open',
            prOpen: true,
            filesMeta: 'workspace',
            previewMeta: 'localhost:5173',
            hoverRow: 'changes',
          })}
        </g>
      </g>

      ${renderMergedSheetOutline(sheetX, sheetY, sheetW, sheetH, 10, activeTabX, activeTabY, activeTabW, theme, { topRadius: 8, flareRadius: 9 })}
    </g>`,
  };
}

function renderSpecStrip(yOff, theme, helpers) {
  const { text, icon, MONO } = helpers;
  const p = v26Palette(theme);
  const cardW = 464;
  const gap = 24;
  const cardH = 414;

  const c1x = 0;
  const c1 = `<g id="v26_规范01_页头与响应式规则_${theme.slug}">
    <rect x="${c1x}" y="0" width="${cardW}" height="${cardH}" rx="12" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
    ${text(c1x + 18, 27, '01 · Breadcrumb & Mac 14" / 27" responsive rails', { fill: theme.text, size: 14, weight: 600 })}
    <line x1="${c1x}" y1="42" x2="${c1x + cardW}" y2="42" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

    ${text(c1x + 18, 66, 'Default · directory / conversation title (44px flush)', { fill: theme.textMuted, size: 12 })}
    <rect x="${c1x + 18}" y="76" width="${cardW - 36}" height="44" rx="8" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${renderMonogram(c1x + 28, 88, 'NM', theme.badgeTones[0], helpers)}
    ${text(c1x + 56, 102.5, 'new-multica', { fill: theme.textMuted, size: 14 })}
    ${text(c1x + 144, 102.5, '/', { fill: theme.textMuted, size: 14, opacity: '0.45' })}
    ${text(c1x + 158, 102.5, 'Start Application', { fill: theme.text, size: 14, weight: 500 })}
    ${icon(c1x + cardW - 68, 90, 16, theme.textMuted, V26_ICONS.ellipsis, 1.8)}
    ${icon(c1x + cardW - 40, 90, 16, theme.textMuted, V26_ICONS.panelRightOpen, 1.75)}

    <rect x="${c1x + 54}" y="126" width="166" height="24" rx="6" fill="${theme.popover}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.7"/>
    ${text(c1x + 137, 142, '~/Desktop/new-multica', { fill: theme.text, size: 11.5, font: MONO, anchor: 'middle' })}

    ${text(c1x + 18, 174, '1440×900 Mac 14" & 2560×1440 27" wide-screen rails', { fill: theme.text, size: 12.5, weight: 600 })}
    <rect x="${c1x + 18}" y="186" width="${cardW - 36}" height="80" rx="8" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    <rect x="${c1x + 26}" y="194" width="280" height="36" rx="6" fill="${theme.canvas}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="1"/>
    ${text(c1x + 166, 210, 'Stream flex-1 · 830px pane', { fill: theme.text, size: 11.5, weight: 500, anchor: 'middle' })}
    ${text(c1x + 166, 224, '740px col (27": max 760–800px)', { fill: theme.textMuted, size: 11, font: MONO, anchor: 'middle' })}
    <rect x="${c1x + 26}" y="236" width="280" height="22" rx="5" fill="${theme.canvas}" stroke="${p.accentText}" stroke-opacity="0.45" stroke-width="1"/>
    ${text(c1x + 166, 251, 'Queue & composer · same centered col', { fill: theme.text, size: 11, weight: 500, font: MONO, anchor: 'middle' })}
    <rect x="${c1x + 312}" y="194" width="126" height="64" rx="6" fill="${p.accentBg}" stroke="${p.accentText}" stroke-opacity="0.35" stroke-width="1"/>
    ${text(c1x + 375, 222, 'Right rail', { fill: p.accentText, size: 12, weight: 600, anchor: 'middle' })}
    ${text(c1x + 375, 240, '280px (27": 340)', { fill: p.accentText, size: 11, font: MONO, anchor: 'middle' })}

    ${text(c1x + 18, 290, '• Mac 14" (1440×900): 48 + 276 + 830 (740 col) + 280 + 6', { fill: theme.textMuted, size: 12 })}
    ${text(c1x + 18, 314, '• 27" wide (2560×1440): reading col caps at 760–800px', { fill: theme.textMuted, size: 12 })}
    ${text(c1x + 18, 338, '• 27" wide right rail expands to 320–360px (inspector 480)', { fill: theme.textMuted, size: 12 })}
    ${text(c1x + 18, 362, '• Pane < 1100px: rail hides; access via 44px header toggle', { fill: theme.textMuted, size: 12 })}
    ${text(c1x + 18, 386, '• Inspector open: 280px rail swaps to 380px full panel', { fill: theme.textMuted, size: 12 })}
  </g>`;

  const c2x = cardW + gap;
  const c2 = `<g id="v26_规范02_资源浮框状态_${theme.slug}">
    <rect x="${c2x}" y="0" width="${cardW}" height="${cardH}" rx="12" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
    ${text(c2x + 18, 27, '02 · Resource overview card states', { fill: theme.text, size: 14, weight: 600 })}
    <line x1="${c2x}" y1="42" x2="${c2x + cardW}" y2="42" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

    ${text(c2x + 16, 66, 'With diff, PR & preview', { fill: theme.textMuted, size: 12 })}
    ${renderResourceOverviewCard(c2x + 12, 76, 214, theme, helpers, {
      workspace: 'new-multica',
      monogram: 'NM',
      tone: theme.badgeTones[0],
      additions: 124,
      deletions: 75,
      prMeta: '#64',
      prOpen: true,
      filesMeta: 'src/',
      previewMeta: ':5173',
      hoverRow: 'changes',
    })}

    ${text(c2x + 240, 66, 'Clean workspace', { fill: theme.textMuted, size: 12 })}
    ${renderResourceOverviewCard(c2x + 238, 76, 214, theme, helpers, {
      workspace: 'workspace',
      monogram: 'WO',
      tone: theme.badgeTones[4],
      additions: 0,
      deletions: 0,
      prMeta: 'Create',
      prOpen: false,
      filesMeta: 'workspace',
      previewMeta: 'Open',
      hoverRow: '',
    })}

    ${text(c2x + 18, 326, '• Hairline 0.5px stroke + shadow-panel-sm elevation', { fill: theme.textMuted, size: 12 })}
    ${text(c2x + 18, 352, '• 256px card · 34px rows · 13.5px labels · 16px icons', { fill: theme.textMuted, size: 12 })}
    ${text(c2x + 18, 378, '• Workspace header clicks straight into Files tab', { fill: theme.textMuted, size: 12 })}
  </g>`;

  const c3x = (cardW + gap) * 2;
  const c3RightX = c3x + cardW - 18;
  const c3 = `<g id="v26_规范03_流底排队气泡规范_${theme.slug}">
    <rect x="${c3x}" y="0" width="${cardW}" height="${cardH}" rx="12" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
    ${text(c3x + 18, 27, '03 · Stream-bottom queued messages (T3)', { fill: theme.text, size: 14, weight: 600 })}
    <line x1="${c3x}" y1="42" x2="${c3x + cardW}" y2="42" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

    ${text(c3x + 18, 64, 'Queued dashed bubble (drag grip · Send now · Edit · × · ⋯)', { fill: theme.textMuted, size: 12 })}
    ${renderInlineQueuedBubble(c3RightX, 74, 404, theme, helpers, {
      mode: 'default',
      body: 'Run typecheck & unit tests after editing',
      height: 38,
    })}

    ${text(c3x + 18, 158, 'In-place edit (keeps original node + subtle accent dashed ring)', { fill: p.accentText, size: 12 })}
    ${renderInlineQueuedBubble(c3RightX, 168, 404, theme, helpers, {
      mode: 'editing',
      body: 'Summarize UI token updates into design.md',
      height: 38,
      timestamp: '13:29',
    })}

    <rect x="${c3x + 18}" y="246" width="${cardW - 36}" height="34" rx="8" fill="${p.warnBg}" stroke="${p.warnText}" stroke-opacity="0.38" stroke-width="0.9"/>
    ${icon(c3x + 28, 256, 14, p.warnText, V26_ICONS.warnTri, 1.8)}
    ${text(c3x + 48, 267.5, 'Queue paused · Turn failed', { fill: p.warnText, size: 12, weight: 600 })}
    ${text(c3x + cardW - 28, 267.5, 'Resume', { fill: theme.text, size: 12, weight: 600, anchor: 'end' })}

    ${text(c3x + 18, 306, '• Lives at bottom of conversation stream (not a docked tray)', { fill: theme.textMuted, size: 12 })}
    ${text(c3x + 18, 330, '• Edit keeps original node in-place with accent dashed highlight', { fill: theme.textMuted, size: 12 })}
    ${text(c3x + 18, 354, '• Re-sending updates same slot; Cancel / Esc keeps original', { fill: theme.textMuted, size: 12 })}
    ${text(c3x + 18, 378, '• Drag grip to reorder · ⋯ menu holds Move ↑↓ & Send to side', { fill: theme.textMuted, size: 12 })}
  </g>`;

  const c4y = cardH + 24;
  const c4h = 264;
  const c4W = 1440;
  const specRows = [
    {
      badge: 'NM',
      tone: theme.badgeTones[0],
      title: 'Antigravity ACP…',
      time: '13m',
      hovered: false,
      tag: 'Default · Muted',
      tagAccent: false,
    },
    {
      badge: 'NM',
      tone: theme.badgeTones[0],
      title: 'GitHub core layer…',
      time: '42m',
      hovered: true,
      tag: 'Hover · Color',
      tagAccent: true,
    },
    {
      badge: null,
      tone: null,
      title: 'Inspect disk usage…',
      time: '22h',
      hovered: false,
      tag: 'No project',
      tagAccent: false,
    },
  ];
  const specRowsSvg = specRows
    .map((r, idx) => {
      const ry = 114 + idx * 34;
      const pillFill = r.tagAccent ? p.accentBg : p.pillBg;
      const pillInk = r.tagAccent ? p.accentText : p.pillText;
      return `
        ${renderArchivedRow(498, ry, 268, r, theme, helpers)}
        <line x1="774" y1="${ry + 16}" x2="788" y2="${ry + 16}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
        <rect x="790" y="${ry + 4}" width="122" height="24" rx="6" fill="${pillFill}"/>
        ${text(851, ry + 20, r.tag, { fill: pillInk, size: 11, weight: r.tagAccent ? 600 : 500, font: MONO, anchor: 'middle' })}
      `;
    })
    .join('\n');

  const c4 = `<g id="v26_规范04_已归档紧凑行状态_${theme.slug}" transform="translate(0 ${c4y})">
    <rect x="0" y="0" width="${c4W}" height="${c4h}" rx="12" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
    ${text(18, 27, '04 · Bottom-Docked Archived Drawer (collapsed at bottom → animates upward)', { fill: theme.text, size: 14, weight: 600 })}
    ${text(c4W - 18, 27, 'Bottom dock 40px · upward expand · 32px row · 18×18 badge · 13px title', { fill: theme.textMuted, size: 12, font: MONO, anchor: 'end' })}
    <line x1="0" y1="42" x2="${c4W}" y2="42" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

    ${text(18, 66, 'Default collapsed · pinned to sidebar bottom', { fill: theme.textMuted, size: 12 })}
    <rect x="18" y="78" width="434" height="40" rx="8" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(34, 102.5, 'Archived', { fill: theme.textMuted, size: 12.5, weight: 500 })}
    ${text(230, 102.5, '136', { fill: theme.textMuted, size: 11.5, font: MONO, anchor: 'end', opacity: '0.75' })}
    ${icon(238, 91, 14, theme.textMuted, V26_ICONS.chevUp, 1.8, 0.75)}
    <line x1="268" y1="86" x2="268" y2="110" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(438, 102, 'Clicks expand upward ↑', { fill: p.accentText, size: 11, weight: 600, font: MONO, anchor: 'end' })}

    ${text(18, 140, 'Density · Active 3-line (78px) vs Archived 1-line (32px)', { fill: theme.textMuted, size: 12 })}
    <rect x="18" y="150" width="434" height="46" rx="8" fill="${theme.selection}" fill-opacity="${theme.selectionOp}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${renderMonogram(28, 163, 'NM', theme.badgeTones[0], helpers)}
    ${text(56, 177, 'Align workspace & queue', { fill: theme.text, size: 13.5, weight: 500 })}
    ${text(438, 177, 'Active · 78px (3 lines)', { fill: theme.textMuted, size: 11, font: MONO, anchor: 'end', opacity: '0.82' })}

    <rect x="18" y="204" width="434" height="44" rx="8" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${renderArchivedRow(24, 210, 250, { badge: 'NM', tone: theme.badgeTones[0], title: 'Antigravity ACP…', time: '13m', hovered: false }, theme, helpers)}
    <line x1="284" y1="213" x2="284" y2="239" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(438, 230, '32px · 1 line (-59%)', { fill: p.accentText, size: 11, weight: 600, font: MONO, anchor: 'end' })}

    <line x1="472" y1="56" x2="472" y2="${c4h - 16}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(490, 66, 'Expanded · animates upward from bottom ↑', { fill: p.accentText, size: 12, weight: 500 })}
    <rect x="490" y="76" width="284" height="172" rx="9" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(504, 98, 'Archived', { fill: theme.textMuted, size: 12.5, weight: 500 })}
    ${text(744, 98, '136', { fill: theme.textMuted, size: 11.5, font: MONO, anchor: 'end', opacity: '0.75' })}
    ${icon(752, 87, 14, theme.textMuted, V26_ICONS.chevDown, 1.8, 0.75)}
    <line x1="490" y1="108" x2="774" y2="108" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${specRowsSvg}
    ${icon(506, 222, 14, theme.textMuted, V26_ICONS.chevDown, 1.8, 0.75)}
    ${text(528, 233.5, 'Show 25 more', { fill: theme.textMuted, size: 12.5, opacity: '0.84' })}

    <line x1="934" y1="56" x2="934" y2="${c4h - 16}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(956, 70, 'Visual & interaction rules', { fill: theme.text, size: 13, weight: 600 })}
    ${text(956, 98, '• Default collapsed: pinned to sidebar bottom ("Archived · 136 ^")', { fill: theme.textMuted, size: 12 })}
    ${text(956, 124, '• Clicking animates upward from bottom edge (slide/height reveal)', { fill: theme.textMuted, size: 12 })}
    ${text(956, 150, '• Compact 32px single-line rows (18×18 badge · 13px title · 12px time)', { fill: theme.textMuted, size: 12 })}
    ${text(956, 176, '• Resting state muted; hover / selected restores project badge color', { fill: theme.textMuted, size: 12 })}
    ${text(956, 202, '• Drops cwd path & provider icon to keep history visually recessive', { fill: theme.textMuted, size: 12 })}
    ${text(956, 228, '• Paginates long history via inline "Show 25 more" footer row', { fill: theme.textMuted, size: 12 })}
  </g>`;

  return {
    height: c4y + c4h,
    body: `<g transform="translate(0 ${yOff})">${c1}${c2}${c3}${c4}</g>`,
  };
}

export function buildConversationWorkspaceV26Board(theme, helpers) {
  const { text } = helpers;
  const W = 1440;
  const titleLabel = theme.slug === 'dark' ? 'Dark' : 'Light';
  const headerH = 48;
  const win = renderFullActiveWindow(headerH, theme, helpers);
  const specY = headerH + win.height + 24;
  const spec = renderSpecStrip(specY, theme, helpers);
  const totalH = specY + spec.height;

  return {
    clipDef: win.clipDef,
    height: totalH,
    body: `
      <g id="v26_板块标题_${theme.slug}">
        <rect x="0" y="0" width="${W}" height="38" rx="8" fill="${theme.composerTray}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="1"/>
        ${text(16, 24, `v26 · Active Conversation Workspace (1440×900 · 740px Reading Col · 280px Resource Rail) · ${titleLabel}`, { fill: theme.text, size: 14, weight: 600 })}
      </g>
      ${win.body}
      ${spec.body}
    `,
  };
}
