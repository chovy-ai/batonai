import { ph } from './phosphor-svg.mjs';

const V24_ICONS = {
  chatActive: ph('ChatCircle', { weight: 'duotone' }),
  search: ph('MagnifyingGlass'),
  inbox: ph('Tray'),
  tasks: ph('CheckSquare'),
  agents: ph('Robot'),
  skills: ph('BookOpenText'),
  projects: ph('Folder'),
  settings: ph('GearSix'),
  panelLeftClose: ph('SidebarSimple'),
  panelRightOpen: ph('Sidebar', { mirrored: true }),
  chevLeft: ph('CaretLeft'),
  chevRight: ph('CaretRight'),
  chevDown: ph('CaretDown'),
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
  stop: ph('Stop', { weight: 'fill' }),
  pause: ph('Pause'),
  play: ph('Play'),
  check: ph('Check'),
  wrench: ph('Wrench'),
};

function v24Palette(theme) {
  const isDark = theme.slug === 'dark';
  return {
    isDark,
    bubbleBg: isDark ? '#171b23' : '#f3f6f9',
    pillBg: isDark ? '#202632' : '#eef1f5',
    pillText: isDark ? '#aeb7c4' : '#576270',
    accentBg: isDark ? '#132030' : '#edf7fe',
    accentText: isDark ? '#7dd3fc' : '#0369a1',
    diffAdd: isDark ? '#6ee7b7' : '#15803d',
    diffDel: isDark ? '#fda4af' : '#c81e1e',
    warnBg: isDark ? '#261e12' : '#fefbf2',
    warnText: isDark ? '#fbbf24' : '#b45309',
  };
}

function renderMonogram(x, y, label, tone, helpers) {
  const { text, MONO } = helpers;
  return `<g>
    <rect x="${x}" y="${y}" width="18" height="18" rx="5" fill="${tone.fill}"/>
    ${text(x + 9, y + 12.2, label, { fill: tone.text, size: 8.5, weight: 700, font: MONO, anchor: 'middle' })}
  </g>`;
}

function renderResourceOverviewCard(x, y, w, theme, helpers, opts = {}) {
  const { text, icon, MONO, renderPanelSurface } = helpers;
  const p = v24Palette(theme);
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

  const h = 184;
  const rowX = x + 6;
  const rowW = w - 12;
  const hasDiff = additions > 0 || deletions > 0;

  const prMetaSvg = prOpen
    ? `<circle cx="${rowX + rowW - (prMeta.length * 6.5 + 26)}" cy="${y + 95}" r="3" fill="${p.diffAdd}"/>
       ${text(rowX + rowW - 18, y + 99, prMeta, { fill: p.diffAdd, size: 11, weight: 500, font: MONO, anchor: 'end' })}`
    : text(rowX + rowW - 18, y + 99, prMeta, {
        fill: theme.textMuted,
        size: 11,
        anchor: 'end',
        opacity: '0.8',
      });

  const rows = [
    {
      id: 'changes',
      y: y + 48,
      ic: V24_ICONS.gitDiff,
      label: 'Changes',
      metaSvg: hasDiff
        ? `${text(rowX + rowW - 44, y + 67, `+${additions}`, { fill: p.diffAdd, size: 11, weight: 500, font: MONO, anchor: 'end' })}
           ${text(rowX + rowW - 18, y + 67, `-${deletions}`, { fill: p.diffDel, size: 11, weight: 500, font: MONO, anchor: 'end' })}`
        : text(rowX + rowW - 18, y + 67, 'None', {
            fill: theme.textMuted,
            size: 11,
            anchor: 'end',
            opacity: '0.8',
          }),
    },
    {
      id: 'pr',
      y: y + 80,
      ic: V24_ICONS.gitPr,
      label: 'Pull Requests',
      metaSvg: prMetaSvg,
    },
    {
      id: 'files',
      y: y + 112,
      ic: V24_ICONS.folder,
      label: 'Files',
      metaSvg: text(rowX + rowW - 18, y + 131, filesMeta, {
        fill: theme.textMuted,
        size: 11,
        anchor: 'end',
      }),
    },
    {
      id: 'preview',
      y: y + 144,
      ic: V24_ICONS.eye,
      label: 'Preview',
      metaSvg: text(rowX + rowW - 18, y + 163, previewMeta, {
        fill: previewMeta === 'Open' ? theme.textMuted : p.accentText,
        size: 11,
        font: previewMeta === 'Open' ? undefined : MONO,
        anchor: 'end',
        opacity: previewMeta === 'Open' ? '0.8' : '1',
      }),
    },
  ];

  const rowsSvg = rows
    .map((r) => {
      const hoverBg =
        hoverRow === r.id
          ? `<rect x="${rowX}" y="${r.y}" width="${rowW}" height="30" rx="7" fill="${theme.hover}" fill-opacity="${theme.hoverOp}"/>`
          : '';
      return `<g>
        ${hoverBg}
        ${icon(rowX + 8, r.y + 8, 14, hoverRow === r.id ? theme.text : theme.textMuted, r.ic, 1.75)}
        ${text(rowX + 28, r.y + 19, r.label, { fill: theme.text, size: 12.5, weight: 500 })}
        ${r.metaSvg}
        ${icon(rowX + rowW - 14, r.y + 9.5, 11, theme.textMuted, V24_ICONS.chevRight, 1.8, hoverRow === r.id ? 0.9 : 0.55)}
      </g>`;
    })
    .join('\n');

  return `<g id="右上角资源概览浮框_${theme.slug}_${hoverRow || 'idle'}">
    ${renderPanelSurface(x, y, w, h, 12, theme, 'sm')}
    <!-- 顶行：工作区信息 -->
    <g>
      ${renderMonogram(rowX + 6, y + 11, monogram, tone, helpers)}
      ${text(rowX + 30, y + 24.5, workspace, { fill: theme.text, size: 12.5, weight: 500 })}
      ${icon(rowX + rowW - 20, y + 13.5, 13.5, theme.textMuted, V24_ICONS.folderOpen, 1.75)}
    </g>
    <line x1="${x + 10}" y1="${y + 41}" x2="${x + w - 10}" y2="${y + 41}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    <!-- 主资源列表：变更 / 文件 / 预览 -->
    ${rowsSvg}
  </g>`;
}

