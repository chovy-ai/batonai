import { batonIcon, ph } from './baton-icons-svg.mjs';

const ALIGN_ICONS = {
  search: ph('MagnifyingGlass'),
  ellipsis: ph('DotsThree'),
  panelRightClose: batonIcon('PanelRight'),
  panelLeftClose: batonIcon('PanelLeft'),
  chevLeft: ph('CaretLeft'),
  chevRight: ph('CaretRight'),
  chevDown: ph('CaretDown'),
  chevUp: ph('CaretUp'),
  plus: ph('Plus'),
  x: ph('X'),
  copy: ph('Copy'),
  check: ph('Check'),
  circleCheck: batonIcon('CircleCheck'),
  gitFork: ph('GitFork'),
  layers: ph('Stack'),
  list: batonIcon('List'),
  archive: batonIcon('Archive'),
  pencil: ph('PencilSimple'),
  folderPlus: ph('FolderPlus'),
  download: ph('DownloadSimple'),
  maximize: ph('ArrowsOutSimple'),
  fileDiff: ph('GitDiff'),
  gitBranch: ph('GitBranch'),
  monitor: ph('Monitor'),
  shield: ph('ShieldCheck'),
  arrowUp: ph('ArrowUp'),
  atSign: batonIcon('AtSign'),
  messageSquare: ph('ChatCircle'),
  messageSquareActive: ph('ChatCircle', { weight: 'duotone' }),
  inbox: batonIcon('Inbox'),
  tasks: batonIcon('SquareKanban'),
  bot: ph('Robot'),
  skills: batonIcon('BookOpen'),
  settings: ph('GearSix'),
  terminal: ph('Terminal'),
  wrench: ph('Wrench'),
  globe: ph('Globe'),
};

