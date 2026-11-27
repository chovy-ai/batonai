import { batonIcon, ph } from './baton-icons-svg.mjs';

const STREAM_ICONS = {
  copy: ph('Copy'),
  gitFork: ph('GitFork'),
  quote: ph('Quotes'),
  fileText: ph('FileText'),
  image: ph('ImageSquare'),
  terminal: ph('Terminal'),
  fileDiff: ph('GitDiff'),
  wrench: ph('Wrench'),
  sparkles: ph('Sparkle'),
  shieldAlert: ph('ShieldWarning'),
  helpCircle: ph('Question'),
  gripVertical: ph('DotsSixVertical'),
  alertCircle: ph('WarningCircle'),
  rotateCw: ph('ArrowClockwise'),
  chevRight: ph('CaretRight'),
  chevDown: ph('CaretDown'),
  check: ph('Check'),
  layers: ph('Stack'),
  messageCircle: ph('ChatCircle'),
  list: ph('List'),
  arrowUp: ph('ArrowUp'),
  pencil: ph('PencilSimple'),
  x: ph('X'),
  ellipsis: ph('DotsThree'),
  squareStop: ph('Stop'),
  loaderCircle: batonIcon('LoaderCircle'),
};

function palette(theme) {
  const isDark = theme.slug === 'dark';
  return {
    isDark,
    cardBg: theme.canvas,
    frameBg: theme.shell,
    subtleBg: theme.hover,
    subtleBgOp: theme.hoverOp,
    hoverBgSolid: isDark ? '#181c24' : '#f7f8fa',
    elevatedBg: theme.popover,
    bubbleBg: isDark ? '#171b23' : '#f3f6f9',
    codeBg: isDark ? '#0e1117' : '#f8fafc',
    chipBg: isDark ? '#171b24' : '#f2f5f8',
    highlightBg: isDark ? '#1f2532' : '#eef2f7',
    warnBg: isDark ? '#261e12' : '#fefbf2',
    warnBorder: isDark ? '#f59e0b' : '#d97706',
    warnText: isDark ? '#fbbf24' : '#b45309',
    dangerBg: isDark ? '#271519' : '#fef6f6',
    dangerText: isDark ? '#fda4af' : '#dc2626',
    successText: isDark ? '#6ee7b7' : '#15803d',
    diffAdd: isDark ? '#6ee7b7' : '#15803d',
    diffDel: isDark ? '#fda4af' : '#dc2626',
    accentBg: isDark ? '#132030' : '#edf7fe',
    accentText: isDark ? '#7dd3fc' : '#0369a1',
    railLine: isDark ? '#ffffff' : '#0f1720',
    railLineOp: isDark ? '0.10' : '0.10',
  };
}