function renderQueuedCard(x, y, w, theme, helpers, opts = {}) {
  const { text, icon, renderComposerTrayRect, renderComposerCardRect } = helpers;
  const p = v24Palette(theme);
  const { mode = 'expanded' } = opts;

  if (mode === 'collapsed') {
    const h = 34;
    return `<g id="队列卡_收起态_${theme.slug}">
      ${renderComposerTrayRect(x, y, w, h, 12, theme)}
      ${icon(x + 11, y + 11, 12, theme.textMuted, V24_ICONS.chevRight, 1.9)}
      ${text(x + 28, y + 21, 'Queued messages', { fill: theme.textMuted, size: 12, weight: 500 })}
      <rect x="${x + 136}" y="${y + 9}" width="20" height="16" rx="8" fill="${p.pillBg}"/>
      ${text(x + 146, y + 20.5, '2', { fill: p.pillText, size: 10.5, weight: 600, anchor: 'middle' })}
      ${text(x + w - 12, y + 21, 'Pause', { fill: theme.textMuted, size: 11.5, weight: 500, anchor: 'end' })}
    </g>`;
  }

  const isPaused = mode === 'paused';
  const h = 102;
  const innerX = x + 4;
  const innerY = y + 30;
  const innerW = w - 8;
  const innerH = h - 34;

  const headerTitle = isPaused ? 'Queue paused' : 'Queued messages';
  const badgeX = isPaused ? x + 115 : x + 136;
  const actionLabel = isPaused ? 'Resume' : 'Pause';
  const actionFill = isPaused ? p.accentText : theme.textMuted;

  const isCompact = w < 440;
  const row1Label =
    opts.row1Text ??
    (isCompact ? 'Run typecheck & tests…' : 'Run typecheck and unit tests after editing');
  const row2Label =
    opts.row2Text ??
    (isCompact
      ? 'Summarize token updates into design.md'
      : 'Summarize UI token updates into design.md');

  return `<g id="队列卡_${mode}_${theme.slug}">
    ${renderComposerTrayRect(x, y, w, h, 14, theme)}
    <!-- 顶条（与下方输入托盘视觉同源：无硬边框，0.5px 极细发丝） -->
    ${icon(x + 11, y + 9.5, 12, theme.textMuted, V24_ICONS.chevDown, 1.9)}
    ${text(x + 28, y + 19.5, headerTitle, { fill: isPaused ? p.warnText : theme.textMuted, size: 12, weight: 500 })}
    <rect x="${badgeX}" y="${y + 7.5}" width="20" height="16" rx="8" fill="${isPaused ? p.warnBg : p.pillBg}"/>
    ${text(badgeX + 10, y + 19, '2', { fill: isPaused ? p.warnText : p.pillText, size: 10.5, weight: 600, anchor: 'middle' })}
    ${text(x + w - 12, y + 19.5, actionLabel, { fill: actionFill, size: 11.5, weight: 500, anchor: 'end' })}

    <!-- 内嵌白色列表卡（与输入框内层卡完全一致的圆角与 0.5px 极细发丝轮廓） -->
    ${renderComposerCardRect(innerX, innerY, innerW, innerH, 10, theme)}

    <!-- Row 1：Hover 态（悬停时才展开完整操作，避免每行堆砌按钮） -->
    <rect x="${innerX + 4}" y="${innerY + 4}" width="${innerW - 8}" height="29" rx="7" fill="${theme.hover}" fill-opacity="${theme.hoverOp}"/>
    ${icon(innerX + 10, innerY + 12.5, 12, theme.textMuted, V24_ICONS.grip, 1.75, 0.7)}
    ${text(innerX + 27, innerY + 22.5, row1Label, { fill: theme.text, size: 12 })}

    <!-- Row 1 右侧操作（右边界与 Pause 齐平） -->
    <rect x="${innerX + innerW - 146}" y="${innerY + 8}" width="66" height="21" rx="5.5" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
    ${icon(innerX + innerW - 140, innerY + 13, 11, theme.text, V24_ICONS.arrowUp, 2)}
    ${text(innerX + innerW - 126, innerY + 22, 'Run next', { fill: theme.text, size: 11, weight: 500 })}
    ${text(innerX + innerW - 60, innerY + 22, 'Edit', { fill: theme.textMuted, size: 11, weight: 500, anchor: 'middle' })}
    ${icon(innerX + innerW - 41, innerY + 13, 11, theme.textMuted, V24_ICONS.x, 1.85)}
    ${icon(innerX + innerW - 22, innerY + 12.5, 12, theme.textMuted, V24_ICONS.ellipsis, 1.85)}

    <!-- Row 2：静息态（安静留白，不堆砌操作按钮） -->
    ${icon(innerX + 10, innerY + 43.5, 12, theme.textMuted, V24_ICONS.grip, 1.75, 0.4)}
    ${text(innerX + 27, innerY + 53.5, row2Label, { fill: theme.textMuted, size: 12 })}
  </g>`;
}

