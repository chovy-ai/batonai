import { ph } from './phosphor-svg.mjs';

const ALIGN_ICONS = {
  search: ph('MagnifyingGlass'),
  ellipsis: ph('DotsThree'),
  panelRightClose: ph('SidebarSimple', { mirrored: true }),
  panelLeftClose: ph('SidebarSimple'),
  chevLeft: ph('CaretLeft'),
  chevRight: ph('CaretRight'),
  chevDown: ph('CaretDown'),
  plus: ph('Plus'),
  x: ph('X'),
  copy: ph('Copy'),
  check: ph('Check'),
  gitFork: ph('GitFork'),
  layers: ph('Stack'),
  archive: ph('Archive'),
  pencil: ph('PencilSimple'),
  folderPlus: ph('FolderPlus'),
  download: ph('DownloadSimple'),
  maximize: ph('ArrowsOutSimple'),
  fileDiff: ph('GitDiff'),
  gitBranch: ph('GitBranch'),
  monitor: ph('Monitor'),
  folder: ph('Folder'),
  shield: ph('ShieldCheck'),
  arrowUp: ph('ArrowUp'),
  messageSquare: ph('ChatCircle'),
  messageSquareActive: ph('ChatCircle', { weight: 'duotone' }),
  bot: ph('Robot'),
  settings: ph('GearSix'),
  terminal: ph('Terminal'),
  wrench: ph('Wrench'),
  globe: ph('Globe'),
};