function alignKbdChip(x, y, label, theme, helpers) {
  const { text, MONO } = helpers;
  const isDark = theme.slug === 'dark';
  const fill = isDark ? '#252b39' : theme.secondary;
  const w = Math.max(22, Math.round(label.length * 7.4 + 12));
  return {
    w,
    svg: `<rect x="${x}" y="${y}" width="${w}" height="20" rx="5" fill="${fill}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.8"/>
      ${text(x + w / 2, y + 13.5, label, { fill: theme.textMuted, size: 11, font: MONO, anchor: 'middle' })}`,
  };
}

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
  const W = 1440;
  const H = 720;
  const topH = 40;
  const railW = 48;
  const pad = 6;
  const sheetX = railW;
  const sheetY = topH;
  const sheetW = W - railW - pad;
  const sheetH = H - topH - pad;
  const leftW = 276;
  const centerW = 730;
  const rightW = 380;
  const centerX = sheetX + leftW;
  const rightX = centerX + centerW;
  const headerH = 44;
  const activeTabX = 174;
  const activeTabY = 5;
  const activeTabW = 220;

  const accentText = isDark ? '#7dd3fc' : '#0369a1';
  const bubbleBg = isDark ? '#171b23' : '#f3f6f9';
  const codeBg = isDark ? '#0e1117' : '#f8fafc';
  const diffAddBg = isDark ? '#12261e' : '#ecfdf5';
  const diffDelBg = isDark ? '#2a1519' : '#fef2f2';
  const diffAdd = isDark ? '#6ee7b7' : '#15803d';
  const diffDel = isDark ? '#fda4af' : '#dc2626';
  const clipId = `clip-v26-three-pane-${theme.slug}`;
  const blurId = `composer-v26-underlay-blur-${theme.slug}`;
  const fadeId = `composer-v26-underlay-fade-${theme.slug}`;

  const railIcons = [
    { ic: ALIGN_ICONS.messageSquareActive, active: true },
    { ic: ALIGN_ICONS.search, active: false },
    { ic: ALIGN_ICONS.inbox, active: false },
    { ic: ALIGN_ICONS.tasks, active: false },
    { ic: ALIGN_ICONS.bot, active: false },
    { ic: ALIGN_ICONS.skills, active: false },
  ]
    .map((item, idx) => {
      const iy = topH + 10 + idx * 44;
      const bar = item.active
        ? `<rect x="2" y="${iy + 8}" width="2.5" height="20" rx="1.25" fill="${theme.text}"/>`
        : '';
      const bg = item.active
        ? `<rect x="6" y="${iy}" width="36" height="36" rx="8" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
        : '';
      return `${bar}${bg}${icon(14, iy + 8, 20, item.active ? theme.text : theme.textMuted, item.ic, 1.8)}`;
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
      done: true,
      meta: 'Done',
      metaColor: theme.successText,
    },
    {
      badge: 'BA',
      tone: theme.badgeTones[0],
      project: 'chovy-ai/batonai',
      title: 'Refactor composer state panels',
      cwd: '~/Desktop/new-multica',
      provider: 'claude',
      selected: false,
      done: false,
      meta: '6m',
      metaColor: theme.textMuted,
    },
    {
      badge: 'CM',
      tone: theme.badgeTones[3],
      project: 'chovy-multica',
      title: 'Verify dark border contrast',
      cwd: '~/Desktop/chovy-multica',
      provider: 'codex',
      selected: false,
      done: false,
      meta: '28m',
      metaColor: theme.textMuted,
    },
  ]
    .map((s, idx) => {
      const cy = sheetY + 90 + idx * 84;
      const bg = s.selected
        ? `<rect x="${sheetX + 6}" y="${cy}" width="${leftW - 12}" height="78" rx="8" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
        : '';
      const prov =
        s.provider === 'claude'
          ? claudeBrandIcon(sheetX + leftW - 30, cy + 52, 16, theme.claude, 1)
          : openaiBrandIcon(sheetX + leftW - 30, cy + 52, 16, theme.openai, 0.9);
      const statusMeta = s.done
        ? `${icon(sheetX + leftW - 60, cy + 12, 14, s.metaColor, ALIGN_ICONS.circleCheck, 1.9)}
           ${text(sheetX + leftW - 14, cy + 23, s.meta, { fill: s.metaColor, size: 11.5, weight: 500, anchor: 'end' })}`
        : text(sheetX + leftW - 14, cy + 23, s.meta, {
            fill: s.metaColor,
            size: 11.5,
            font: MONO,
            anchor: 'end',
          });
      return `${bg}
        <rect x="${sheetX + 14}" y="${cy + 9}" width="20" height="20" rx="5" fill="${s.tone.fill}"/>
        ${text(sheetX + 24, cy + 22.5, s.badge, { fill: s.tone.text, size: 10, weight: 700, font: MONO, anchor: 'middle' })}
        ${text(sheetX + 40, cy + 23, s.project, { fill: theme.textMuted, size: 12 })}
        ${statusMeta}
        ${text(sheetX + 14, cy + 45.5, s.title, { fill: theme.text, size: 13.5, weight: s.selected ? 600 : 500 })}
        ${text(sheetX + 14, cy + 65, s.cwd, { fill: theme.textMuted, size: 12, font: MONO })}
        ${prov}`;
    })
    .join('\n');

  const podW = centerW - 44;
  const podX = centerX + 22;
  const podY = sheetY + sheetH - 128;

  return {
    clipDef: `<clipPath id="${clipId}"><rect x="${sheetX}" y="${sheetY}" width="${sheetW}" height="${sheetH}" rx="10"/></clipPath>
      <filter id="${blurId}" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="5"/></filter>
      <linearGradient id="${fadeId}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${theme.canvas}" stop-opacity="0"/>
        <stop offset="38%" stop-color="${theme.canvas}" stop-opacity="0.72"/>
        <stop offset="100%" stop-color="${theme.canvas}" stop-opacity="0.96"/>
      </linearGradient>`,
    body: `
    <g id="v26_整页三栏对齐实景_${theme.slug}" transform="translate(${x} ${y})">
      <rect x="0" y="0" width="${W}" height="${H}" rx="12" fill="${theme.shell}"/>

      <circle cx="20" cy="20" r="6" fill="#ff5f57"/>
      <circle cx="40" cy="20" r="6" fill="#febc2e"/>
      <circle cx="60" cy="20" r="6" fill="#28c840"/>
      ${icon(84, 12, 16, theme.textMuted, ALIGN_ICONS.panelLeftClose, 1.75)}
      ${icon(114, 12, 16, theme.textMuted, ALIGN_ICONS.chevLeft, 1.8)}
      ${icon(142, 12, 16, theme.textMuted, ALIGN_ICONS.chevRight, 1.8, 0.4)}
      ${renderMergedTabFill(activeTabX, activeTabY, activeTabW, sheetY, theme.canvas, { topRadius: 8, flareRadius: 9 })}
      ${icon(activeTabX + 11, activeTabY + 10, 15, theme.text, ALIGN_ICONS.messageSquareActive, 1.75)}
      ${text(activeTabX + 32, activeTabY + 22, 'Align 3-pane workspace', { fill: theme.text, size: 13, weight: 500 })}
      ${icon(activeTabX + activeTabW - 22, activeTabY + 11.5, 12, theme.textMuted, ALIGN_ICONS.x, 1.8, 0.8)}
      ${icon(412, 12.5, 15, theme.textMuted, ALIGN_ICONS.pencil, 1.8, 0.8)}
      ${text(433, 25, 'New chat', { fill: theme.textMuted, size: 13 })}
      ${icon(506, 12, 16, theme.textMuted, ALIGN_ICONS.plus, 1.8)}

      ${railIcons}
      ${icon(15, H - 34, 18, theme.textMuted, ALIGN_ICONS.settings, 1.75)}

      <g clip-path="url(#${clipId})">
        <rect x="${sheetX}" y="${sheetY}" width="${sheetW}" height="${sheetH}" rx="10" fill="${theme.canvas}"/>

        <rect x="${sheetX}" y="${sheetY}" width="${leftW}" height="${sheetH}" fill="${theme.canvas}"/>
        <line x1="${centerX}" y1="${sheetY}" x2="${centerX}" y2="${sheetY + sheetH}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
        ${text(sheetX + 14, sheetY + 27, 'Conversations', { fill: theme.text, size: 15, weight: 600 })}
        ${icon(centerX - 28, sheetY + 14, 16, theme.textMuted, ALIGN_ICONS.ellipsis, 1.8)}
        <line x1="${centerX}" y1="${sheetY + headerH}" x2="${sheetX + sheetW}" y2="${sheetY + headerH}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

        <rect x="${sheetX + 10}" y="${sheetY + 50}" width="${leftW - 20}" height="32" rx="7" fill="${theme.slug === 'dark' ? theme.popover : theme.secondary}"/>
        ${icon(sheetX + 19, sheetY + 58, 16, theme.textMuted, ALIGN_ICONS.plus, 1.8)}
        ${text(sheetX + 41, sheetY + 71, 'New conversation', { fill: theme.text, size: 14, weight: 500 })}
        ${text(centerX - 18, sheetY + 70.5, '⌘ N', { fill: theme.textMuted, size: 12, font: MONO, anchor: 'end', opacity: '0.8' })}

        ${sessions}

        ${text(sheetX + 16, sheetY + sheetH - 58, 'In progress', { fill: theme.textMuted, size: 12, weight: 500 })}
        ${icon(centerX - 28, sheetY + sheetH - 69, 14, theme.textMuted, ALIGN_ICONS.chevRight, 1.8)}
        <line x1="${sheetX}" y1="${sheetY + sheetH - 40}" x2="${centerX}" y2="${sheetY + sheetH - 40}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
        ${text(sheetX + 16, sheetY + sheetH - 15.5, 'Archived', { fill: theme.textMuted, size: 12.5, weight: 500 })}
        ${text(centerX - 36, sheetY + sheetH - 15.5, '136', { fill: theme.textMuted, size: 11.5, font: MONO, anchor: 'end', opacity: '0.72' })}
        ${icon(centerX - 28, sheetY + sheetH - 27, 14, theme.textMuted, ALIGN_ICONS.chevUp, 1.8, 0.72)}

        <g id="中栏_详情页头_44px">
          <rect x="${centerX + 14}" y="${sheetY + 12}" width="20" height="20" rx="5" fill="${theme.badgeTones[0].fill}"/>
          ${text(centerX + 24, sheetY + 25.5, 'BA', { fill: theme.badgeTones[0].text, size: 10, weight: 700, font: MONO, anchor: 'middle' })}
          ${text(centerX + 42, sheetY + 27, 'Align 3-pane header & resource panel', { fill: theme.text, size: 14, weight: 500 })}

          <rect x="${rightX - 166}" y="${sheetY + 9}" width="86" height="26" rx="7" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
          <circle cx="${rightX - 153}" cy="${sheetY + 22}" r="3.2" fill="${accentText}"/>
          ${text(rightX - 143, sheetY + 26.5, 'Changes', { fill: theme.text, size: 12.5, weight: 500 })}
          ${icon(rightX - 66, sheetY + 14, 16, theme.textMuted, ALIGN_ICONS.ellipsis, 1.8)}
          ${icon(rightX - 32, sheetY + 14, 16, theme.text, ALIGN_ICONS.panelRightClose, 1.75)}
        </g>

        <g id="中栏_对话流实景">
          <line x1="${centerX + 22}" y1="${sheetY + 66}" x2="${centerX + 160}" y2="${sheetY + 66}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
          ${icon(centerX + 170, sheetY + 59.5, 13, theme.textMuted, ALIGN_ICONS.gitFork, 1.8)}
          ${text(centerX + 188, sheetY + 70, 'Forked from "Align UI scale" · Switched to Claude Sonnet 4.6 High', { fill: theme.textMuted, size: 11.5, opacity: '0.84' })}
          <line x1="${rightX - 160}" y1="${sheetY + 66}" x2="${rightX - 22}" y2="${sheetY + 66}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

          <rect x="${centerX + 152}" y="${sheetY + 86}" width="${centerW - 174}" height="62" rx="12" fill="${bubbleBg}"/>
          ${text(centerX + 168, sheetY + 111, 'Align the detail header, side panel, and ⌘K menu with one visual spec.', { fill: theme.text, size: 14 })}
          ${text(centerX + 168, sheetY + 133, 'Remove the redundant working directory button from the detail header.', { fill: theme.text, size: 14 })}

          ${text(centerX + 22, sheetY + 170, 'Worked for 18.2s', { fill: theme.textMuted, size: 12.5 })}
          ${icon(centerX + 132, sheetY + 159, 14, theme.textMuted, ALIGN_ICONS.chevRight, 1.85)}
          <line x1="${centerX + 22}" y1="${sheetY + 179}" x2="${rightX - 22}" y2="${sheetY + 179}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
          ${icon(centerX + 22, sheetY + 188, 14, theme.textMuted, ALIGN_ICONS.wrench, 1.7)}
          ${text(centerX + 42, sheetY + 199, 'Updated header and side panel files and ran typecheck', { fill: theme.textMuted, size: 12.5 })}
          ${text(rightX - 22, sheetY + 199, '22:15', { fill: theme.textMuted, size: 11.5, font: MONO, anchor: 'end', opacity: '0.84' })}

          ${openaiBrandIcon(centerX + 22, sheetY + 224, 24, theme.openai, 0.92)}
          <circle cx="${centerX + 43.5}" cy="${sheetY + 245.5}" r="3.5" fill="${diffAdd}" stroke="${theme.canvas}" stroke-width="1.8"/>
          ${text(centerX + 58, sheetY + 232, 'Verify dark-mode border & overlay contrast', { fill: theme.text, size: 13.5, weight: 500 })}
          ${text(centerX + 58, sheetY + 251, 'Checked light/dark border & overlay pairs and aligned 44px header…', { fill: theme.textMuted, size: 12 })}
          ${text(rightX - 86, sheetY + 241, 'Done', { fill: diffAdd, size: 12, weight: 500, anchor: 'end' })}
          ${text(rightX - 42, sheetY + 241, '22:15', { fill: theme.textMuted, size: 11.5, font: MONO, anchor: 'end', opacity: '0.84' })}
          ${icon(rightX - 34, sheetY + 230, 14, theme.textMuted, ALIGN_ICONS.chevRight, 1.8)}

          ${text(centerX + 22, sheetY + 292, 'Aligned the 3-pane header and shared overlays:', { fill: theme.text, size: 14, weight: 500 })}
          ${text(centerX + 22, sheetY + 316, '• Unified all three top headers to 44px height to remove misalignment;', { fill: theme.text, size: 14 })}
          ${text(centerX + 22, sheetY + 340, '• Simplified detail header to "Changes / … / Right panel toggle";', { fill: theme.text, size: 14 })}
          ${text(centerX + 22, sheetY + 364, '• Switched right panel to underline tabs; see Diff on the right.', { fill: theme.text, size: 14 })}

          ${text(centerX + 22, sheetY + 394, 'Today 22:15', { fill: theme.textMuted, size: 11.5, font: MONO, opacity: '0.84' })}
          ${icon(centerX + 108, sheetY + 383, 14, theme.textMuted, ALIGN_ICONS.copy, 1.75)}
          ${icon(centerX + 132, sheetY + 383, 14, theme.textMuted, ALIGN_ICONS.gitFork, 1.75)}

          <g filter="url(#${blurId})" opacity="0.65">
            ${text(centerX + 22, podY + 8, '• Updated packages/ui/src/tokens.css selection and border opacities;', { fill: theme.textMuted, size: 14 })}
            ${text(centerX + 22, podY + 32, '• Ran pnpm typecheck and unit tests across all routes and components.', { fill: theme.textMuted, size: 14 })}
            <rect x="${centerX + 22}" y="${podY + 46}" width="${centerW - 44}" height="48" rx="8" fill="${codeBg}"/>
          </g>
          <rect x="${centerX}" y="${podY - 36}" width="${centerW}" height="${sheetY + sheetH - (podY - 36)}" fill="url(#${fadeId})"/>
          ${helpers.renderSingleLayerComposerRect(podX, podY, podW, 112, 15, theme)}
          ${text(podX + 16, podY + 30, 'Add follow-up instructions, @ for files or skills, / for commands', { fill: theme.textMuted, size: 14, opacity: '0.78' })}
          ${icon(podX + 14, podY + 72, 16, theme.textMuted, ALIGN_ICONS.plus, 1.85)}
          ${icon(podX + 40, podY + 72, 16, theme.textMuted, ALIGN_ICONS.atSign, 1.8)}
          <rect x="${podX + 66}" y="${podY + 65}" width="208" height="30" rx="8" fill="${theme.selection}" fill-opacity="${theme.selectionSoftOp}"/>
          ${claudeBrandIcon(podX + 75, podY + 72, 16, theme.claude, 1)}
          ${text(podX + 97, podY + 84.5, 'Claude Sonnet 4.6', { fill: theme.text, size: 13.5, weight: 500 })}
          ${text(podX + 231, podY + 84.5, 'High', { fill: theme.textMuted, size: 13 })}
          ${helpers.renderQuotaRing(podX + podW - 60, podY + 80, 0.62, theme, { r: 7.9, strokeW: 2.2, hitR: 14 })}
          <g opacity="0.4">
            <circle cx="${podX + podW - 23}" cy="${podY + 80}" r="15" fill="${theme.actionFill}"/>
            ${icon(podX + podW - 31, podY + 72, 16, theme.actionText, ALIGN_ICONS.arrowUp, 2.2)}
          </g>
        </g>

        <rect x="${rightX}" y="${sheetY}" width="${rightW}" height="${sheetH}" fill="${theme.sidebar}"/>
        <line x1="${rightX}" y1="${sheetY}" x2="${rightX}" y2="${sheetY + sheetH}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
        ${text(rightX + 18, sheetY + 27, 'Changes', { fill: theme.text, size: 13.5, weight: 600 })}
        <rect x="${rightX + 16}" y="${sheetY + 42}" width="58" height="2" rx="1" fill="${theme.text}"/>
        ${text(rightX + 92, sheetY + 27, 'Files', { fill: theme.textMuted, size: 13.5 })}
        ${text(rightX + 142, sheetY + 27, 'Preview', { fill: theme.textMuted, size: 13.5 })}
        ${icon(rightX + rightW - 58, sheetY + 14.5, 15, theme.textMuted, ALIGN_ICONS.plus, 1.8)}
        ${icon(rightX + rightW - 30, sheetY + 14.5, 15, theme.textMuted, ALIGN_ICONS.maximize, 1.75)}

        <rect x="${rightX + 10}" y="${sheetY + 56}" width="${rightW - 20}" height="34" rx="7" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
        ${icon(rightX + 18, sheetY + 66, 14, accentText, ALIGN_ICONS.fileDiff, 1.75)}
        ${text(rightX + 38, sheetY + 77, 'conversation-detail-header.tsx', { fill: theme.text, size: 12, font: MONO, weight: 500 })}
        ${text(rightX + rightW - 48, sheetY + 77, '+14', { fill: diffAdd, size: 11.5, font: MONO, anchor: 'end' })}
        ${text(rightX + rightW - 18, sheetY + 77, '-22', { fill: diffDel, size: 11.5, font: MONO, anchor: 'end' })}

        ${icon(rightX + 18, sheetY + 100, 14, theme.textMuted, ALIGN_ICONS.fileDiff, 1.75)}
        ${text(rightX + 38, sheetY + 111, 'conversation-side-panel.tsx', { fill: theme.textMuted, size: 12, font: MONO })}
        ${text(rightX + rightW - 48, sheetY + 111, '+19', { fill: diffAdd, size: 11.5, font: MONO, anchor: 'end' })}
        ${text(rightX + rightW - 18, sheetY + 111, '-11', { fill: diffDel, size: 11.5, font: MONO, anchor: 'end' })}

        <line x1="${rightX}" y1="${sheetY + 130}" x2="${rightX + rightW}" y2="${sheetY + 130}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

        <rect x="${rightX + 12}" y="${sheetY + 142}" width="${rightW - 24}" height="292" rx="9" fill="${codeBg}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="1"/>
        ${text(rightX + 22, sheetY + 165, '@@ -74,14 +74,8 @@ ConversationDetailHeader', { fill: theme.textMuted, size: 11.5, font: MONO })}
        <rect x="${rightX + 13}" y="${sheetY + 178}" width="${rightW - 26}" height="24" fill="${diffDelBg}"/>
        ${text(rightX + 20, sheetY + 194, '-', { fill: diffDel, size: 11.5, font: MONO })}
        ${text(rightX + 34, sheetY + 194, '{summary?.cwd && <PathText value={cwd} />}', { fill: diffDel, size: 11.5, font: MONO })}
        <rect x="${rightX + 13}" y="${sheetY + 202}" width="${rightW - 26}" height="24" fill="${diffDelBg}"/>
        ${text(rightX + 20, sheetY + 218, '-', { fill: diffDel, size: 11.5, font: MONO })}
        ${text(rightX + 34, sheetY + 218, '<Button aria-label="Choose folder" />', { fill: diffDel, size: 11.5, font: MONO })}
        <rect x="${rightX + 13}" y="${sheetY + 226}" width="${rightW - 26}" height="24" fill="${diffAddBg}"/>
        ${text(rightX + 20, sheetY + 242, '+', { fill: diffAdd, size: 11.5, font: MONO })}
        ${text(rightX + 34, sheetY + 242, '<ChangesToggle hasUnread={hasDiff} />', { fill: diffAdd, size: 11.5, font: MONO })}
        <rect x="${rightX + 13}" y="${sheetY + 250}" width="${rightW - 26}" height="24" fill="${diffAddBg}"/>
        ${text(rightX + 20, sheetY + 266, '+', { fill: diffAdd, size: 11.5, font: MONO })}
        ${text(rightX + 34, sheetY + 266, '<ConversationHeaderMenu onFork={...} />', { fill: diffAdd, size: 11.5, font: MONO })}
        ${text(rightX + 34, sheetY + 292, '<Button aria-label="Close resources">', { fill: theme.textMuted, size: 11.5, font: MONO })}
        ${text(rightX + 48, sheetY + 316, '<PanelRight aria-hidden />', { fill: theme.textMuted, size: 11.5, font: MONO })}
        ${text(rightX + 34, sheetY + 340, '</Button>', { fill: theme.textMuted, size: 11.5, font: MONO })}

        <line x1="${rightX + 12}" y1="${sheetY + 388}" x2="${rightX + rightW - 12}" y2="${sheetY + 388}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
        ${text(rightX + 24, sheetY + 415, 'Open in editor', { fill: accentText, size: 12.5, weight: 500 })}
        ${text(rightX + rightW - 24, sheetY + 415, 'Copy patch', { fill: theme.textMuted, size: 12.5, anchor: 'end' })}
      </g>

      ${renderMergedSheetOutline(sheetX, sheetY, sheetW, sheetH, 10, activeTabX, activeTabY, activeTabW, theme, { topRadius: 8, flareRadius: 9 })}
    </g>
    `,
  };
}