function renderCollapsedComposer(x, y, w, theme, helpers) {
  const {
    text,
    icon,
    claudeBrandIcon,
    renderQuotaRing,
    renderComposerTrayRect,
    renderComposerCardRect,
  } = helpers;
  const h = 92;
  const innerX = x + 4;
  const innerY = y + 4;
  const innerW = w - 8;
  const innerH = h - 8;

  return `<g id="收起顶部目录条的输入框_${theme.slug}">
    <!-- 有对话内容时顶部目录选择条收起，仅保留 4px 外层托盘包裹白色输入卡 -->
    ${renderComposerTrayRect(x, y, w, h, 16, theme)}
    ${renderComposerCardRect(innerX, innerY, innerW, innerH, 12.5, theme)}
    ${text(innerX + 14, innerY + 25, 'Continue conversation, @ to mention, / for commands', { fill: theme.textMuted, size: 13, opacity: '0.76' })}

    <!-- 底部工具栏 -->
    ${icon(innerX + 12, innerY + 54, 14.5, theme.textMuted, V24_ICONS.plus, 1.85)}
    ${icon(innerX + 34, innerY + 54, 14, theme.textMuted, V24_ICONS.at, 1.8)}
    <rect x="${innerX + 56}" y="${innerY + 48}" width="174" height="26" rx="7" fill="${theme.selection}" fill-opacity="${theme.selectionSoftOp}"/>
    ${claudeBrandIcon(innerX + 63, innerY + 54.5, 13.5, theme.claude, 1)}
    ${text(innerX + 82, innerY + 65, 'Claude Sonnet 4.6', { fill: theme.text, size: 12, weight: 500 })}
    ${text(innerX + 194, innerY + 65, 'High', { fill: theme.textMuted, size: 12 })}

    <!-- 右侧：额度圆环 + 排队发送 + 停止 -->
    ${renderQuotaRing(innerX + innerW - 110, innerY + 61, 0.34, theme)}
    <rect x="${innerX + innerW - 90}" y="${innerY + 49}" width="52" height="24" rx="12" fill="${theme.secondary}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.75"/>
    ${text(innerX + innerW - 64, innerY + 64.5, 'Queue', { fill: theme.text, size: 11.5, weight: 500, anchor: 'middle' })}
    <circle cx="${innerX + innerW - 21}" cy="${innerY + 61}" r="12.5" fill="${theme.actionFill}"/>
    ${icon(innerX + innerW - 26, innerY + 56, 10, theme.actionText, V24_ICONS.stop, 1.8)}
  </g>`;
}