function renderActiveThreePane(x, y, theme, helpers) {
  const {
    text,
    icon,
    claudeBrandIcon,
    openaiBrandIcon,
    MONO,
    renderMergedTabFill,
    renderMergedSheetOutline,
  } = helpers;
  const isDark = theme.slug === 'dark';
  const W = 1280;
  const H = 640;
  const topH = 40;
  const railW = 48;
  const pad = 6;
  const sheetX = railW;
  const sheetY = topH;
  const sheetW = W - railW - pad;
  const sheetH = H - topH - pad;
  const leftW = 248;
  const rightW = 356;
  const centerX = sheetX + leftW;
  const centerW = sheetW - leftW - rightW;
  const rightX = centerX + centerW;
  const headerH = 40;
  const activeTabX = 168;
  const activeTabY = 5;
  const activeTabW = 208;

  const accentText = isDark ? '#7dd3fc' : '#0369a1';
  const bubbleBg = isDark ? '#171b23' : '#f3f6f9';
  const codeBg = isDark ? '#0e1117' : '#f8fafc';
  const diffAddBg = isDark ? '#12261e' : '#ecfdf5';
  const diffDelBg = isDark ? '#2a1519' : '#fef2f2';
  const diffAdd = isDark ? '#6ee7b7' : '#15803d';
  const diffDel = isDark ? '#fda4af' : '#dc2626';
  const clipId = `clip-three-pane-${theme.slug}`;
  const blurId = `composer-underlay-blur-${theme.slug}`;
  const fadeId = `composer-underlay-fade-${theme.slug}`;

  const railIcons = [
    { ic: ALIGN_ICONS.messageSquareActive, active: true },
    { ic: ALIGN_ICONS.search, active: false },
    { ic: ALIGN_ICONS.bot, active: false },
    { ic: ALIGN_ICONS.folder, active: false },
  ]
    .map((item, idx) => {
      const iy = topH + 10 + idx * 38;
      const bar = item.active
        ? `<rect x="0" y="${iy + 7}" width="2.5" height="18" rx="1.25" fill="${theme.text}"/>`
        : '';
      const bg = item.active
        ? `<rect x="8" y="${iy}" width="32" height="32" rx="7" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
        : '';
      return `${bar}${bg}${icon(16, iy + 8, 16, item.active ? theme.text : theme.textMuted, item.ic, 1.8)}`;
    })
    .join('\n');

  const sessions = [
    {
      badge: 'BA',
      tone: theme.badgeTones[0],
      project: 'chovy-ai/batonai',
      title: 'Align 3-pane header & panel',
      cwd: '~/Desktop/new-multica',
      provider: 'claude',
      selected: true,
      meta: 'Running',
      metaColor: accentText,
    },
    {
      badge: 'BA',
      tone: theme.badgeTones[0],
      project: 'chovy-ai/batonai',
      title: 'Refactor 6-state composer panels',
      cwd: '~/Desktop/new-multica',
      provider: 'claude',
      selected: false,
      meta: '6m',
      metaColor: theme.textMuted,
    },
    {
      badge: 'CM',
      tone: theme.badgeTones[3],
      project: 'chovy-multica',
      title: 'Verify dark-mode border contrast',
      cwd: '~/Desktop/chovy-multica',
      provider: 'codex',
      selected: false,
      meta: '28m',
      metaColor: theme.textMuted,
    },
  ]
    .map((s, idx) => {
      const cy = sheetY + 80 + idx * 70;
      const bg = s.selected
        ? `<rect x="${sheetX + 6}" y="${cy}" width="${leftW - 12}" height="64" rx="8" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
        : '';
      const prov =
        s.provider === 'claude'
          ? claudeBrandIcon(sheetX + leftW - 26, cy + 43, 14, theme.claude, 1)
          : openaiBrandIcon(sheetX + leftW - 26, cy + 43, 14, theme.openai, 0.9);
      return `${bg}
        <rect x="${sheetX + 14}" y="${cy + 9}" width="16" height="16" rx="4" fill="${s.tone.fill}"/>
        ${text(sheetX + 22, cy + 20.5, s.badge, { fill: s.tone.text, size: 8.5, weight: 700, font: MONO, anchor: 'middle' })}
        ${text(sheetX + 36, cy + 20.5, s.project, { fill: theme.textMuted, size: 10.5 })}
        ${text(sheetX + leftW - 14, cy + 20.5, s.meta, { fill: s.metaColor, size: 10, font: MONO, anchor: 'end' })}
        ${text(sheetX + 14, cy + 37, s.title, { fill: theme.text, size: 11.5, weight: s.selected ? 600 : 500 })}
        ${text(sheetX + 14, cy + 53, s.cwd, { fill: theme.textMuted, size: 10, font: MONO })}
        ${prov}`;
    })
    .join('\n');

  const podW = centerW - 36;
  const podX = centerX + 18;
  const podY = sheetY + sheetH - 116;

  return {
    clipDef: `<clipPath id="${clipId}"><rect x="${sheetX}" y="${sheetY}" width="${sheetW}" height="${sheetH}" rx="10"/></clipPath>
      <filter id="${blurId}" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="5"/></filter>
      <linearGradient id="${fadeId}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${theme.canvas}" stop-opacity="0"/>
        <stop offset="38%" stop-color="${theme.canvas}" stop-opacity="0.72"/>
        <stop offset="100%" stop-color="${theme.canvas}" stop-opacity="0.96"/>
      </linearGradient>`,
    body: `
    <g id="整页三栏对齐实景_${theme.slug}" transform="translate(${x} ${y})">
      <rect x="0" y="0" width="${W}" height="${H}" rx="12" fill="${theme.shell}"/>

      <!-- 顶栏 40px（保留多标签 + 侧栏开关 + 历史导航 + 异常静默） -->
      <circle cx="20" cy="20" r="6" fill="#ff5f57"/>
      <circle cx="40" cy="20" r="6" fill="#febc2e"/>
      <circle cx="60" cy="20" r="6" fill="#28c840"/>
      ${icon(84, 13, 14, theme.textMuted, ALIGN_ICONS.panelLeftClose, 1.75)}
      ${icon(112, 13, 14, theme.textMuted, ALIGN_ICONS.chevLeft, 1.8)}
      ${icon(138, 13, 14, theme.textMuted, ALIGN_ICONS.chevRight, 1.8, 0.35)}
      <!-- 激活标签（底部反圆角融入工作台画布） -->
      ${renderMergedTabFill(activeTabX, activeTabY, activeTabW, sheetY, theme.canvas, { topRadius: 8, flareRadius: 9 })}
      ${icon(activeTabX + 10, activeTabY + 9, 13.5, theme.text, ALIGN_ICONS.messageSquareActive, 1.75)}
      ${text(activeTabX + 29, activeTabY + 19.5, 'Align 3-pane workspace', { fill: theme.text, size: 11.5, weight: 500 })}
      ${icon(activeTabX + activeTabW - 18, activeTabY + 10, 11, theme.textMuted, ALIGN_ICONS.x, 1.8)}
      <!-- 非激活标签 -->
      ${text(396, 24.5, 'New thread', { fill: theme.textMuted, size: 11.5 })}
      ${icon(476, 13.5, 13, theme.textMuted, ALIGN_ICONS.plus, 1.8)}

      <!-- 左侧 48px IconRail（左下仅设置） -->
      ${railIcons}
      ${icon(15, H - 34, 18, theme.textMuted, ALIGN_ICONS.settings, 1.75)}

      <!-- 主画布三栏（r=10） -->
      <g clip-path="url(#${clipId})">
        <rect x="${sheetX}" y="${sheetY}" width="${sheetW}" height="${sheetH}" rx="10" fill="${theme.canvas}"/>

        <!-- 左栏：对话侧栏（与一体化融合标签共用 canvas 表面，零色阶断层） -->
        <rect x="${sheetX}" y="${sheetY}" width="${leftW}" height="${sheetH}" fill="${theme.canvas}"/>
        <line x1="${centerX}" y1="${sheetY}" x2="${centerX}" y2="${sheetY + sheetH}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
        <!-- 左栏头 40px -->
        ${text(sheetX + 12, sheetY + 25, 'Conversations', { fill: theme.text, size: 13.5, weight: 500 })}
        ${icon(centerX - 26, sheetY + 13, 14, theme.textMuted, ALIGN_ICONS.ellipsis, 1.8)}
        <line x1="${sheetX}" y1="${sheetY + headerH}" x2="${sheetX + sheetW}" y2="${sheetY + headerH}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

        <rect x="${sheetX + 10}" y="${sheetY + 46}" width="${leftW - 20}" height="26" rx="6" fill="${theme.slug === 'dark' ? theme.composerInner : theme.secondary}"/>
        ${icon(sheetX + 18, sheetY + 52.5, 13, theme.textMuted, ALIGN_ICONS.plus, 1.8)}
        ${text(sheetX + 36, sheetY + 63, 'New conversation', { fill: theme.text, size: 12.5, weight: 500 })}
        ${text(centerX - 16, sheetY + 63, '⌘ N', { fill: theme.textMuted, size: 11, font: MONO, anchor: 'end', opacity: '0.78' })}

        ${sessions}

        <!-- 无计数分组头 -->
        ${text(sheetX + 14, sheetY + sheetH - 48, 'In progress', { fill: theme.textMuted, size: 11, weight: 500 })}
        ${icon(centerX - 22, sheetY + sheetH - 57, 10, theme.textMuted, ALIGN_ICONS.chevRight, 1.8)}
        ${text(sheetX + 14, sheetY + sheetH - 22, 'Archived', { fill: theme.textMuted, size: 11 })}
        ${icon(centerX - 22, sheetY + sheetH - 31, 10, theme.textMuted, ALIGN_ICONS.chevRight, 1.8)}

        <!-- 中栏：对话详情页头 40px（去重 PathText/Folder，保留项目图标+标题 + 变更入口 + … + 右栏开关） -->
        <g id="中栏_详情页头_40px">
          <rect x="${centerX + 14}" y="${sheetY + 11}" width="18" height="18" rx="4.5" fill="${theme.badgeTones[0].fill}"/>
          ${text(centerX + 23, sheetY + 23.5, 'BA', { fill: theme.badgeTones[0].text, size: 9, weight: 700, font: MONO, anchor: 'middle' })}
          ${text(centerX + 40, sheetY + 24.5, 'Align 3-pane header & resource panel', { fill: theme.text, size: 13, weight: 500 })}

          <!-- 右侧精简 3 入口：变更胶囊（红/青小圆点无数字） + … 菜单 + 右栏开关 -->
          <rect x="${rightX - 142}" y="${sheetY + 8}" width="72" height="24" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
          <circle cx="${rightX - 130}" cy="${sheetY + 20}" r="2.8" fill="${accentText}"/>
          ${text(rightX - 122, sheetY + 24, 'Changes', { fill: theme.text, size: 11.5, weight: 500 })}
          ${icon(rightX - 58, sheetY + 13, 14, theme.textMuted, ALIGN_ICONS.ellipsis, 1.8)}
          ${icon(rightX - 28, sheetY + 13, 14, theme.text, ALIGN_ICONS.panelRightClose, 1.75)}
        </g>

        <!-- 中栏：真实对话流片段（正文 12px · 工具 10px 默认收起 · 切模型/Provider/Fork 8px · 子 Agent 默认无框 Hover 显卡） -->
        <g id="中栏_对话流实景">
          <!-- 顶部轻量 Fork / 切换模型元信息细线（8px 三级字阶） -->
          <line x1="${centerX + 22}" y1="${sheetY + 56}" x2="${centerX + 162}" y2="${sheetY + 56}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
          ${icon(centerX + 169, sheetY + 51.5, 9, theme.textMuted, ALIGN_ICONS.gitFork, 1.8)}
          ${text(centerX + 181, sheetY + 58.5, 'Forked from "Align UI scale" · Switched to Claude Sonnet 4.6 High', { fill: theme.textMuted, size: 8, opacity: '0.82' })}
          <line x1="${rightX - 160}" y1="${sheetY + 56}" x2="${rightX - 22}" y2="${sheetY + 56}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

          <!-- 用户气泡（无边框柔底 · 12px 一级正文） -->
          <rect x="${centerX + 124}" y="${sheetY + 72}" width="${centerW - 146}" height="48" rx="11" fill="${bubbleBg}"/>
          ${text(centerX + 138, sheetY + 91, 'Align the detail header, side panel, and ⌘K menu with one visual spec.', { fill: theme.text, size: 12 })}
          ${text(centerX + 138, sheetY + 109, 'Remove the redundant working directory button from the detail header.', { fill: theme.text, size: 12 })}

          <!-- 工作过程默认收起（极简两行摘要 · 10px 工具字阶 · 紧密行距） -->
          ${text(centerX + 22, sheetY + 136, 'Worked for 18.2s', { fill: theme.textMuted, size: 10 })}
          ${icon(centerX + 106, sheetY + 128, 9.5, theme.textMuted, ALIGN_ICONS.chevRight, 1.85)}
          <line x1="${centerX + 22}" y1="${sheetY + 142}" x2="${rightX - 22}" y2="${sheetY + 142}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
          ${icon(centerX + 22, sheetY + 148.5, 9.5, theme.textMuted, ALIGN_ICONS.wrench, 1.7)}
          ${text(centerX + 35, sheetY + 157, 'Updated header and side panel files and ran typecheck', { fill: theme.textMuted, size: 10 })}
          ${text(rightX - 22, sheetY + 157, '22:15', { fill: theme.textMuted, size: 9, font: MONO, anchor: 'end', opacity: '0.82' })}

          <!-- 子 Agent 执行（不被收起 · 默认无边框无背景色；满幅 Codex 图标 + 右下角状态灯） -->
          ${openaiBrandIcon(centerX + 22, sheetY + 177, 22, theme.openai, 0.92)}
          <circle cx="${centerX + 41.5}" cy="${sheetY + 196.5}" r="3.2" fill="${diffAdd}" stroke="${theme.canvas}" stroke-width="1.8"/>
          ${text(centerX + 52, sheetY + 184, 'Verify dark-mode border & overlay contrast', { fill: theme.text, size: 11.5, weight: 500 })}
          ${text(centerX + 52, sheetY + 199, 'Checked light/dark border & overlay pairs and aligned 40px header…', { fill: theme.textMuted, size: 10 })}
          ${text(rightX - 66, sheetY + 191.5, 'Done', { fill: diffAdd, size: 9.5, weight: 500, anchor: 'end' })}
          ${text(rightX - 34, sheetY + 191.5, '22:15', { fill: theme.textMuted, size: 9, font: MONO, anchor: 'end', opacity: '0.82' })}
          ${icon(rightX - 28, sheetY + 183, 10.5, theme.textMuted, ALIGN_ICONS.chevRight, 1.8)}

          <!-- 智能体无框回复（12px 一级正文） -->
          ${text(centerX + 22, sheetY + 234, 'Aligned the 3-pane header and shared overlays:', { fill: theme.text, size: 12, weight: 500 })}
          ${text(centerX + 22, sheetY + 254, '• Unified all three top headers to 40px height to remove misalignment;', { fill: theme.text, size: 12 })}
          ${text(centerX + 22, sheetY + 274, '• Simplified detail header to "Changes / … / Right panel toggle";', { fill: theme.text, size: 12 })}
          ${text(centerX + 22, sheetY + 294, '• Switched right panel to underline tabs; see Diff on the right.', { fill: theme.text, size: 12 })}
          <!-- 回复底部元信息（9px 时间 + 纯图标按钮，不带文字） -->
          ${text(centerX + 22, sheetY + 316, 'Today 22:15', { fill: theme.textMuted, size: 9, font: MONO, opacity: '0.82' })}
          ${icon(centerX + 86, sheetY + 307, 10.5, theme.textMuted, ALIGN_ICONS.copy, 1.75)}
          ${icon(centerX + 105, sheetY + 307, 10.5, theme.textMuted, ALIGN_ICONS.gitFork, 1.75)}

          <!-- 紧贴底部的双层嵌套输入框（下方有滚动内容时，底部带高斯模糊 + 顶部渐隐过渡） -->
          <g filter="url(#${blurId})" opacity="0.65">
            ${text(centerX + 22, podY + 8, '• Updated packages/ui/src/tokens.css selection and border opacities;', { fill: theme.textMuted, size: 12 })}
            ${text(centerX + 22, podY + 28, '• Ran pnpm typecheck and unit tests across all routes and components.', { fill: theme.textMuted, size: 12 })}
            <rect x="${centerX + 22}" y="${podY + 42}" width="${centerW - 44}" height="44" rx="8" fill="${codeBg}"/>
          </g>
          <rect x="${centerX}" y="${podY - 24}" width="${centerW}" height="${sheetY + sheetH - (podY - 24)}" fill="url(#${fadeId})"/>
          ${helpers.renderComposerTrayRect(podX, podY, podW, 102, 15, theme, { fillOpacity: '0.92' })}
          ${icon(podX + 14, podY + 9.5, 12, theme.textMuted, ALIGN_ICONS.folder, 1.75)}
          ${text(podX + 30, podY + 19, 'new-multica', { fill: theme.textMuted, size: 11 })}
          ${icon(podX + 110, podY + 9.5, 12, theme.textMuted, ALIGN_ICONS.gitBranch, 1.75)}
          ${text(podX + 126, podY + 19, 'codex/devin-ui-architecture', { fill: theme.textMuted, size: 11, font: MONO })}
          ${helpers.renderComposerCardRect(podX + 4, podY + 29, podW - 8, 69, 12, theme)}
          ${text(podX + 16, podY + 51, 'Add follow-up instructions, @ for files or skills, / for commands', { fill: theme.textMuted, size: 12, opacity: '0.78' })}
          ${icon(podX + 14, podY + 74, 13, theme.textMuted, ALIGN_ICONS.plus, 1.85)}
          <rect x="${podX + 34}" y="${podY + 69}" width="166" height="23" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionSoftOp}"/>
          ${claudeBrandIcon(podX + 41, podY + 74, 12, theme.claude, 1)}
          ${text(podX + 58, podY + 84.5, 'Claude Sonnet 4.6', { fill: theme.text, size: 11, weight: 500 })}
          ${text(podX + 165, podY + 84.5, 'High', { fill: theme.textMuted, size: 11 })}
          ${helpers.renderQuotaRing(podX + podW - 49, podY + 80.5, 0.62, theme, { r: 6.5, strokeW: 1.9 })}
          <circle cx="${podX + podW - 21}" cy="${podY + 80.5}" r="12" fill="${theme.actionFill}"/>
          ${icon(podX + podW - 27, podY + 74.5, 12, theme.actionText, ALIGN_ICONS.arrowUp, 2.2)}
        </g>

        <!-- 右栏：会话资源面板（与左中栏 40px 同高，下划线 Tab） -->
        <rect x="${rightX}" y="${sheetY}" width="${rightW}" height="${sheetH}" fill="${theme.sidebar}"/>
        <line x1="${rightX}" y1="${sheetY}" x2="${rightX}" y2="${sheetY + sheetH}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
        <!-- 下划线 Tab（变更 / 文件 / 预览 · 暂不提供旁支） -->
        ${text(rightX + 16, sheetY + 25, 'Changes', { fill: theme.text, size: 12, weight: 600 })}
        <rect x="${rightX + 14}" y="${sheetY + 38}" width="52" height="2" rx="1" fill="${theme.text}"/>
        ${text(rightX + 80, sheetY + 25, 'Files', { fill: theme.textMuted, size: 12 })}
        ${text(rightX + 122, sheetY + 25, 'Preview', { fill: theme.textMuted, size: 12 })}
        ${icon(rightX + rightW - 50, sheetY + 14, 12, theme.textMuted, ALIGN_ICONS.plus, 1.8)}
        ${icon(rightX + rightW - 26, sheetY + 14, 12, theme.textMuted, ALIGN_ICONS.maximize, 1.75)}

        <!-- 右栏内容：变更文件列表（无总数数字） + 紧凑 Diff 视图 -->
        <rect x="${rightX + 10}" y="${sheetY + 50}" width="${rightW - 20}" height="28" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
        ${icon(rightX + 18, sheetY + 58, 12, accentText, ALIGN_ICONS.fileDiff, 1.75)}
        ${text(rightX + 35, sheetY + 68, 'conversation-detail-header.tsx', { fill: theme.text, size: 11, font: MONO, weight: 500 })}
        ${text(rightX + rightW - 44, sheetY + 68, '+14', { fill: diffAdd, size: 10.5, font: MONO, anchor: 'end' })}
        ${text(rightX + rightW - 18, sheetY + 68, '-22', { fill: diffDel, size: 10.5, font: MONO, anchor: 'end' })}

        ${icon(rightX + 18, sheetY + 86, 12, theme.textMuted, ALIGN_ICONS.fileDiff, 1.75)}
        ${text(rightX + 35, sheetY + 96, 'conversation-side-panel.tsx', { fill: theme.textMuted, size: 11, font: MONO })}
        ${text(rightX + rightW - 44, sheetY + 96, '+19', { fill: diffAdd, size: 10.5, font: MONO, anchor: 'end' })}
        ${text(rightX + rightW - 18, sheetY + 96, '-11', { fill: diffDel, size: 10.5, font: MONO, anchor: 'end' })}

        <line x1="${rightX}" y1="${sheetY + 112}" x2="${rightX + rightW}" y2="${sheetY + 112}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

        <!-- 紧凑 Diff 卡片 -->
        <rect x="${rightX + 10}" y="${sheetY + 122}" width="${rightW - 20}" height="236" rx="8" fill="${codeBg}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="1"/>
        ${text(rightX + 20, sheetY + 141, '@@ -74,14 +74,8 @@ ConversationDetailHeader', { fill: theme.textMuted, size: 10, font: MONO })}
        <rect x="${rightX + 11}" y="${sheetY + 150}" width="${rightW - 22}" height="20" fill="${diffDelBg}"/>
        ${text(rightX + 18, sheetY + 164, '-  {summary?.cwd && <PathText value={cwd} />}', { fill: diffDel, size: 10.5, font: MONO })}
        <rect x="${rightX + 11}" y="${sheetY + 170}" width="${rightW - 22}" height="20" fill="${diffDelBg}"/>
        ${text(rightX + 18, sheetY + 184, '-  <Button aria-label="Choose folder">...</Button>', { fill: diffDel, size: 10.5, font: MONO })}
        <rect x="${rightX + 11}" y="${sheetY + 190}" width="${rightW - 22}" height="20" fill="${diffAddBg}"/>
        ${text(rightX + 18, sheetY + 204, '+  <ChangesToggle hasUnread={hasDiff} />', { fill: diffAdd, size: 10.5, font: MONO })}
        <rect x="${rightX + 11}" y="${sheetY + 210}" width="${rightW - 22}" height="20" fill="${diffAddBg}"/>
        ${text(rightX + 18, sheetY + 224, '+  <ConversationHeaderMenu onFork={...} />', { fill: diffAdd, size: 10.5, font: MONO })}
        ${text(rightX + 18, sheetY + 246, '   <Button aria-label="Close session resources">', { fill: theme.textMuted, size: 10.5, font: MONO })}
        ${text(rightX + 18, sheetY + 266, '     <PanelRightClose aria-hidden="true" />', { fill: theme.textMuted, size: 10.5, font: MONO })}
        ${text(rightX + 18, sheetY + 286, '   </Button>', { fill: theme.textMuted, size: 10.5, font: MONO })}
        <!-- 底部操作提示 -->
        <line x1="${rightX + 10}" y1="${sheetY + 322}" x2="${rightX + rightW - 10}" y2="${sheetY + 322}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
        ${text(rightX + 20, sheetY + 344, 'Open in editor', { fill: accentText, size: 11, weight: 500 })}
        ${text(rightX + rightW - 20, sheetY + 344, 'Copy patch', { fill: theme.textMuted, size: 11, anchor: 'end' })}
      </g>

      ${renderMergedSheetOutline(sheetX, sheetY, sheetW, sheetH, 10, activeTabX, activeTabY, activeTabW, theme, { topRadius: 8, flareRadius: 9 })}
    </g>
    `,
  };
}