function renderCard01(x, y, w, h, theme, helpers) {
  const { text, icon, MONO } = helpers;
  const p = palette(theme);
  const pad = 20;
  const ix = x + pad;
  const iw = w - pad * 2;

  return `
    <g id="v26_对话流01_用户消息与上下文条">
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${p.cardBg}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
      ${text(x + 18, y + 27, '01 · User messages & context', { fill: theme.text, size: 14, weight: 600 })}
      <line x1="${x}" y1="${y + 42}" x2="${x + w}" y2="${y + 42}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

      ${icon(ix, y + 54, 14, p.accentText, STREAM_ICONS.gitFork, 1.85)}
      ${text(ix + 20, y + 65, 'Forked from "Align Devin layout scale"', { fill: theme.textMuted, size: 12, opacity: '0.88' })}
      ${text(ix + 266, y + 65, 'Open source', { fill: p.accentText, size: 12, weight: 500 })}
      ${icon(ix + iw - 150, y + 54, 14, theme.textMuted, STREAM_ICONS.list, 1.75)}
      ${text(ix + iw - 131, y + 65, 'Turns', { fill: theme.textMuted, size: 12, opacity: '0.88' })}
      ${text(ix + iw, y + 65, 'Load earlier', { fill: theme.textMuted, size: 12, anchor: 'end', opacity: '0.88' })}
      <line x1="${ix}" y1="${y + 76}" x2="${ix + iw}" y2="${y + 76}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

      <g id="用户气泡_含引用与附件">
        <rect x="${ix + 64}" y="${y + 92}" width="${iw - 64}" height="114" rx="12" fill="${p.bubbleBg}"/>
        <rect x="${ix + 78}" y="${y + 104}" width="2.5" height="18" rx="1.25" fill="${theme.textMuted}" fill-opacity="0.45"/>
        ${text(ix + 89, y + 117.5, 'Quote: AppTopBar and ConversationRoute share sidebar width…', { fill: theme.textMuted, size: 12 })}

        ${text(ix + 78, y + 148, 'Can you check', { fill: theme.text, size: 14 })}
        ${icon(ix + 180, y + 136, 14, p.accentText, STREAM_ICONS.fileText, 1.75)}
        ${text(ix + 198, y + 148, 'app-top-bar.tsx', { fill: p.accentText, size: 13, weight: 500, font: MONO })}
        ${text(ix + 324, y + 148, 'for the project filter sync issue,', { fill: theme.text, size: 14 })}

        ${text(ix + 78, y + 174, 'and compare', { fill: theme.text, size: 14 })}
        ${icon(ix + 170, y + 162, 14, p.accentText, STREAM_ICONS.image, 1.75)}
        ${text(ix + 188, y + 174, 'dark-diff.png', { fill: p.accentText, size: 13, weight: 500, font: MONO })}
        ${text(ix + 298, y + 174, 'for dark-mode border contrast.', { fill: theme.text, size: 14 })}

        ${text(ix + iw - 28, y + 226, 'Today 22:14', { fill: theme.textMuted, size: 11.5, font: MONO, anchor: 'end', opacity: '0.84' })}
        ${icon(ix + iw - 16, y + 215, 14, theme.textMuted, STREAM_ICONS.copy, 1.75)}
      </g>

      <g id="系统通知分割线">
        <line x1="${ix}" y1="${y + 266}" x2="${ix + iw / 2 - 150}" y2="${y + 266}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
        ${text(ix + iw / 2, y + 270, 'Switched provider · Claude Code / Sonnet 4.6 High', { fill: theme.textMuted, size: 11.5, anchor: 'middle', opacity: '0.84' })}
        <line x1="${ix + iw / 2 + 150}" y1="${y + 266}" x2="${ix + iw}" y2="${y + 266}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

        <line x1="${ix}" y1="${y + 294}" x2="${ix + iw / 2 - 150}" y2="${y + 294}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
        ${text(ix + iw / 2 + 101.5, y + 298, 'Subtask "Check dark border contrast" done', { fill: theme.textMuted, size: 11.5, anchor: 'end', opacity: '0.84' })}
        ${text(ix + iw / 2 + 110.5, y + 298, 'View', { fill: p.accentText, size: 11.5, weight: 500 })}
        <line x1="${ix + iw / 2 + 150}" y1="${y + 294}" x2="${ix + iw}" y2="${y + 294}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      </g>

      <g id="乐观发送态气泡">
        <rect x="${ix + 236}" y="${y + 332}" width="${iw - 236}" height="44" rx="11" fill="${p.bubbleBg}" fill-opacity="0.68"/>
        ${text(ix + 254, y + 359, 'Also run unit tests to confirm they pass.', { fill: theme.text, size: 14, opacity: '0.8' })}
        ${icon(ix + iw - 82, y + 385, 14, p.accentText, STREAM_ICONS.loaderCircle, 2)}
        ${text(ix + iw - 62, y + 396, 'Sending…', { fill: theme.textMuted, size: 11.5 })}

        <rect x="${ix + 212}" y="${y + 416}" width="${iw - 212}" height="44" rx="11" fill="${p.bubbleBg}"/>
        ${text(ix + 230, y + 443, 'Summarize the changes into a commit message.', { fill: theme.text, size: 14 })}
        ${icon(ix + iw - 242, y + 471, 14, p.dangerText, STREAM_ICONS.alertCircle, 1.8)}
        ${text(ix + iw - 222, y + 482, 'Local service disconnected', { fill: p.dangerText, size: 11.5 })}
        ${icon(ix + iw - 52, y + 471.5, 13, theme.text, STREAM_ICONS.rotateCw, 1.8)}
        ${text(ix + iw - 34, y + 482, 'Retry', { fill: theme.text, size: 12, weight: 500 })}
      </g>
    </g>
  `;
}

