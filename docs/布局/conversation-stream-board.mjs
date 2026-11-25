import { ph } from './phosphor-svg.mjs';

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
  squareStop: ph('Stop'),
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

// 01 · 顶部上下文、用户气泡、发送态与系统通知
function renderCard01(x, y, w, h, theme, helpers) {
  const { text, icon, MONO } = helpers;
  const p = palette(theme);
  const pad = 18;
  const ix = x + pad;
  const iw = w - pad * 2;

  return `
    <g id="对话流01_用户消息与上下文条">
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${p.cardBg}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
      ${text(x + 16, y + 25, '01 · User messages & context', { fill: theme.text, size: 12.5, weight: 600 })}
      <line x1="${x}" y1="${y + 38}" x2="${x + w}" y2="${y + 38}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

      <!-- 顶部单行轻量上下文细条 -->
      ${icon(ix, y + 52.5, 9, p.accentText, STREAM_ICONS.gitFork, 1.85)}
      <text x="${ix + 12}" y="${y + 59.5}" fill="${theme.textMuted}" fill-opacity="0.84" font-family="-apple-system, BlinkMacSystemFont, Inter, Helvetica Neue, Arial, sans-serif" font-size="8">Forked from &quot;Align Devin layout scale&quot;<tspan dx="6" fill="${p.accentText}" fill-opacity="1" font-weight="500">Open source</tspan></text>
      ${icon(ix + iw - 108, y + 52.5, 9, theme.textMuted, STREAM_ICONS.list, 1.75)}
      ${text(ix + iw - 96, y + 59.5, 'Turns', { fill: theme.textMuted, size: 8, opacity: '0.84' })}
      ${text(ix + iw, y + 59.5, 'Load earlier', { fill: theme.textMuted, size: 8, anchor: 'end', opacity: '0.84' })}
      <line x1="${ix}" y1="${y + 66}" x2="${ix + iw}" y2="${y + 66}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

      <!-- 右对齐用户气泡（无边框柔底 + 12px 正文 + 内联文件链接蓝色无 @） -->
      <g id="用户气泡_含引用与附件">
        <rect x="${ix + 96}" y="${y + 80}" width="${iw - 96}" height="92" rx="11" fill="${p.bubbleBg}"/>
        <!-- 内嵌引用块（10px） -->
        <rect x="${ix + 109}" y="${y + 91}" width="2" height="15" rx="1" fill="${theme.textMuted}" fill-opacity="0.45"/>
        ${text(ix + 118, y + 102, 'Quote: AppTopBar and ConversationRoute share sidebar width…', { fill: theme.textMuted, size: 10 })}
        <!-- 正文 + 内联文件/图片链接（无 @、无背景、蓝色） -->
        ${text(ix + 109, y + 128, 'Can you check', { fill: theme.text, size: 12 })}
        ${icon(ix + 195, y + 118.5, 11, p.accentText, STREAM_ICONS.fileText, 1.75)}
        ${text(ix + 209, y + 128, 'app-top-bar.tsx', { fill: p.accentText, size: 11.5, weight: 500, font: MONO })}
        ${text(ix + 318, y + 128, 'for the project filter sync issue,', { fill: theme.text, size: 12 })}

        ${text(ix + 109, y + 150, 'and compare', { fill: theme.text, size: 12 })}
        ${icon(ix + 186, y + 140.5, 11, p.accentText, STREAM_ICONS.image, 1.75)}
        ${text(ix + 200, y + 150, 'dark-diff.png', { fill: p.accentText, size: 11.5, weight: 500, font: MONO })}
        ${text(ix + 296, y + 150, 'for dark-mode border contrast.', { fill: theme.text, size: 12 })}

        <!-- 悬停操作底栏（9px 时间 + 纯图标） -->
        ${text(ix + iw - 28, y + 188, 'Today 22:14', { fill: theme.textMuted, size: 9, font: MONO, anchor: 'end', opacity: '0.82' })}
        ${icon(ix + iw - 19, y + 179.5, 10.5, theme.textMuted, STREAM_ICONS.copy, 1.75)}
      </g>

      <!-- 居中系统元信息分割线 -->
      <g id="系统通知分割线">
        <line x1="${ix}" y1="${y + 232}" x2="${ix + 172}" y2="${y + 232}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
        ${text(ix + iw / 2, y + 234.5, 'Switched provider · Claude Code / Sonnet 4.6 High', { fill: theme.textMuted, size: 8, anchor: 'middle', opacity: '0.82' })}
        <line x1="${ix + iw - 172}" y1="${y + 232}" x2="${ix + iw}" y2="${y + 232}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

        <line x1="${ix}" y1="${y + 254}" x2="${ix + 176}" y2="${y + 254}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
        <text x="${ix + iw / 2}" y="${y + 256.5}" fill="${theme.textMuted}" fill-opacity="0.82" font-family="-apple-system, BlinkMacSystemFont, Inter, Helvetica Neue, Arial, sans-serif" font-size="8" text-anchor="middle">Subtask &quot;Check dark border contrast&quot; done<tspan dx="6" fill="${p.accentText}" fill-opacity="1" font-weight="500">View</tspan></text>
        <line x1="${ix + iw - 176}" y1="${y + 254}" x2="${ix + iw}" y2="${y + 254}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      </g>

      <!-- 发送态对比（无边框柔底气泡 · 12px 正文 + 9px 状态元信息） -->
      <g id="乐观发送态气泡">
        <rect x="${ix + 266}" y="${y + 284}" width="${iw - 266}" height="35" rx="10" fill="${p.bubbleBg}" fill-opacity="0.68"/>
        ${text(ix + 280, y + 305.5, 'Also run unit tests to confirm they pass.', { fill: theme.text, size: 12, opacity: '0.78' })}
        <circle cx="${ix + iw - 54}" cy="${y + 332}" r="3.5" fill="none" stroke="${p.accentText}" stroke-width="1.4" stroke-dasharray="12 8"/>
        ${text(ix + iw - 45, y + 335, 'Sending…', { fill: theme.textMuted, size: 9 })}

        <rect x="${ix + 244}" y="${y + 354}" width="${iw - 244}" height="35" rx="10" fill="${p.bubbleBg}"/>
        ${text(ix + 258, y + 375.5, 'Summarize the changes into a commit message.', { fill: theme.text, size: 12 })}
        ${icon(ix + iw - 180, y + 400, 10, p.dangerText, STREAM_ICONS.alertCircle, 1.8)}
        ${text(ix + iw - 166, y + 408, 'Local service disconnected', { fill: p.dangerText, size: 9 })}
        ${icon(ix + iw - 38, y + 400.5, 9.5, theme.text, STREAM_ICONS.rotateCw, 1.8)}
        ${text(ix + iw - 25, y + 408, 'Retry', { fill: theme.text, size: 9, weight: 500 })}
      </g>
    </g>
  `;
}