function renderSharedOverlays(x, y, theme, helpers) {
  const { text, icon, MONO } = helpers;
  const isDark = theme.slug === 'dark';
  const cardW = 628;
  const cardH = 304;
  const gap = 24;
  const accentText = isDark ? '#7dd3fc' : '#0369a1';

  return `
    <g id="通用浮层对齐_${theme.slug}" transform="translate(${x} ${y})">
      <!-- 左卡：侧栏 … 菜单 + 对话页头 … 菜单 -->
      <rect x="0" y="0" width="${cardW}" height="${cardH}" rx="12" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
      ${text(16, 25, '05 · Sidebar menu & thread menu', { fill: theme.text, size: 12.5, weight: 600 })}
      <line x1="0" y1="38" x2="${cardW}" y2="38" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

      <!-- 侧栏 … 菜单浮层 -->
      ${helpers.renderPanelSurface(18, 52, 286, 190, 10, theme, 'md')}
      ${text(30, 72, 'Display & filter', { fill: theme.textMuted, size: 10.5, weight: 500 })}
      <rect x="24" y="80" width="274" height="26" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      ${text(32, 97, 'Sort: Recently updated', { fill: theme.text, size: 11.5, weight: 500 })}
      ${icon(278, 87, 12, accentText, ALIGN_ICONS.check, 2)}
      ${text(32, 122, 'Filter: All threads', { fill: theme.text, size: 11.5 })}
      ${text(290, 122, 'Unread / Source', { fill: theme.textMuted, size: 10.5, anchor: 'end' })}
      ${text(32, 148, 'Group: By status', { fill: theme.text, size: 11.5 })}
      ${icon(278, 138, 12, accentText, ALIGN_ICONS.check, 2)}
      <line x1="24" y1="162" x2="298" y2="162" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${text(30, 180, 'Workspace', { fill: theme.textMuted, size: 10.5, weight: 500 })}
      ${icon(32, 190, 12, theme.textMuted, ALIGN_ICONS.folderPlus, 1.75)}
      ${text(50, 200, 'Add project folder…', { fill: theme.text, size: 11.5 })}
      ${icon(32, 218, 12, theme.textMuted, ALIGN_ICONS.download, 1.75)}
      ${text(50, 228, 'Import local threads…', { fill: theme.text, size: 11.5 })}

      <!-- 对话页头 … 菜单浮层 -->
      ${helpers.renderPanelSurface(324, 52, 286, 162, 10, theme, 'md')}
      ${text(336, 72, 'Current thread', { fill: theme.textMuted, size: 10.5, weight: 500 })}
      <rect x="330" y="80" width="274" height="28" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      ${icon(338, 88, 12, theme.text, ALIGN_ICONS.gitFork, 1.75)}
      ${text(356, 98, 'Fork from this thread', { fill: theme.text, size: 11.5, weight: 500 })}
      ${icon(338, 118, 12, theme.textMuted, ALIGN_ICONS.layers, 1.75)}
      ${text(356, 128, 'Compact context', { fill: theme.text, size: 11.5 })}
      ${text(596, 128, '/compact', { fill: theme.textMuted, size: 10.5, font: MONO, anchor: 'end' })}
      ${icon(338, 146, 12, theme.textMuted, ALIGN_ICONS.pencil, 1.75)}
      ${text(356, 156, 'Rename thread', { fill: theme.text, size: 11.5 })}
      <line x1="330" y1="172" x2="604" y2="172" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${icon(338, 184, 12, theme.textMuted, ALIGN_ICONS.archive, 1.75)}
      ${text(356, 194, 'Archive thread', { fill: theme.text, size: 11.5 })}

      <!-- 右卡：⌘K 全局命令面板 -->
      <rect x="${cardW + gap}" y="0" width="${cardW}" height="${cardH}" rx="12" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
      ${text(cardW + gap + 16, 25, '06 · ⌘K Command palette', { fill: theme.text, size: 12.5, weight: 600 })}
      <line x1="${cardW + gap}" y1="38" x2="${cardW * 2 + gap}" y2="38" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

      ${helpers.renderPanelSurface(cardW + gap + 24, 52, cardW - 48, 234, 10, theme, 'lg')}
      <!-- 搜索栏 34px -->
      ${icon(cardW + gap + 38, 63, 13, theme.textMuted, ALIGN_ICONS.search, 1.8)}
      ${text(cardW + gap + 58, 73.5, 'Search threads, projects, skills, or commands…', { fill: theme.textMuted, size: 12 })}
      ${text(cardW * 2 + gap - 36, 73.5, 'ESC', { fill: theme.textMuted, size: 10, font: MONO, anchor: 'end' })}
      <line x1="${cardW + gap + 24}" y1="86" x2="${cardW * 2 + gap - 24}" y2="86" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

      <!-- 分组 1：最近对话（无计数） -->
      ${text(cardW + gap + 36, 104, 'Recent threads', { fill: theme.textMuted, size: 10.5, weight: 500 })}
      <rect x="${cardW + gap + 30}" y="110" width="${cardW - 60}" height="28" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      ${icon(cardW + gap + 38, 118, 12, theme.text, ALIGN_ICONS.messageSquare, 1.75)}
      ${text(cardW + gap + 56, 128, 'Align 3-pane header & resource panel', { fill: theme.text, size: 11.5, weight: 500 })}
      ${text(cardW * 2 + gap - 38, 128, 'chovy-ai/batonai', { fill: theme.textMuted, size: 10.5, font: MONO, anchor: 'end' })}

      ${icon(cardW + gap + 38, 146, 12, theme.textMuted, ALIGN_ICONS.messageSquare, 1.75)}
      ${text(cardW + gap + 56, 156, 'Refactor 6-state composer panels', { fill: theme.text, size: 11.5 })}
      ${text(cardW * 2 + gap - 38, 156, 'chovy-ai/batonai', { fill: theme.textMuted, size: 10.5, font: MONO, anchor: 'end' })}

      <!-- 分组 2：快捷动作（无计数） -->
      ${text(cardW + gap + 36, 180, 'Quick actions', { fill: theme.textMuted, size: 10.5, weight: 500 })}
      ${icon(cardW + gap + 38, 190, 12, theme.textMuted, ALIGN_ICONS.plus, 1.8)}
      ${text(cardW + gap + 56, 200, 'New conversation', { fill: theme.text, size: 11.5 })}
      ${text(cardW * 2 + gap - 38, 200, '⌘ N', { fill: theme.textMuted, size: 10.5, font: MONO, anchor: 'end' })}

      ${icon(cardW + gap + 38, 218, 12, theme.textMuted, ALIGN_ICONS.panelLeftClose, 1.75)}
      ${text(cardW + gap + 56, 228, 'Toggle conversation sidebar', { fill: theme.text, size: 11.5 })}
      ${text(cardW * 2 + gap - 38, 228, '⌘ B', { fill: theme.textMuted, size: 10.5, font: MONO, anchor: 'end' })}

      <!-- 底部快捷键提示条 32px -->
      <line x1="${cardW + gap + 24}" y1="252" x2="${cardW * 2 + gap - 24}" y2="252" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${text(cardW + gap + 38, 272, '↑ ↓ Navigate   ↵ Open', { fill: theme.textMuted, size: 10.5, font: MONO })}
      ${text(cardW * 2 + gap - 38, 272, 'Load more results', { fill: accentText, size: 10.5, anchor: 'end' })}
    </g>
  `;
}

export function buildPageAlignmentBoard(theme, helpers) {
  const { text } = helpers;
  const W = 1280;
  const headerH = 44;
  const threePaneH = 640;
  const gap = 24;
  const overlaysH = 304;
  const totalH = headerH + threePaneH + gap + overlaysH;
  const titleLabel = theme.slug === 'dark' ? 'Dark' : 'Light';
  const threePane = renderActiveThreePane(0, headerH, theme, helpers);

  return {
    clipDef: threePane.clipDef,
    height: totalH,
    body: `
      <g id="整页对齐板标题_${theme.slug}">
        <rect x="0" y="0" width="${W}" height="34" rx="8" fill="${theme.composerTray}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="1"/>
        ${text(14, 21.5, `Three-Pane Workspace & Shared Overlays · ${titleLabel}`, { fill: theme.text, size: 13.5, weight: 600 })}
      </g>
      ${threePane.body}
      ${renderSharedOverlays(0, headerH + threePaneH + gap, theme, helpers)}
    `,
  };
}