function renderCard02(x, y, w, h, theme, helpers) {
  const { text, icon, claudeBrandIcon, openaiBrandIcon, MONO } = helpers;
  const p = palette(theme);
  const pad = 20;
  const ix = x + pad;
  const iw = w - pad * 2;
  const railX = ix + 8;

  return `
    <g id="v26_对话流02_智能体工作过程">
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${p.cardBg}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
      ${text(x + 18, y + 27, '02 · Agent activity & subagents', { fill: theme.text, size: 14, weight: 600 })}
      <line x1="${x}" y1="${y + 42}" x2="${x + w}" y2="${y + 42}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

      <g id="工作过程_默认收起态">
        ${text(ix, y + 64, 'Worked for 1m 24s', { fill: theme.textMuted, size: 12.5 })}
        ${icon(ix + 114, y + 53, 14, theme.textMuted, STREAM_ICONS.chevRight, 1.85)}
        <line x1="${ix}" y1="${y + 74}" x2="${ix + iw}" y2="${y + 74}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
        ${icon(ix, y + 84, 14, theme.textMuted, STREAM_ICONS.wrench, 1.7)}
        ${text(ix + 20, y + 95, 'Edited workspace files, ran checks, and searched code', { fill: theme.textMuted, size: 12.5 })}
        ${text(ix + iw, y + 95, '22:15', { fill: theme.textMuted, size: 11.5, font: MONO, anchor: 'end', opacity: '0.84' })}
      </g>

      <g id="工作项_子任务委派双态">
        ${text(ix, y + 124, 'Subagents', { fill: theme.textMuted, size: 12, weight: 500 })}

        ${openaiBrandIcon(ix + 8, y + 148, 24, theme.openai, 0.92)}
        <circle cx="${ix + 29.5}" cy="${y + 169.5}" r="3.5" fill="${p.accentText}" stroke="${p.cardBg}" stroke-width="1.8"/>
        ${text(ix + 44, y + 156, 'Verify dark-mode border contrast across theme tokens', { fill: theme.text, size: 13.5, weight: 500 })}
        ${text(ix + 44, y + 175, 'Checked 12 light/dark border & overlay pairs, summarizing…', { fill: theme.textMuted, size: 12 })}
        ${text(ix + iw - 76, y + 165, 'Running', { fill: p.accentText, size: 12, weight: 500, anchor: 'end' })}
        ${text(ix + iw - 26, y + 165, '22:14', { fill: theme.textMuted, size: 11.5, font: MONO, anchor: 'end', opacity: '0.84' })}
        ${icon(ix + iw - 18, y + 154, 14, theme.textMuted, STREAM_ICONS.chevRight, 1.8)}

        <rect x="${ix}" y="${y + 196}" width="${iw}" height="54" rx="9" fill="${p.subtleBg}" fill-opacity="${p.subtleBgOp}"/>
        ${claudeBrandIcon(ix + 8, y + 211, 24, theme.claude, 1)}
        <circle cx="${ix + 29.5}" cy="${y + 232.5}" r="3.5" fill="${p.warnBorder}" stroke="${p.hoverBgSolid}" stroke-width="1.8"/>
        ${text(ix + 44, y + 219, 'Add Storybook dark visual regression baselines', { fill: theme.text, size: 13.5, weight: 500 })}
        ${text(ix + 44, y + 238, 'Captured light & dark baselines, waiting to overwrite…', { fill: theme.textMuted, size: 12 })}
        ${text(ix + iw - 76, y + 228, 'Needs input', { fill: p.warnText, size: 12, weight: 500, anchor: 'end' })}
        ${text(ix + iw - 26, y + 228, '22:13', { fill: theme.textMuted, size: 11.5, font: MONO, anchor: 'end', opacity: '0.84' })}
        ${icon(ix + iw - 18, y + 217, 14, theme.text, STREAM_ICONS.chevRight, 1.8)}
      </g>

      <line x1="${ix}" y1="${y + 268}" x2="${ix + iw}" y2="${y + 268}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      <g id="工作过程_展开明细态">
        ${text(ix, y + 290, 'Worked for 1m 24s', { fill: theme.textMuted, size: 12.5 })}
        ${icon(ix + 114, y + 279, 14, theme.textMuted, STREAM_ICONS.chevDown, 1.85)}

        <line x1="${railX}" y1="${y + 302}" x2="${railX}" y2="${y + 476}" stroke="${p.railLine}" stroke-opacity="${p.railLineOp}" stroke-width="1"/>

        ${icon(ix + 18, y + 308, 14, theme.textMuted, STREAM_ICONS.sparkles, 1.7)}
        ${text(ix + 38, y + 319, 'Thought', { fill: theme.textMuted, size: 12.5 })}
        ${text(ix + 96, y + 319, 'Trace how ConversationChromeContext passes state…', { fill: theme.textMuted, size: 12.5 })}

        ${icon(ix + 18, y + 340, 14, theme.textMuted, STREAM_ICONS.wrench, 1.7)}
        ${text(ix + 38, y + 351, 'read_file', { fill: theme.textMuted, size: 12.5, font: MONO })}
        ${text(ix + 116, y + 351, 'apps/desktop/src/renderer/app-top-bar.tsx', { fill: theme.textMuted, size: 12.5, font: MONO })}
        ${icon(ix + iw - 16, y + 340, 14, p.successText, STREAM_ICONS.check, 2)}

        ${icon(ix + 18, y + 372, 14, theme.textMuted, STREAM_ICONS.terminal, 1.8)}
        ${text(ix + 38, y + 383, 'pnpm --filter @batonai/desktop test ui-configuration', { fill: theme.textMuted, size: 12.5, font: MONO })}
        ${text(ix + iw, y + 383, 'Passed', { fill: p.successText, size: 12, anchor: 'end' })}
        ${text(ix + 38, y + 405, '✓ ui-configuration-service.test.ts · 1 passed (412ms)', { fill: p.successText, size: 12, font: MONO, opacity: '0.9' })}

        ${icon(ix + 18, y + 428, 14, p.accentText, STREAM_ICONS.fileDiff, 1.75)}
        ${text(ix + 38, y + 439, 'apps/desktop/src/renderer/app-top-bar.tsx', { fill: theme.textMuted, size: 12.5, font: MONO })}
        ${text(ix + iw - 54, y + 439, '+18', { fill: p.diffAdd, size: 12, font: MONO, weight: 600, anchor: 'end' })}
        ${text(ix + iw - 24, y + 439, '-6', { fill: p.diffDel, size: 12, font: MONO, weight: 600, anchor: 'end' })}
        ${icon(ix + iw - 14, y + 428, 14, theme.textMuted, STREAM_ICONS.chevRight, 1.75)}

        ${icon(ix + 18, y + 462, 14, theme.textMuted, STREAM_ICONS.layers, 1.7)}
        ${text(ix + 38, y + 473, 'Compacted conversation context', { fill: theme.textMuted, size: 11.5, opacity: '0.84' })}
      </g>
    </g>
  `;
}