function renderFullActiveWindow(yOff, theme, helpers) {
  const { text, icon, claudeBrandIcon, openaiBrandIcon, MONO } = helpers;
  const p = v24Palette(theme);
  const W = 1280;
  const H = 748;
  const topH = 40;
  const railW = 48;
  const pad = 6;
  const sheetX = railW;
  const sheetY = topH;
  const sheetW = W - railW - pad;
  const sheetH = H - topH - pad;
  const sideW = 248;
  const mainX = sheetX + sideW;
  const mainW = sheetW - sideW;
  const headerH = 40;
  const bodyY = sheetY + headerH;

  // 核心改进：右侧 248px 占位栏（不遮挡左侧对话流与输入框！）
  const rightRailW = 248;
  const streamW = mainW - rightRailW;
  const streamColW = 560;
  const streamColX = mainX + Math.round((streamW - streamColW) / 2);
  const rightRailX = mainX + streamW;
  const cardX = rightRailX + 12;
  const cardW = rightRailW - 24;

  const clipId = `clip-v24-window-${theme.slug}`;

  const railIcons = [
    { ic: V24_ICONS.chatActive, active: true },
    { ic: V24_ICONS.search, active: false },
    { ic: V24_ICONS.inbox, active: false },
    { ic: V24_ICONS.tasks, active: false },
    { ic: V24_ICONS.agents, active: false },
    { ic: V24_ICONS.skills, active: false },
    { ic: V24_ICONS.projects, active: false },
  ]
    .map((item, idx) => {
      const iy = topH + 10 + idx * 40;
      const bar = item.active
        ? `<rect x="0" y="${iy + 8}" width="2.5" height="20" rx="1.25" fill="${theme.text}"/>`
        : '';
      const bg = item.active
        ? `<rect x="6" y="${iy}" width="36" height="36" rx="8" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
        : '';
      return `${bar}${bg}${icon(15, iy + 9, 18, item.active ? theme.text : theme.textMuted, item.ic, 1.75)}`;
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
      meta: 'Running',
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
      meta: '2h',
      metaFill: theme.textMuted,
    },
  ];

  const sessionsSvg = sessions
    .map((s, idx) => {
      const cy = sheetY + 80 + idx * 74;
      const bg = s.selected
        ? `<rect x="${sheetX + 8}" y="${cy}" width="${sideW - 16}" height="68" rx="8" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
        : '';
      const prov =
        s.provider === 'claude'
          ? claudeBrandIcon(mainX - 30, cy + 44, 14, theme.claude, 0.9)
          : openaiBrandIcon(mainX - 30, cy + 44, 14, theme.openai, 0.72);
      return `<g>
        ${bg}
        ${renderMonogram(sheetX + 16, cy + 8, s.badge, s.tone, helpers)}
        ${text(sheetX + 40, cy + 20.5, s.project, { fill: theme.textMuted, size: 11, weight: 500 })}
        ${text(mainX - 16, cy + 20.5, s.meta, { fill: s.metaFill, size: 10.5, weight: s.selected ? 500 : 400, font: MONO, anchor: 'end' })}
        ${text(sheetX + 16, cy + 39.5, s.title, { fill: theme.text, size: 12.5, weight: 500 })}
        ${text(sheetX + 16, cy + 56, s.cwd, { fill: theme.textMuted, size: 10.5, font: MONO, opacity: '0.82' })}
        ${prov}
      </g>`;
    })
    .join('\n');

  const composerY = sheetY + sheetH - 108;
  const queueY = composerY - 110;

  return {
    clipDef: `<clipPath id="${clipId}"><rect x="${sheetX}" y="${sheetY}" width="${sheetW}" height="${sheetH}" rx="10"/></clipPath>`,
    height: H,
    body: `<g id="v24_完整对话页_${theme.slug}" transform="translate(0 ${yOff})">
      <rect x="0" y="0" width="${W}" height="${H}" rx="12" fill="${theme.shell}"/>

      <!-- 顶栏 40px -->
      <circle cx="20" cy="19" r="5.5" fill="#ff5f57"/>
      <circle cx="38" cy="19" r="5.5" fill="#febc2e"/>
      <circle cx="56" cy="19" r="5.5" fill="#28c840"/>
      ${icon(80, 13, 14, theme.textMuted, V24_ICONS.panelLeftClose, 1.75)}
      ${icon(108, 13, 14, theme.textMuted, V24_ICONS.chevLeft, 1.8)}
      ${icon(134, 13, 14, theme.textMuted, V24_ICONS.chevRight, 1.8, 0.35)}
      <rect x="162" y="6" width="196" height="28" rx="7" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      ${icon(172, 13, 13.5, theme.text, V24_ICONS.chatActive, 1.75)}
      ${text(192, 24, 'Align workspace…', { fill: theme.text, size: 12, weight: 500 })}
      ${icon(338, 14, 11.5, theme.textMuted, V24_ICONS.x, 1.8, 0.7)}
      ${icon(372, 13, 14, theme.textMuted, V24_ICONS.agents, 1.75, 0.7)}
      ${text(392, 24, 'Agents', { fill: theme.textMuted, size: 12 })}
      ${icon(452, 13, 14, theme.textMuted, V24_ICONS.plus, 1.8)}

      <!-- 左侧 48px 图标栏 -->
      ${railIcons}
      ${icon(15, H - 34, 18, theme.textMuted, V24_ICONS.settings, 1.75)}

      <!-- 主画布 -->
      <g clip-path="url(#${clipId})">
        <rect x="${sheetX}" y="${sheetY}" width="${sheetW}" height="${sheetH}" rx="10" fill="${theme.canvas}"/>

        <!-- 左侧对话列表 248px -->
        <rect x="${sheetX}" y="${sheetY}" width="${sideW}" height="${sheetH}" fill="${theme.sidebar}"/>
        <line x1="${mainX}" y1="${sheetY}" x2="${mainX}" y2="${sheetY + sheetH}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
        ${text(sheetX + 12, sheetY + 25, 'Conversations', { fill: theme.text, size: 14, weight: 500 })}
        ${icon(mainX - 26, sheetY + 13, 14, theme.textMuted, V24_ICONS.ellipsis, 1.8)}
        <rect x="${sheetX + 10}" y="${sheetY + 40}" width="${sideW - 20}" height="28" rx="6" fill="${theme.secondary}"/>
        ${icon(sheetX + 18, sheetY + 47, 14, theme.textMuted, V24_ICONS.plus, 1.8)}
        ${text(sheetX + 38, sheetY + 58.5, 'New conversation', { fill: theme.text, size: 12.5, weight: 500 })}
        ${text(mainX - 18, sheetY + 58, '⌘ N', { fill: theme.textMuted, size: 11.5, font: MONO, anchor: 'end', opacity: '0.8' })}
        ${sessionsSvg}
        ${text(sheetX + 16, sheetY + sheetH - 18, 'Archived', { fill: theme.textMuted, size: 11.5 })}
        ${icon(mainX - 24, sheetY + sheetH - 27, 11, theme.textMuted, V24_ICONS.chevRight, 1.8)}

        <!-- 对话页头 40px：目录面包屑 [NM] new-multica / Align workspace & queue -->
        <rect x="${mainX}" y="${sheetY}" width="${mainW}" height="${headerH}" fill="${theme.canvas}"/>
        <line x1="${mainX}" y1="${bodyY}" x2="${mainX + mainW}" y2="${bodyY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
        ${renderMonogram(mainX + 14, sheetY + 11, 'NM', theme.badgeTones[0], helpers)}
        ${text(mainX + 38, sheetY + 24.5, 'new-multica', { fill: theme.textMuted, size: 13.5, weight: 400 })}
        ${text(mainX + 122, sheetY + 24.5, '/', { fill: theme.textMuted, size: 13.5, opacity: '0.45' })}
        ${text(mainX + 134, sheetY + 24.5, 'Align workspace & queue', { fill: theme.text, size: 13.5, weight: 500 })}
        <!-- 页头右侧：收敛为极简纯图标（变更/文件/预览已在下方占位浮框清晰展示） -->
        ${icon(mainX + mainW - 56, sheetY + 13, 14, theme.textMuted, V24_ICONS.ellipsis, 1.8)}
        ${icon(mainX + mainW - 28, sheetY + 13, 14, theme.textMuted, V24_ICONS.panelRightOpen, 1.75)}

        <!-- ===== 区域 1：左侧对话流 + 底部队列与输入框（完全独立占宽，绝不与右栏重叠） ===== -->
        <g id="对话流主列">
          <!-- Turn 1：用户气泡 + 助手回复 -->
          <rect x="${streamColX + streamColW - 356}" y="${bodyY + 24}" width="356" height="40" rx="12" fill="${p.bubbleBg}"/>
          ${text(streamColX + streamColW - 342, bodyY + 48.5, 'Make the right resource card occupy its own space.', { fill: theme.text, size: 13 })}

          ${text(streamColX, bodyY + 96, 'Done — the resource overview card now lives in a dedicated 248px right column,', { fill: theme.text, size: 13.5 })}
          ${text(streamColX, bodyY + 118, 'so conversation turns and user bubbles stay centered in the stream area with', { fill: theme.text, size: 13.5 })}
          ${text(streamColX, bodyY + 140, 'zero overlap. Clicking Changes, Files, or Preview expands the full inspector.', { fill: theme.text, size: 13.5 })}
          ${icon(streamColX, bodyY + 156, 12, theme.textMuted, V24_ICONS.copy, 1.75, 0.75)}
          ${text(streamColX + 18, bodyY + 166, '2m ago', { fill: theme.textMuted, size: 11, font: MONO, opacity: '0.78' })}

          <line x1="${streamColX}" y1="${bodyY + 186}" x2="${streamColX + streamColW}" y2="${bodyY + 186}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

          <!-- Turn 2：运行中 + 工具摘要 -->
          <rect x="${streamColX + streamColW - 318}" y="${bodyY + 204}" width="318" height="40" rx="12" fill="${p.bubbleBg}"/>
          ${text(streamColX + streamColW - 304, bodyY + 228.5, 'Also polish the queue card boundaries above.', { fill: theme.text, size: 13 })}

          ${icon(streamColX, bodyY + 266, 13, theme.textMuted, V24_ICONS.wrench, 1.75)}
          ${text(streamColX + 19, bodyY + 277, 'Updated 3 files · conversation-queue.tsx', { fill: theme.textMuted, size: 12.5 })}
          ${icon(streamColX + 266, bodyY + 268, 11, theme.textMuted, V24_ICONS.chevRight, 1.8, 0.7)}

          <circle cx="${streamColX + 6}" cy="${bodyY + 304}" r="4.5" fill="none" stroke="${p.accentText}" stroke-width="1.6" stroke-dasharray="16 10"/>
          ${text(streamColX + 18, bodyY + 308, 'Refining queue row hover states and tray elevation…', { fill: theme.textMuted, size: 12.5 })}

          <!-- 底部停靠：队列卡片 + 收起目录条的输入框 -->
          ${renderQueuedCard(streamColX, queueY, streamColW, theme, helpers, { mode: 'expanded' })}
          ${renderCollapsedComposer(streamColX, composerY, streamColW, theme, helpers)}
        </g>

        <!-- ===== 区域 2：右侧 248px 独立占位栏（无硬分割线，视觉通透但物理占位防遮挡） ===== -->
        <g id="右侧资源占位栏_248px">
          <!-- 极淡的占位边界参考虚线（仅设计稿标注用，实际实现为透明占位） -->
          ${renderResourceOverviewCard(cardX, bodyY + 16, cardW, theme, helpers, {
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

      <rect x="${sheetX + 0.5}" y="${sheetY + 0.5}" width="${sheetW - 1}" height="${sheetH - 1}" rx="10" fill="none" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
    </g>`,
  };
}