// 02 · 智能体工作过程（思考、命令、文件改动、工具、压缩与子任务委派）
function renderCard02(x, y, w, h, theme, helpers) {
  const { text, icon, claudeBrandIcon, openaiBrandIcon, MONO } = helpers;
  const p = palette(theme);
  const pad = 18;
  const ix = x + pad;
  const iw = w - pad * 2;
  const railX = ix + 8;

  return `
    <g id="对话流02_智能体工作过程">
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${p.cardBg}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
      ${text(x + 16, y + 25, '02 · Agent activity & subagents', { fill: theme.text, size: 12.5, weight: 600 })}
      <line x1="${x}" y1="${y + 38}" x2="${x + w}" y2="${y + 38}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

      <!-- A. 默认态：工具调用自动收起为两行极简摘要 -->
      <g id="工作过程_默认收起态">
        ${text(ix, y + 54, 'Worked for 1m 24s', { fill: theme.textMuted, size: 10 })}
        ${icon(ix + 90, y + 46, 10, theme.textMuted, STREAM_ICONS.chevRight, 1.85)}
        <line x1="${ix}" y1="${y + 60}" x2="${ix + iw}" y2="${y + 60}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
        ${icon(ix, y + 66.5, 10, theme.textMuted, STREAM_ICONS.wrench, 1.7)}
        ${text(ix + 14, y + 75, 'Edited workspace files, ran checks, and searched code', { fill: theme.textMuted, size: 10 })}
        ${text(ix + iw, y + 75, '22:15', { fill: theme.textMuted, size: 9, font: MONO, anchor: 'end', opacity: '0.82' })}
      </g>

      <!-- B. 子智能体执行 -->
      <g id="工作项_子任务委派双态">
        ${text(ix, y + 100, 'Subagents', { fill: theme.textMuted, size: 9.5, weight: 500 })}

        <!-- 第 1 条：默认态 -->
        ${openaiBrandIcon(ix + 8, y + 119, 22, theme.openai, 0.92)}
        <circle cx="${ix + 27.5}" cy="${y + 138.5}" r="3.2" fill="${p.accentText}" stroke="${p.cardBg}" stroke-width="1.8"/>
        ${text(ix + 38, y + 126, 'Verify dark-mode border contrast across theme tokens', { fill: theme.text, size: 11.5, weight: 500 })}
        ${text(ix + 38, y + 141, 'Checked 12 light/dark border & overlay pairs, summarizing…', { fill: theme.textMuted, size: 10 })}
        ${text(ix + iw - 52, y + 133.5, 'Running', { fill: p.accentText, size: 9.5, weight: 500, anchor: 'end' })}
        ${text(ix + iw - 18, y + 133.5, '22:14', { fill: theme.textMuted, size: 9, font: MONO, anchor: 'end', opacity: '0.82' })}
        ${icon(ix + iw - 11, y + 125, 10.5, theme.textMuted, STREAM_ICONS.chevRight, 1.8)}

        <!-- 第 2 条：Hover 态 -->
        <rect x="${ix}" y="${y + 158}" width="${iw}" height="46" rx="9" fill="${p.subtleBg}" fill-opacity="${p.subtleBgOp}"/>
        ${claudeBrandIcon(ix + 8, y + 170, 22, theme.claude, 1)}
        <circle cx="${ix + 27.5}" cy="${y + 189.5}" r="3.2" fill="${p.warnBorder}" stroke="${p.hoverBgSolid}" stroke-width="1.8"/>
        ${text(ix + 38, y + 177, 'Add Storybook dark visual regression baselines', { fill: theme.text, size: 11.5, weight: 500 })}
        ${text(ix + 38, y + 192, 'Captured light & dark baselines, waiting to overwrite snapshots…', { fill: theme.textMuted, size: 10 })}
        ${text(ix + iw - 58, y + 184.5, 'Needs input', { fill: p.warnText, size: 9.5, weight: 500, anchor: 'end' })}
        ${text(ix + iw - 22, y + 184.5, '22:13', { fill: theme.textMuted, size: 9, font: MONO, anchor: 'end', opacity: '0.82' })}
        ${icon(ix + iw - 16, y + 176, 10.5, theme.text, STREAM_ICONS.chevRight, 1.8)}
      </g>

      <!-- C. 展开明细态 -->
      <line x1="${ix}" y1="${y + 224}" x2="${ix + iw}" y2="${y + 224}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      <g id="工作过程_展开明细态">
        ${text(ix, y + 240, 'Worked for 1m 24s', { fill: theme.textMuted, size: 10 })}
        ${icon(ix + 90, y + 232, 10, theme.textMuted, STREAM_ICONS.chevDown, 1.85)}

        <line x1="${railX}" y1="${y + 248}" x2="${railX}" y2="${y + 346}" stroke="${p.railLine}" stroke-opacity="${p.railLineOp}" stroke-width="1"/>

        <!-- 思考过程（10px 工具调用 · 17px 紧凑行距） -->
        ${icon(ix + 16, y + 250.5, 9.5, theme.textMuted, STREAM_ICONS.sparkles, 1.7)}
        ${text(ix + 29, y + 258.5, 'Thought', { fill: theme.text, size: 10, weight: 500 })}
        ${text(ix + 75, y + 258.5, 'Trace how ConversationChromeContext passes state…', { fill: theme.textMuted, size: 10 })}

        <!-- 工具调用（10px） -->
        ${icon(ix + 16, y + 267.5, 9.5, theme.textMuted, STREAM_ICONS.wrench, 1.7)}
        ${text(ix + 29, y + 275.5, 'read_file', { fill: theme.text, size: 10, font: MONO, weight: 500 })}
        ${text(ix + 90, y + 275.5, 'apps/desktop/src/renderer/app-top-bar.tsx', { fill: theme.textMuted, size: 10, font: MONO })}
        ${icon(ix + iw - 10, y + 267.5, 9.5, p.successText, STREAM_ICONS.check, 2)}

        <!-- 运行命令（无背景无边框 · 紧凑输出行） -->
        ${icon(ix + 16, y + 284.5, 9.5, theme.textMuted, STREAM_ICONS.terminal, 1.8)}
        ${text(ix + 29, y + 292.5, 'pnpm --filter @batonai/desktop test ui-configuration', { fill: theme.text, size: 10, font: MONO, weight: 500 })}
        ${text(ix + iw, y + 292.5, 'Passed', { fill: p.successText, size: 9.5, anchor: 'end' })}
        ${text(ix + 29, y + 307.5, '✓ ui-configuration-service.test.ts · 1 passed (412ms)', { fill: p.successText, size: 9.5, font: MONO, opacity: '0.9' })}

        <!-- 文件改动（10px） -->
        ${icon(ix + 16, y + 318.5, 9.5, p.accentText, STREAM_ICONS.fileDiff, 1.75)}
        ${text(ix + 29, y + 326.5, 'apps/desktop/src/renderer/app-top-bar.tsx', { fill: theme.text, size: 10, font: MONO })}
        ${text(ix + iw - 42, y + 326.5, '+18', { fill: p.diffAdd, size: 9.5, font: MONO, weight: 600, anchor: 'end' })}
        ${text(ix + iw - 19, y + 326.5, '-6', { fill: p.diffDel, size: 9.5, font: MONO, weight: 600, anchor: 'end' })}
        ${icon(ix + iw - 10, y + 318.5, 9.5, theme.textMuted, STREAM_ICONS.chevRight, 1.75)}

        <!-- 整理上下文（8px 系统元信息） -->
        ${icon(ix + 16, y + 336, 9, theme.textMuted, STREAM_ICONS.layers, 1.7)}
        ${text(ix + 29, y + 343.5, 'Compacted conversation context', { fill: theme.textMuted, size: 8, opacity: '0.84' })}
      </g>
    </g>
  `;
}