function renderCard03(x, y, w, h, theme, helpers) {
  const { text, icon, MONO } = helpers;
  const p = palette(theme);
  const pad = 20;
  const ix = x + pad;
  const contentW = w - pad * 2 - 28;
  const railX = x + w - 18;

  return `
    <g id="v26_对话流03_智能体回复与划词交互">
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${p.cardBg}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
      ${text(x + 18, y + 27, '03 · Reply stream, code block & turn rail', { fill: theme.text, size: 14, weight: 600 })}
      <line x1="${x}" y1="${y + 42}" x2="${x + w}" y2="${y + 42}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

      <g id="划词悬浮工具条">
        ${helpers.renderPanelSurface(ix + 140, y + 55, 158, 34, 8, theme, 'sm')}
        ${icon(ix + 151, y + 65, 14, theme.textMuted, STREAM_ICONS.copy, 1.8)}
        ${text(ix + 170, y + 76.5, 'Copy', { fill: theme.text, size: 13 })}
        <line x1="${ix + 212}" y1="${y + 62}" x2="${ix + 212}" y2="${y + 82}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
        <rect x="${ix + 218}" y="${y + 59}" width="74" height="26" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
        ${icon(ix + 226, y + 65, 14, theme.text, STREAM_ICONS.quote, 1.8)}
        ${text(ix + 245, y + 76.5, 'Quote', { fill: theme.text, size: 13, weight: 600 })}
      </g>

      <g id="智能体Markdown回复">
        <rect x="${ix + 137}" y="${y + 97}" width="164" height="21" rx="4" fill="${p.highlightBg}"/>
        ${text(ix, y + 112, 'Fixed filter sync and subtle surface contrast across themes:', { fill: theme.text, size: 14.5, weight: 500 })}
        ${text(ix, y + 139, '1. Persist and reset projectFilter centrally in context state,', { fill: theme.text, size: 14.5 })}
        ${text(ix, y + 165, '2. See', { fill: theme.text, size: 14.5 })}
        ${icon(ix + 48, y + 153, 14, p.accentText, STREAM_ICONS.fileText, 1.8)}
        ${text(ix + 67, y + 165, 'app-top-bar.tsx:42', { fill: p.accentText, size: 13, font: MONO })}
        ${text(ix + 216, y + 165, '— click to open in side panel.', { fill: theme.text, size: 14.5 })}

        <rect x="${ix}" y="${y + 185}" width="${contentW}" height="114" rx="8" fill="${p.codeBg}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="1"/>
        ${text(ix + 12, y + 206, 'typescript · app-top-bar.tsx', { fill: theme.textMuted, size: 12, font: MONO })}
        ${icon(ix + contentW - 26, y + 194, 14, theme.textMuted, STREAM_ICONS.copy, 1.8)}
        <line x1="${ix}" y1="${y + 216}" x2="${ix + contentW}" y2="${y + 216}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

        ${text(ix + 12, y + 239, 'const handleFilterChange = usePersistCallback((next?: string) => {', { fill: theme.text, size: 13, font: MONO })}
        ${text(ix + 26, y + 261, 'chrome.setProjectFilter(next);', { fill: p.accentText, size: 13, font: MONO })}
        ${text(ix + 12, y + 283, '});', { fill: theme.text, size: 13, font: MONO })}

        ${text(ix, y + 328, 'Today 22:15', { fill: theme.textMuted, size: 11.5, font: MONO, opacity: '0.84' })}
        ${icon(ix + 88, y + 317, 14, theme.textMuted, STREAM_ICONS.copy, 1.75)}
        ${icon(ix + 112, y + 317, 14, theme.textMuted, STREAM_ICONS.gitFork, 1.75)}
      </g>

      <line x1="${ix}" y1="${y + 362}" x2="${ix + contentW}" y2="${y + 362}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      <g id="回合状态尾标">
        ${icon(ix, y + 387, 14, p.accentText, STREAM_ICONS.loaderCircle, 2)}
        ${text(ix + 20, y + 398, 'Generating reply…', { fill: theme.textMuted, size: 12 })}

        ${icon(ix, y + 427, 14, p.dangerText, STREAM_ICONS.alertCircle, 1.8)}
        ${text(ix + 20, y + 438, 'Turn interrupted · Local process canceled', { fill: p.dangerText, size: 12.5 })}
        ${text(ix + contentW, y + 438, 'Continue', { fill: theme.text, size: 12.5, weight: 500, anchor: 'end' })}
      </g>

      <g id="右侧回合刻度轨">
        <rect x="${railX - 8}" y="${y + 298}" width="10" height="2" rx="1" fill="${theme.textMuted}" fill-opacity="0.35"/>
        <rect x="${railX - 8}" y="${y + 314}" width="10" height="2" rx="1" fill="${theme.textMuted}" fill-opacity="0.35"/>
        <rect x="${railX - 12}" y="${y + 330}" width="14" height="2.5" rx="1.25" fill="${theme.text}"/>
        <rect x="${railX - 8}" y="${y + 346}" width="10" height="2" rx="1" fill="${theme.textMuted}" fill-opacity="0.35"/>
        <rect x="${railX - 8}" y="${y + 362}" width="10" height="2" rx="1" fill="${theme.textMuted}" fill-opacity="0.35"/>
        ${helpers.renderPanelSurface(railX - 258, y + 306, 238, 52, 9, theme, 'sm')}
        ${text(railX - 246, y + 326, 'Fix top project filter sync', { fill: theme.text, size: 12.5, weight: 600 })}
        ${text(railX - 246, y + 346, 'Unified context persistence & reset…', { fill: theme.textMuted, size: 11.5 })}
      </g>
    </g>
  `;
}