function renderSpecStrip(yOff, theme, helpers) {
  const { text, icon, MONO } = helpers;
  const p = v24Palette(theme);
  const cardW = 410;
  const gap = 25;
  const cardH = 344;

  // Card 1: Breadcrumb + Responsive Rail Rules
  const c1x = 0;
  const c1 = `<g id="v24_规范01_页头与占位规则_${theme.slug}">
    <rect x="${c1x}" y="0" width="${cardW}" height="${cardH}" rx="12" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
    ${text(c1x + 16, 25, '01 · Header breadcrumb & reserved rail rules', { fill: theme.text, size: 12.5, weight: 600 })}
    <line x1="${c1x}" y1="38" x2="${c1x + cardW}" y2="38" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

    <!-- Default breadcrumb -->
    ${text(c1x + 16, 60, 'Default · directory / conversation title', { fill: theme.textMuted, size: 10.5 })}
    <rect x="${c1x + 16}" y="68" width="${cardW - 32}" height="38" rx="8" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${renderMonogram(c1x + 26, 78, 'NM', theme.badgeTones[0], helpers)}
    ${text(c1x + 50, 91.5, 'new-multica', { fill: theme.textMuted, size: 13 })}
    ${text(c1x + 132, 91.5, '/', { fill: theme.textMuted, size: 13, opacity: '0.45' })}
    ${text(c1x + 144, 91.5, 'Start Application', { fill: theme.text, size: 13, weight: 500 })}
    ${icon(c1x + cardW - 60, 80, 14, theme.textMuted, V24_ICONS.ellipsis, 1.8)}
    ${icon(c1x + cardW - 36, 80, 14, theme.textMuted, V24_ICONS.panelRightOpen, 1.75)}

    <!-- Tooltip hover note -->
    <rect x="${c1x + 48}" y="112" width="166" height="22" rx="6" fill="${theme.popover}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.7"/>
    ${text(c1x + 58, 126.5, '~/Desktop/new-multica', { fill: theme.text, size: 10.5, font: MONO })}

    <!-- Layout allocation rule -->
    ${text(c1x + 16, 158, 'Layout allocation (zero overlap)', { fill: theme.text, size: 11.5, weight: 600 })}
    <rect x="${c1x + 16}" y="168" width="${cardW - 32}" height="56" rx="8" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    <!-- Left stream block -->
    <rect x="${c1x + 22}" y="174" width="268" height="44" rx="6" fill="${theme.canvas}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="1"/>
    ${text(c1x + 156, 193, 'Stream flex-1', { fill: theme.text, size: 11, weight: 500, anchor: 'middle' })}
    ${text(c1x + 156, 208, 'centered col · clamp(520px, 78%, 780px)', { fill: theme.textMuted, size: 9.5, font: MONO, anchor: 'middle' })}
    <!-- Right reserved rail block -->
    <rect x="${c1x + 296}" y="174" width="92" height="44" rx="6" fill="${p.accentBg}" stroke="${p.accentText}" stroke-opacity="0.35" stroke-width="1"/>
    ${text(c1x + 342, 193, 'Right rail', { fill: p.accentText, size: 11, weight: 600, anchor: 'middle' })}
    ${text(c1x + 342, 208, '248px shrink-0', { fill: p.accentText, size: 9.5, font: MONO, anchor: 'middle' })}

    ${text(c1x + 16, 246, '• Pane ≥ 1040px: 248px reserved rail visible (no overlap)', { fill: theme.textMuted, size: 11 })}
    ${text(c1x + 16, 266, '• Pane < 1040px: rail hides; access via header toggle', { fill: theme.textMuted, size: 11 })}
    ${text(c1x + 16, 286, '• Inspector open: 248px rail swaps to 356px full panel', { fill: theme.textMuted, size: 11 })}
  </g>`;

  // Card 2: Resource Overview Card Variants
  const c2x = cardW + gap;
  const c2 = `<g id="v24_规范02_资源浮框状态_${theme.slug}">
    <rect x="${c2x}" y="0" width="${cardW}" height="${cardH}" rx="12" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
    ${text(c2x + 16, 25, '02 · Resource overview card states', { fill: theme.text, size: 12.5, weight: 600 })}
    <line x1="${c2x}" y1="38" x2="${c2x + cardW}" y2="38" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

    ${text(c2x + 18, 60, 'With diff, PR & preview', { fill: theme.textMuted, size: 10.5 })}
    ${renderResourceOverviewCard(c2x + 16, 70, 184, theme, helpers, {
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

    ${text(c2x + 212, 60, 'Clean workspace', { fill: theme.textMuted, size: 10.5 })}
    ${renderResourceOverviewCard(c2x + 210, 70, 184, theme, helpers, {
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

    ${text(c2x + 16, 280, '• Hairline 0.5px stroke + shadow-panel-sm elevation', { fill: theme.textMuted, size: 11 })}
    ${text(c2x + 16, 300, '• Changes, Pull Requests, Files, Preview (30px rows)', { fill: theme.textMuted, size: 11 })}
    ${text(c2x + 16, 320, '• Workspace header clicks straight into Files tab', { fill: theme.textMuted, size: 11 })}
  </g>`;

  // Card 3: Queue Card States
  const c3x = (cardW + gap) * 2;
  const c3 = `<g id="v24_规范03_队列卡片状态_${theme.slug}">
    <rect x="${c3x}" y="0" width="${cardW}" height="${cardH}" rx="12" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
    ${text(c3x + 16, 25, '03 · Queued messages tray states', { fill: theme.text, size: 12.5, weight: 600 })}
    <line x1="${c3x}" y1="38" x2="${c3x + cardW}" y2="38" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

    ${text(c3x + 16, 58, 'Paused state (amber label + accent Resume)', { fill: theme.textMuted, size: 10.5 })}
    ${renderQueuedCard(c3x + 16, 66, cardW - 32, theme, helpers, { mode: 'paused' })}

    ${text(c3x + 16, 190, 'Collapsed 1-line bar (compact footprint)', { fill: theme.textMuted, size: 10.5 })}
    ${renderQueuedCard(c3x + 16, 198, cardW - 32, theme, helpers, { mode: 'collapsed' })}

    ${text(c3x + 16, 256, '• Shares composer tray 0.5px hairline + soft shadow', { fill: theme.textMuted, size: 11 })}
    ${text(c3x + 16, 276, '• Actions reveal on row hover/focus (calm at rest)', { fill: theme.textMuted, size: 11 })}
    ${text(c3x + 16, 296, '• Header Pause/Resume aligns flush with row actions', { fill: theme.textMuted, size: 11 })}
  </g>`;

  return {
    height: cardH,
    body: `<g transform="translate(0 ${yOff})">${c1}${c2}${c3}</g>`,
  };
}

export function buildConversationWorkspaceV24Board(theme, helpers) {
  const { text } = helpers;
  const W = 1280;
  const titleLabel = theme.slug === 'dark' ? 'Dark' : 'Light';
  const headerH = 44;
  const win = renderFullActiveWindow(headerH, theme, helpers);
  const specY = headerH + win.height + 24;
  const spec = renderSpecStrip(specY, theme, helpers);
  const totalH = specY + spec.height;

  return {
    clipDef: win.clipDef,
    height: totalH,
    body: `
      <g id="v24_板块标题_${theme.slug}">
        <rect x="0" y="0" width="${W}" height="34" rx="8" fill="${theme.composerTray}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="1"/>
        ${text(14, 21.5, `v24 · Active Conversation Workspace (Reserved Resource Rail · Queue Tray · Breadcrumb) · ${titleLabel}`, { fill: theme.text, size: 13, weight: 600 })}
      </g>
      ${win.body}
      ${spec.body}
    `,
  };
}