// 03 · 智能体回复、Markdown/代码、划词浮条与右侧回合导航轨道
function renderCard03(x, y, w, h, theme, helpers) {
  const { text, icon, MONO } = helpers;
  const p = palette(theme);
  const pad = 18;
  const ix = x + pad;
  const contentW = w - pad * 2 - 26;
  const railX = x + w - 18;

  return `
    <g id="对话流03_智能体回复与划词交互">
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${p.cardBg}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
      ${text(x + 16, y + 25, '03 · Reply stream, code block & turn rail', { fill: theme.text, size: 12.5, weight: 600 })}
      <line x1="${x}" y1="${y + 38}" x2="${x + w}" y2="${y + 38}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

      <!-- 划词悬浮工具条（仅复制 / 引用，中性单色克制高亮，无蓝色、无侧边） -->
      <g id="划词悬浮工具条">
        ${helpers.renderPanelSurface(ix + 116, y + 50, 126, 28, 8, theme, 'sm')}
        ${icon(ix + 125, y + 58.5, 11, theme.textMuted, STREAM_ICONS.copy, 1.8)}
        ${text(ix + 140, y + 67.5, 'Copy', { fill: theme.text, size: 11 })}
        <line x1="${ix + 174}" y1="${y + 56}" x2="${ix + 174}" y2="${y + 72}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
        <rect x="${ix + 178}" y="${y + 53}" width="60" height="22" rx="5" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
        ${icon(ix + 185, y + 58.5, 11, theme.text, STREAM_ICONS.quote, 1.8)}
        ${text(ix + 200, y + 67.5, 'Quote', { fill: theme.text, size: 11, weight: 600 })}
      </g>

      <!-- 正文段落（12px 一级字阶 · 默认无底无框，Hover 显极轻背景） -->
      <g id="智能体Markdown回复">
        ${text(ix, y + 102, 'Fixed the sync issue between top project filter and active thread:', { fill: theme.text, size: 12, weight: 500 })}
        <rect x="${ix + 96}" y="${y + 113}" width="222" height="17" rx="3" fill="${p.highlightBg}"/>
        ${text(ix, y + 125.5, '1. Persist and reset projectFilter centrally in context state,', { fill: theme.text, size: 12 })}
        ${text(ix, y + 147.5, '2. See', { fill: theme.text, size: 12 })}
        ${icon(ix + 40, y + 138.5, 10.5, p.accentText, STREAM_ICONS.fileText, 1.8)}
        ${text(ix + 54, y + 147, 'app-top-bar.tsx:42', { fill: p.accentText, size: 10.5, font: MONO })}
        ${text(ix + 174, y + 147.5, '— click to open in side panel.', { fill: theme.text, size: 12 })}

        <!-- 无底无框代码块（纯排版 + 顶部元信息与纯图标复制，Hover 显极轻背景） -->
        ${text(ix, y + 183, 'typescript · app-top-bar.tsx', { fill: theme.textMuted, size: 10, font: MONO })}
        ${icon(ix + contentW - 14, y + 174, 11, theme.textMuted, STREAM_ICONS.copy, 1.8)}
        <line x1="${ix}" y1="${y + 192}" x2="${ix + contentW}" y2="${y + 192}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

        ${text(ix, y + 212, 'const handleFilterChange = usePersistCallback((next?: string) => {', { fill: theme.text, size: 11, font: MONO })}
        ${text(ix, y + 230, '  chrome.setProjectFilter(next);', { fill: p.accentText, size: 11, font: MONO })}
        ${text(ix, y + 248, '});', { fill: theme.text, size: 11, font: MONO })}

        <!-- 回复底部操作栏（9px 时间 + 纯图标按钮，不带文字） -->
        ${text(ix, y + 286, 'Today 22:15', { fill: theme.textMuted, size: 9, font: MONO, opacity: '0.82' })}
        ${icon(ix + 68, y + 277, 11, theme.textMuted, STREAM_ICONS.copy, 1.75)}
        ${icon(ix + 88, y + 277, 11, theme.textMuted, STREAM_ICONS.gitFork, 1.75)}
      </g>

      <!-- 回合尾标状态对比（全程无底无框无竖线 · 9px 生成态 + 10.5px 中断提示） -->
      <line x1="${ix}" y1="${y + 312}" x2="${ix + contentW}" y2="${y + 312}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      <g id="回合状态尾标">
        <circle cx="${ix + 5.5}" cy="${y + 338}" r="3.8" fill="none" stroke="${p.accentText}" stroke-width="1.5" stroke-dasharray="14 9"/>
        ${text(ix + 15, y + 341, 'Generating reply…', { fill: theme.textMuted, size: 9 })}

        ${icon(ix, y + 368.5, 11, p.dangerText, STREAM_ICONS.alertCircle, 1.8)}
        ${text(ix + 16, y + 378, 'Turn interrupted · Local process canceled', { fill: p.dangerText, size: 10.5 })}
        ${text(ix + contentW, y + 378, 'Continue', { fill: theme.text, size: 10.5, weight: 500, anchor: 'end' })}
      </g>

      <!-- 右侧边缘极简回合定位刻度轨 + 悬停预览浮卡 -->
      <g id="右侧回合刻度轨">
        <rect x="${railX - 8}" y="${y + 124}" width="10" height="2" rx="1" fill="${theme.textMuted}" fill-opacity="0.35"/>
        <rect x="${railX - 8}" y="${y + 138}" width="10" height="2" rx="1" fill="${theme.textMuted}" fill-opacity="0.35"/>
        <rect x="${railX - 12}" y="${y + 152}" width="14" height="2.5" rx="1.25" fill="${theme.text}"/>
        <rect x="${railX - 8}" y="${y + 167}" width="10" height="2" rx="1" fill="${theme.textMuted}" fill-opacity="0.35"/>
        <rect x="${railX - 8}" y="${y + 181}" width="10" height="2" rx="1" fill="${theme.textMuted}" fill-opacity="0.35"/>
        <!-- 轨道悬停浮卡提示（标题主色加粗 + 正文摘要） -->
        ${helpers.renderPanelSurface(railX - 212, y + 132, 192, 40, 8, theme, 'sm')}
        ${text(railX - 202, y + 148, 'Fix top project filter sync', { fill: theme.text, size: 11, weight: 600 })}
        ${text(railX - 202, y + 163, 'Unified context persistence & reset…', { fill: theme.textMuted, size: 10 })}
      </g>
    </g>
  `;
}