function renderCard04(x, y, w, h, theme, helpers) {
  const { text, icon, MONO } = helpers;
  const p = palette(theme);
  const pad = 20;
  const ix = x + pad;
  const iw = w - pad * 2;

  return `
    <g id="v26_对话流04_授权追问与消息队列">
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${p.cardBg}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
      ${text(x + 18, y + 27, '04 · Approvals, questions & queue', { fill: theme.text, size: 14, weight: 600 })}
      <line x1="${x}" y1="${y + 42}" x2="${x + w}" y2="${y + 42}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

      <g id="人机协同_授权审批卡">
        ${icon(ix, y + 58, 14, p.warnText, STREAM_ICONS.shieldAlert, 1.85)}
        ${text(ix + 20, y + 69, 'Run', { fill: p.warnText, size: 12.5, weight: 500 })}
        ${text(ix + 52, y + 69, '$ git push -u origin codex/devin-ui-arch', { fill: theme.text, size: 12, font: MONO })}
        ${text(ix + iw - 48, y + 69, 'Allow once', { fill: theme.text, size: 12.5, weight: 600, anchor: 'end' })}
        ${text(ix + iw, y + 69, 'Deny', { fill: theme.textMuted, size: 12.5, anchor: 'end' })}

        ${icon(ix, y + 94, 14, p.warnText, STREAM_ICONS.shieldAlert, 1.85)}
        ${text(ix + 20, y + 105, 'Write', { fill: p.warnText, size: 12.5, weight: 500 })}
        ${text(ix + 60, y + 105, 'apps/desktop/src/renderer/app-top-bar.tsx', { fill: theme.text, size: 12, font: MONO })}
        <rect x="${ix + iw - 122}" y="${y + 89}" width="82" height="24" rx="6" fill="${p.subtleBg}" fill-opacity="${p.subtleBgOp}"/>
        ${text(ix + iw - 48, y + 105, 'Allow once', { fill: theme.text, size: 12.5, weight: 600, anchor: 'end' })}
        ${text(ix + iw, y + 105, 'Deny', { fill: theme.textMuted, size: 12.5, anchor: 'end' })}
      </g>

      <line x1="${ix}" y1="${y + 128}" x2="${ix + iw}" y2="${y + 128}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

      <g id="人机协同_结构化追问">
        ${icon(ix, y + 142, 15, theme.textMuted, STREAM_ICONS.helpCircle, 1.8)}
        ${text(ix + 21, y + 154, 'Default display for agent activity?', { fill: theme.text, size: 13.5, weight: 600 })}
        ${text(ix + iw, y + 154, 'Press number or click', { fill: theme.textMuted, size: 11.5, anchor: 'end', opacity: '0.78' })}

        <rect x="${ix}" y="${y + 168}" width="${iw}" height="36" rx="7" fill="${p.subtleBg}" fill-opacity="${p.subtleBgOp}"/>
        <rect x="${ix + 9}" y="${y + 176}" width="20" height="20" rx="5" fill="${theme.actionFill}"/>
        ${text(ix + 19, y + 190, '1', { fill: theme.actionText, size: 11.5, weight: 600, font: MONO, anchor: 'middle' })}
        ${text(ix + 38, y + 190, 'Collapse to summary', { fill: theme.text, size: 13, weight: 600 })}
        ${text(ix + 188, y + 190, 'Keep subagents visible; click to expand', { fill: theme.textMuted, size: 12 })}
        ${text(ix + iw - 30, y + 190, 'Recommended', { fill: theme.textMuted, size: 11.5, anchor: 'end' })}
        ${icon(ix + iw - 22, y + 179, 14, theme.text, STREAM_ICONS.check, 2)}

        <rect x="${ix + 9}" y="${y + 216}" width="20" height="20" rx="5" fill="none" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="1"/>
        ${text(ix + 19, y + 230, '2', { fill: theme.textMuted, size: 11.5, font: MONO, anchor: 'middle' })}
        ${text(ix + 38, y + 230, 'Always expand details', { fill: theme.text, size: 13 })}
        ${text(ix + 188, y + 230, 'Stream every thought and tool log live', { fill: theme.textMuted, size: 12 })}

        ${text(ix + 10, y + 268, 'Or type additional notes…', { fill: theme.textMuted, size: 12, opacity: '0.72' })}
        ${text(ix + iw - 82, y + 268, 'Skip', { fill: theme.textMuted, size: 12.5, anchor: 'end' })}
        ${text(ix + iw, y + 268, 'Confirm ↵', { fill: theme.text, size: 12.5, weight: 600, anchor: 'end' })}
      </g>

      <line x1="${ix}" y1="${y + 292}" x2="${ix + iw}" y2="${y + 292}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

      <g id="流底排队气泡_T3交互">
        ${icon(ix, y + 313, 14, theme.textMuted, STREAM_ICONS.loaderCircle, 2)}
        ${text(ix + 20, y + 324, 'Background subtask running', { fill: theme.text, size: 12.5 })}
        ${icon(ix + iw - 94, y + 313, 14, theme.textMuted, STREAM_ICONS.squareStop, 1.8)}
        ${text(ix + iw, y + 324, 'Stop subtask', { fill: theme.textMuted, size: 12, anchor: 'end' })}

        <line x1="${ix}" y1="${y + 344}" x2="${ix + iw}" y2="${y + 344}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

        ${text(ix, y + 372, 'Stream-bottom queue', { fill: theme.textMuted, size: 11.5, weight: 500 })}
        ${text(ix, y + 390, 'Drag grip · ⋯ ↑↓ / Side', { fill: theme.textMuted, size: 11, opacity: '0.84' })}

        ${icon(ix + iw - 446, y + 365, 13, theme.textMuted, STREAM_ICONS.gripVertical, 1.75, 0.72)}
        <rect x="${ix + iw - 428}" y="${y + 354}" width="428" height="36" rx="11" fill="${p.bubbleBg}" fill-opacity="${p.isDark ? '0.62' : '0.52'}" stroke="${theme.borderControl}" stroke-opacity="${p.isDark ? '0.28' : '0.26'}" stroke-width="1" stroke-dasharray="4.5 3.5"/>
        ${text(ix + iw - 414, y + 376.5, 'Verify zero focus outline on composer and inline inputs', { fill: theme.text, size: 12.5 })}
        ${icon(ix + iw - 156, y + 396, 12, theme.textMuted, STREAM_ICONS.arrowUp, 1.9)}
        ${text(ix + iw - 141, y + 406, 'Send now', { fill: theme.textMuted, size: 11.5 })}
        ${icon(ix + iw - 74, y + 395.5, 13, theme.textMuted, STREAM_ICONS.pencil, 1.8)}
        ${icon(ix + iw - 46, y + 395.5, 13, theme.textMuted, STREAM_ICONS.x, 1.85)}
        ${icon(ix + iw - 18, y + 395.5, 13, theme.textMuted, STREAM_ICONS.ellipsis, 1.85)}

        ${text(ix, y + 436, 'In-place edit highlight', { fill: p.accentText, size: 11.5, weight: 500 })}
        ${text(ix, y + 454, 'Re-send updates same slot', { fill: theme.textMuted, size: 11, opacity: '0.84' })}

        <rect x="${ix + iw - 428}" y="${y + 420}" width="428" height="36" rx="11" fill="${p.accentBg}" fill-opacity="${p.isDark ? '0.38' : '0.42'}" stroke="${p.accentText}" stroke-opacity="${p.isDark ? '0.84' : '0.72'}" stroke-width="1.2" stroke-dasharray="4.5 3.5"/>
        ${text(ix + iw - 414, y + 442.5, 'Finally run pnpm typecheck and summarize results', { fill: theme.text, size: 12.5 })}
        ${text(ix + iw - 190, y + 472, '13:29', { fill: theme.textMuted, size: 11.5, font: MONO, anchor: 'end', opacity: '0.82' })}
        ${text(ix + iw - 50, y + 472, 'Editing in the composer', { fill: theme.text, size: 11.5, weight: 500, anchor: 'end' })}
        ${text(ix + iw, y + 472, 'Cancel', { fill: theme.text, size: 11.5, weight: 500, anchor: 'end' })}
      </g>
    </g>
  `;
}

export function buildConversationStreamBoardV26(theme, helpers) {
  const { text } = helpers;
  const W = 1440;
  const cardW = 708;
  const gap = 24;
  const headerH = 48;
  const row0H = 520;
  const row1H = 500;
  const totalH = headerH + row0H + gap + row1H;
  const titleLabel = theme.slug === 'dark' ? 'Dark' : 'Light';

  return {
    height: totalH,
    body: `
      <g id="v26_对话流元素板标题_${theme.slug}">
        <rect x="0" y="0" width="${W}" height="38" rx="8" fill="${theme.composerTray}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="1"/>
        ${text(16, 24, `Conversation Stream Elements (14.5px Prose · 12.5px Tools · 11.5px Meta) · ${titleLabel}`, { fill: theme.text, size: 14, weight: 600 })}
      </g>
      <g transform="translate(0 ${headerH})">
        ${renderCard01(0, 0, cardW, row0H, theme, helpers)}
        ${renderCard02(cardW + gap, 0, cardW, row0H, theme, helpers)}
        ${renderCard03(0, row0H + gap, cardW, row1H, theme, helpers)}
        ${renderCard04(cardW + gap, row0H + gap, cardW, row1H, theme, helpers)}
      </g>
    `,
  };
}