function renderSharedOverlays(x, y, theme, helpers) {
  const { text, icon, MONO } = helpers;
  const isDark = theme.slug === 'dark';
  const cardW = 708;
  const cardH = 356;
  const gap = 24;
  const accentText = isDark ? '#7dd3fc' : '#0369a1';
  const kEsc = alignKbdChip(cardW * 2 + gap - 70, 68, 'ESC', theme, helpers);
  const kCmdN = alignKbdChip(cardW * 2 + gap - 72, 222, '⌘ N', theme, helpers);
  const kCmdB = alignKbdChip(cardW * 2 + gap - 72, 256, '⌘ B', theme, helpers);
  const kArrows = alignKbdChip(cardW + gap + 38, 304, '↑ ↓', theme, helpers);
  const kEnter = alignKbdChip(cardW + gap + 148, 304, '↵', theme, helpers);

  return `
    <g id="v26_通用浮层对齐_${theme.slug}" transform="translate(${x} ${y})">
      <rect x="0" y="0" width="${cardW}" height="${cardH}" rx="12" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
      ${text(18, 27, '05 · Sidebar menu & conversation menu', { fill: theme.text, size: 14, weight: 600 })}
      <line x1="0" y1="42" x2="${cardW}" y2="42" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

      ${helpers.renderPanelSurface(20, 58, 324, 236, 10, theme, 'md')}
      ${text(34, 80, 'Display & filter', { fill: theme.textMuted, size: 12, weight: 500 })}
      <rect x="26" y="90" width="312" height="32" rx="7" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      ${text(36, 110.5, 'Sort: Recently updated', { fill: theme.text, size: 13, weight: 500 })}
      ${icon(314, 98.5, 15, accentText, ALIGN_ICONS.check, 2)}
      ${text(36, 142, 'Filter: All conversations', { fill: theme.text, size: 13 })}
      ${text(312, 142, 'Unread / Source', { fill: theme.textMuted, size: 12, anchor: 'end' })}
      ${icon(318, 131, 14, theme.textMuted, ALIGN_ICONS.chevRight, 1.85)}
      ${text(36, 174, 'Group: By status', { fill: theme.text, size: 13 })}
      ${icon(314, 162, 15, accentText, ALIGN_ICONS.check, 2)}
      <line x1="26" y1="192" x2="338" y2="192" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${text(34, 213, 'Workspace', { fill: theme.textMuted, size: 12, weight: 500 })}
      ${icon(36, 224, 15, theme.textMuted, ALIGN_ICONS.folderPlus, 1.75)}
      ${text(58, 236, 'Add project folder…', { fill: theme.text, size: 13 })}
      ${icon(36, 258, 15, theme.textMuted, ALIGN_ICONS.download, 1.75)}
      ${text(58, 270, 'Import local conversations…', { fill: theme.text, size: 13 })}

      ${helpers.renderPanelSurface(364, 58, 324, 236, 10, theme, 'md')}
      ${text(378, 80, 'Conversation', { fill: theme.textMuted, size: 12, weight: 500 })}
      <rect x="370" y="90" width="312" height="32" rx="7" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      ${icon(380, 98.5, 15, theme.text, ALIGN_ICONS.gitFork, 1.75)}
      ${text(402, 110.5, 'Fork conversation', { fill: theme.text, size: 13, weight: 500 })}
      ${icon(380, 134, 15, theme.textMuted, ALIGN_ICONS.layers, 1.75)}
      ${text(402, 146, 'Compact context', { fill: theme.text, size: 13 })}
      ${text(674, 146, '/compact', { fill: theme.textMuted, size: 12, font: MONO, anchor: 'end' })}
      ${icon(380, 168, 15, theme.textMuted, ALIGN_ICONS.list, 1.75)}
      ${text(402, 180, 'Turn directory', { fill: theme.text, size: 13 })}
      ${icon(380, 202, 15, theme.textMuted, ALIGN_ICONS.pencil, 1.75)}
      ${text(402, 214, 'Rename conversation', { fill: theme.text, size: 13 })}
      <line x1="370" y1="234" x2="682" y2="234" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${icon(380, 256, 15, theme.textMuted, ALIGN_ICONS.archive, 1.75)}
      ${text(402, 268, 'Archive conversation', { fill: theme.text, size: 13 })}

      <rect x="${cardW + gap}" y="0" width="${cardW}" height="${cardH}" rx="12" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
      ${text(cardW + gap + 18, 27, '06 · ⌘K Command palette', { fill: theme.text, size: 14, weight: 600 })}
      <line x1="${cardW + gap}" y1="42" x2="${cardW * 2 + gap}" y2="42" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

      ${helpers.renderPanelSurface(cardW + gap + 24, 58, cardW - 48, 276, 14, theme, 'lg')}
      ${icon(cardW + gap + 38, 70, 16, theme.textMuted, ALIGN_ICONS.search, 1.8)}
      ${text(cardW + gap + 62, 82.5, 'Search conversations, projects, skills, or commands…', { fill: theme.textMuted, size: 13.5 })}
      ${kEsc.svg}
      <line x1="${cardW + gap + 24}" y1="98" x2="${cardW * 2 + gap - 24}" y2="98" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

      ${text(cardW + gap + 38, 120, 'Recent conversations', { fill: theme.textMuted, size: 12, weight: 500 })}
      <rect x="${cardW + gap + 30}" y="128" width="${cardW - 60}" height="32" rx="7" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      ${icon(cardW + gap + 40, 136.5, 15, theme.text, ALIGN_ICONS.messageSquare, 1.75)}
      ${text(cardW + gap + 62, 148.5, 'Align 3-pane header & resource panel', { fill: theme.text, size: 13, weight: 500 })}
      ${text(cardW * 2 + gap - 40, 148.5, 'chovy-ai/batonai', { fill: theme.textMuted, size: 12, font: MONO, anchor: 'end' })}

      ${icon(cardW + gap + 40, 170.5, 15, theme.textMuted, ALIGN_ICONS.messageSquare, 1.75)}
      ${text(cardW + gap + 62, 182.5, 'Refactor composer state panels', { fill: theme.text, size: 13 })}
      ${text(cardW * 2 + gap - 40, 182.5, 'chovy-ai/batonai', { fill: theme.textMuted, size: 12, font: MONO, anchor: 'end' })}

      ${text(cardW + gap + 38, 212, 'Quick actions', { fill: theme.textMuted, size: 12, weight: 500 })}
      ${icon(cardW + gap + 40, 224, 15, theme.textMuted, ALIGN_ICONS.plus, 1.8)}
      ${text(cardW + gap + 62, 236, 'New conversation', { fill: theme.text, size: 13 })}
      ${kCmdN.svg}

      ${icon(cardW + gap + 40, 258, 15, theme.textMuted, ALIGN_ICONS.panelLeftClose, 1.75)}
      ${text(cardW + gap + 62, 270, 'Toggle conversation sidebar', { fill: theme.text, size: 13 })}
      ${kCmdB.svg}

      <line x1="${cardW + gap + 24}" y1="294" x2="${cardW * 2 + gap - 24}" y2="294" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${kArrows.svg}
      ${text(cardW + gap + 38 + kArrows.w + 8, 318, 'Navigate', { fill: theme.textMuted, size: 12 })}
      ${kEnter.svg}
      ${text(cardW + gap + 148 + kEnter.w + 8, 318, 'Open', { fill: theme.textMuted, size: 12 })}
      ${text(cardW * 2 + gap - 40, 318, 'Load more results', { fill: accentText, size: 12, anchor: 'end' })}
    </g>
  `;
}

export function buildPageAlignmentBoardV26(theme, helpers) {
  const { text } = helpers;
  const W = 1440;
  const headerH = 48;
  const threePaneH = 720;
  const gap = 24;
  const overlaysH = 356;
  const totalH = headerH + threePaneH + gap + overlaysH;
  const titleLabel = theme.slug === 'dark' ? 'Dark' : 'Light';
  const threePane = renderActiveThreePane(0, headerH, theme, helpers);

  return {
    clipDef: threePane.clipDef,
    height: totalH,
    body: `
      <g id="v26_整页对齐板标题_${theme.slug}">
        <rect x="0" y="0" width="${W}" height="38" rx="8" fill="${theme.composerTray}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="1"/>
        ${text(16, 24, `Three-Pane Workspace (48 + 276 + 730 + 380 + 6 = 1440) & Shared Overlays · ${titleLabel}`, { fill: theme.text, size: 14, weight: 600 })}
      </g>
      ${threePane.body}
      ${renderSharedOverlays(0, headerH + threePaneH + gap, theme, helpers)}
    `,
  };
}