// 04 · 人机协同交互与输入框停靠区（授权审批、追问表单、后台子任务与消息队列）
function renderCard04(x, y, w, h, theme, helpers) {
  const { text, icon, MONO } = helpers;
  const p = palette(theme);
  const pad = 18;
  const ix = x + pad;
  const iw = w - pad * 2;

  return `
    <g id="对话流04_授权追问与消息队列">
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${p.cardBg}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
      ${text(x + 16, y + 25, '04 · Approvals, questions & queue', { fill: theme.text, size: 12.5, weight: 600 })}
      <line x1="${x}" y1="${y + 38}" x2="${x + w}" y2="${y + 38}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

      <!-- 1. 授权审批（单行完成 · 无底无框无竖线 · 右侧中性纯文字按钮） -->
      <g id="人机协同_授权审批卡">
        <!-- 默认单行态 -->
        ${icon(ix, y + 55.5, 11, p.warnText, STREAM_ICONS.shieldAlert, 1.85)}
        ${text(ix + 16, y + 64.5, 'Run', { fill: p.warnText, size: 10.5, weight: 500 })}
        ${text(ix + 44, y + 64.5, '$ git push -u origin codex/devin-ui-architecture', { fill: theme.text, size: 10.5, font: MONO })}
        ${text(ix + iw - 36, y + 64.5, 'Allow once', { fill: theme.text, size: 10.5, weight: 600, anchor: 'end' })}
        ${text(ix + iw, y + 64.5, 'Deny', { fill: theme.textMuted, size: 10.5, anchor: 'end' })}

        <!-- 按钮 Hover 态示例（仅文字按钮浮现极轻中性背景，无边框） -->
        ${icon(ix, y + 85.5, 11, p.warnText, STREAM_ICONS.shieldAlert, 1.85)}
        ${text(ix + 16, y + 94.5, 'Write', { fill: p.warnText, size: 10.5, weight: 500 })}
        ${text(ix + 50, y + 94.5, 'apps/desktop/src/renderer/app-top-bar.tsx', { fill: theme.text, size: 10.5, font: MONO })}
        <rect x="${ix + iw - 96}" y="${y + 81}" width="66" height="20" rx="5" fill="${p.subtleBg}" fill-opacity="${p.subtleBgOp}"/>
        ${text(ix + iw - 36, y + 94.5, 'Allow once', { fill: theme.text, size: 10.5, weight: 600, anchor: 'end' })}
        ${text(ix + iw, y + 94.5, 'Deny', { fill: theme.textMuted, size: 10.5, anchor: 'end' })}
      </g>

      <line x1="${ix}" y1="${y + 114}" x2="${ix + iw}" y2="${y + 114}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

      <!-- 2. 结构化追问区（纵向数字键选项列表 · 无底无框 · 中性克制高亮） -->
      <g id="人机协同_结构化追问">
        ${icon(ix, y + 126, 11.5, theme.textMuted, STREAM_ICONS.helpCircle, 1.8)}
        ${text(ix + 16, y + 135.5, 'Default display for agent activity?', { fill: theme.text, size: 11.5, weight: 600 })}
        ${text(ix + iw, y + 135.5, 'Press number or click', { fill: theme.textMuted, size: 9, anchor: 'end', opacity: '0.75' })}

        <!-- 选项 1（选中 / Hover 态：仅极轻中性底色，无边框无蓝色） -->
        <rect x="${ix}" y="${y + 146}" width="${iw}" height="28" rx="6" fill="${p.subtleBg}" fill-opacity="${p.subtleBgOp}"/>
        <rect x="${ix + 8}" y="${y + 152}" width="16" height="16" rx="4" fill="${theme.actionFill}"/>
        ${text(ix + 16, y + 163.5, '1', { fill: theme.actionText, size: 9.5, weight: 600, font: MONO, anchor: 'middle' })}
        ${text(ix + 32, y + 163.5, 'Collapse to summary', { fill: theme.text, size: 11, weight: 600 })}
        ${text(ix + 148, y + 163.5, 'Keep subagents visible; click to expand', { fill: theme.textMuted, size: 10 })}
        ${text(ix + iw - 26, y + 163.5, 'Recommended', { fill: theme.textMuted, size: 9.5, anchor: 'end' })}
        ${icon(ix + iw - 19, y + 154.5, 11, theme.text, STREAM_ICONS.check, 2)}

        <!-- 选项 2（默认未选态：完全无底无框） -->
        <rect x="${ix + 8}" y="${y + 184}" width="16" height="16" rx="4" fill="none" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="1"/>
        ${text(ix + 16, y + 195.5, '2', { fill: theme.textMuted, size: 9.5, font: MONO, anchor: 'middle' })}
        ${text(ix + 32, y + 195.5, 'Always expand details', { fill: theme.text, size: 11 })}
        ${text(ix + 156, y + 195.5, 'Stream every thought and tool log live', { fill: theme.textMuted, size: 10 })}

        <!-- 底部自定义补充提示 + 纯文字提交按钮 -->
        ${text(ix + 8, y + 224, 'Or type additional notes…', { fill: theme.textMuted, size: 10, opacity: '0.68' })}
        ${text(ix + iw - 62, y + 224, 'Skip', { fill: theme.textMuted, size: 10.5, anchor: 'end' })}
        ${text(ix + iw, y + 224, 'Confirm ↵', { fill: theme.text, size: 10.5, weight: 600, anchor: 'end' })}
      </g>

      <line x1="${ix}" y1="${y + 242}" x2="${ix + iw}" y2="${y + 242}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

      <!-- 3. 输入框上方停靠条（默认无底无框 · 仅用分割线组织，Hover 行显极轻底色） -->
      <g id="停靠区_后台子任务与队列">
        <!-- 后台子任务条 -->
        <circle cx="${ix + 6}" cy="${y + 264}" r="3.5" fill="none" stroke="${theme.textMuted}" stroke-width="1.5" stroke-dasharray="14 9"/>
        ${text(ix + 16, y + 267.5, 'Background subtask running', { fill: theme.text, size: 10.5 })}
        ${icon(ix + iw - 74, y + 259, 10, theme.textMuted, STREAM_ICONS.squareStop, 1.8)}
        ${text(ix + iw - 60, y + 267.5, 'Stop subtask', { fill: theme.textMuted, size: 9.5 })}

        <line x1="${ix}" y1="${y + 284}" x2="${ix + iw}" y2="${y + 284}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

        <!-- 消息队列（默认无底无框，严格无数量数字） -->
        ${icon(ix, y + 298, 10.5, theme.textMuted, STREAM_ICONS.chevDown, 1.8)}
        ${text(ix + 15, y + 307, 'Queued messages', { fill: theme.text, size: 10.5, weight: 500 })}
        ${text(ix + iw, y + 307, 'Pause queue', { fill: theme.textMuted, size: 9.5, anchor: 'end' })}

        <!-- 队列项 1（Hover 轻底示例） -->
        <rect x="${ix}" y="${y + 319}" width="${iw}" height="24" rx="6" fill="${p.subtleBg}" fill-opacity="${p.subtleBgOp}"/>
        ${icon(ix + 6, y + 326, 10, theme.textMuted, STREAM_ICONS.gripVertical, 1.75)}
        ${text(ix + 21, y + 335, 'Also check input focus ring contrast in dark mode', { fill: theme.text, size: 10.5 })}
        ${icon(ix + iw - 84, y + 326, 10, theme.text, STREAM_ICONS.arrowUp, 1.9)}
        ${text(ix + iw - 70, y + 335, 'Run next', { fill: theme.text, size: 9.5, weight: 500 })}
        ${text(ix + iw - 8, y + 335, 'Edit', { fill: theme.textMuted, size: 9.5, anchor: 'end' })}

        <!-- 队列项 2（默认无底无框） -->
        ${icon(ix + 6, y + 354, 10, theme.textMuted, STREAM_ICONS.gripVertical, 1.75)}
        ${text(ix + 21, y + 363, 'Finally run pnpm typecheck and summarize results', { fill: theme.textMuted, size: 10.5 })}
        ${text(ix + iw - 8, y + 363, 'Remove', { fill: theme.textMuted, size: 9.5, anchor: 'end' })}
      </g>
    </g>
  `;
}

export function buildConversationStreamBoard(theme, helpers) {
  const { text } = helpers;
  const W = 1280;
  const cardW = 628;
  const gap = 24;
  const headerH = 44;
  const row0H = 448;
  const row1H = 428;
  const totalH = headerH + row0H + gap + row1H;
  const titleLabel = theme.slug === 'dark' ? 'Dark' : 'Light';

  return {
    height: totalH,
    body: `
      <g id="对话流元素板标题_${theme.slug}">
        <rect x="0" y="0" width="${W}" height="34" rx="8" fill="${theme.composerTray}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="1"/>
        ${text(14, 21.5, `Conversation Stream Elements · ${titleLabel}`, { fill: theme.text, size: 13.5, weight: 600 })}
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
