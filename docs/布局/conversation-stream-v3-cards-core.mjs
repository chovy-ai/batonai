import {
  claudeLogo,
  hline,
  ICONS,
  ic,
  iconY,
  MONO,
  measureText,
  openaiLogo,
  renderAntigravityLogo,
  renderCardFrame,
  renderCenteredDividerPill,
  renderDiffStats,
  renderFloatingSurface,
  renderFlow,
  renderKindBadge,
  renderMonogram,
  ringRect,
  textY,
  topRoundedRect,
  tx,
  txCode,
} from './conversation-stream-v3-primitives.mjs';

// ============================================================================
// SECTION A · HERO FULL-COLUMN SHOWCASE (Completed + Steered Streaming + Resources)
// ============================================================================
export function renderHeroShowcase(x, y, w, h, theme) {
  const colX = x + 44;
  const colW = 720;
  const resX = colX + colW + 44;
  const resW = 248;
  const railTickX = x + w - 18;
  const isDark = theme.slug === 'dark';
  const trayFilter = isDark ? 'cs-shadow-tray-dark' : 'cs-shadow-tray-light';
  const trayShadowOp = isDark ? '0.38' : '0.085';

  // Header breadcrumb measured sequentially
  const hdrY = textY(y + 20, 12.5);
  const projW = measureText('new-multica', 12.5, 400, false);
  const slashW = measureText('/', 12.5, 400, false);
  const parentText = 'Main conversation GUI alignment';
  const parentW = measureText(parentText, 12.5, 400, false);
  const parentPillX = x + 44 + projW + 8 + slashW + 8;
  const parentPillW = Math.round(parentW + 14);
  const activeTitleX = parentPillX + parentPillW + 8 + slashW + 8;

  // Turn 01 user bubble inline text
  const turn1UserFlow = renderFlow(
    colX + 210,
    y + 131,
    [
      { type: 'text', text: 'Audit scroll anchoring in', size: 13.5, fill: theme.text },
      {
        type: 'icon',
        gap: 6,
        icon: ICONS.fileCode,
        size: 12.5,
        color: theme.accent,
        textSize: 13.5,
      },
      {
        type: 'text',
        gap: 4,
        text: 'conversation-turn-panel.tsx',
        size: 12.5,
        mono: true,
        weight: 500,
        fill: theme.accent,
      },
      { type: 'text', gap: 6, text: 'and subagents.', size: 13.5, fill: theme.text },
    ],
    theme,
  );

  // Turn 01 single-line quiet work toggle (exact measured spacing)
  const workFlow = renderFlow(
    colX + 2,
    y + 170,
    [
      { type: 'text', text: 'Worked for 48s', size: 12, weight: 500, fill: theme.textSecondary },
      { type: 'text', gap: 7, text: '·', size: 12, fill: theme.textFaint },
      { type: 'text', gap: 7, text: 'Edited 2 files', size: 12, fill: theme.textMuted },
      {
        type: 'text',
        gap: 7,
        text: '+42',
        size: 11.5,
        mono: true,
        weight: 600,
        fill: theme.diffAddText,
      },
      {
        type: 'text',
        gap: 5,
        text: '-11',
        size: 11.5,
        mono: true,
        weight: 600,
        fill: theme.diffDelText,
      },
      { type: 'text', gap: 7, text: '·', size: 12, fill: theme.textFaint },
      { type: 'text', gap: 7, text: '3 commands', size: 12, fill: theme.textMuted },
      { type: 'text', gap: 7, text: '·', size: 12, fill: theme.textFaint },
      { type: 'text', gap: 7, text: '4 reads', size: 12, fill: theme.textMuted },
    ],
    theme,
  );
  const workHoverW = Math.round(workFlow.endX - colX + 28);

  // Turn 01 subagent inline text
  const sub1Flow = renderFlow(
    colX + 38,
    y + 206,
    [
      {
        type: 'text',
        text: 'Verify virtualizer height measurement',
        size: 12,
        weight: 500,
        fill: theme.text,
      },
      { type: 'text', gap: 7, text: '·', size: 12, fill: theme.textFaint },
      {
        type: 'text',
        gap: 7,
        text: 'Checked 120-turn dynamic resize without drift',
        size: 11.5,
        fill: theme.textMuted,
      },
    ],
    theme,
  );

  // Turn 01 final reply with inline code
  const replyFlow = renderFlow(
    colX,
    y + 237,
    [
      { type: 'text', text: 'Updated work toggling to call', size: 14, fill: theme.text },
      { type: 'code', gap: 6, text: 'preservePosition', size: 12 },
      {
        type: 'text',
        gap: 6,
        text: 'before collapsing rows so scroll stays locked.',
        size: 14,
        fill: theme.text,
      },
    ],
    theme,
  );

  // Turn 02 steps measured sequentially
  const step1Flow = renderFlow(
    colX + 36,
    y + 332.5,
    [
      { type: 'text', text: 'Thought', size: 12, weight: 500, fill: theme.textMuted },
      {
        type: 'text',
        gap: 8,
        text: 'Extract primary path, search query, and MCP server from Item.input…',
        size: 12,
        fill: theme.textMuted,
      },
    ],
    theme,
  );
  const step2Flow = renderFlow(
    colX + 36,
    y + 356.5,
    [
      { type: 'text', text: 'Read', size: 12, weight: 500, fill: theme.text },
      {
        type: 'text',
        gap: 8,
        text: 'conversation-tool-entry.tsx, conversation-tool-details.tsx',
        size: 12,
        mono: true,
        fill: theme.textMuted,
      },
    ],
    theme,
  );

  // Authentic ConversationFloatingResources rows (4 rows + project header)
  const resRows = [
    { icon: ICONS.gitDiff, label: 'Changes', metaKind: 'diff', add: '+70', del: '-20' },
    { icon: ICONS.gitPr, label: 'Pull requests', meta: 'PR #83', metaColor: theme.successText },
    { icon: ICONS.folder, label: 'Files', meta: 'new-multica', metaColor: theme.textMuted },
    { icon: ICONS.eye, label: 'Preview', meta: '1 tab', metaColor: theme.accentText },
  ];

  return `
    <g id="00_整窗对话流实景_${theme.slug}">
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="0.9"/>

      <!-- 40px Conversation Page Header (T3 Breadcrumb: Project / Parent / Active) -->
      ${renderMonogram(x + 18, y + 11, 'NM', theme)}
      ${tx(x + 44, hdrY, 'new-multica', { fill: theme.textMuted, size: 12.5 })}
      ${tx(x + 44 + projW + 8, hdrY, '/', { fill: theme.textMuted, size: 12.5, opacity: '0.45' })}
      <rect x="${parentPillX}" y="${y + 9.5}" width="${parentPillW}" height="21" rx="5" fill="${theme.hover}" fill-opacity="${theme.hoverOp}"/>
      ${tx(parentPillX + 7, hdrY, parentText, { fill: theme.textMuted, size: 12.5 })}
      ${tx(parentPillX + parentPillW + 8, hdrY, '/', { fill: theme.textMuted, size: 12.5, opacity: '0.45' })}
      ${tx(activeTitleX, hdrY, 'Refactor assistant work timeline & diff rendering', { fill: theme.text, size: 13, weight: 600 })}
      <rect x="${x + w - 166}" y="${y + 10.5}" width="84" height="19" rx="5" fill="${theme.chipBg}"/>
      ${claudeLogo(x + w - 159, y + 14, 12, theme.claude)}
      ${tx(x + w - 143, y + 23.5, 'Claude 4.6', { fill: theme.textMuted, size: 10.5, weight: 500 })}
      ${ic(x + w - 62, y + 13, 14, theme.textMuted, ICONS.ellipsis)}
      ${ic(x + w - 36, y + 13, 14, theme.textMuted, ICONS.panelRight)}
      ${hline(x, y + 40, x + w, theme)}

      <!-- Subtle Top Scroll Fade (ConversationViewport scrolled indicator) -->
      <rect x="${x + 1}" y="${y + 41}" width="${w - 2}" height="12" fill="url(#cs-fade-top-${theme.slug})"/>

      <!-- T3-Style In-Stream Origin Pill Divider (exact centered measurement) -->
      ${renderCenteredDividerPill(colX, y + 62, colW, ICONS.gitFork, theme.textMuted, 'Forked from', 'Main conversation GUI alignment', theme, false)}

      <!-- TURN 01: Completed Turn (Collapsed Work Toggle + Visible Subagent + Final Reply) -->
      <g id="回合01_已完成默认折叠态_${theme.slug}">
        <rect x="${colX + 196}" y="${y + 86}" width="524" height="58" rx="12" fill="${theme.bubbleBg}"/>
        <line x1="${colX + 210}" y1="${y + 96}" x2="${colX + 210}" y2="${y + 110}" stroke="${theme.textMuted}" stroke-opacity="0.45" stroke-width="2" stroke-linecap="round"/>
        ${tx(colX + 218, y + 107, 'Keep intermediate reasoning and tool logs compact on completed turns', { fill: theme.textMuted, size: 11.5 })}
        ${turn1UserFlow.svg}

        <!-- Quiet Single-Line Work Toggle -->
        <rect x="${colX - 6}" y="${y + 154}" width="${workHoverW}" height="24" rx="6" fill="${theme.hover}" fill-opacity="${theme.hoverOp}"/>
        ${workFlow.svg}
        ${ic(workFlow.endX + 8, y + 160, 12, theme.textMuted, ICONS.chevRight)}

        <!-- Subagent Delegation Card (Stays visible outside collapsed work toggle) -->
        ${ringRect(colX, y + 185, colW, 34, 8, theme.sidebar, theme, 'divider')}
        <rect x="${colX + 10}" y="${y + 192}" width="20" height="20" rx="5" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="0.6"/>
        ${openaiLogo(colX + 13.5, y + 195.5, 13, theme.openai)}
        <circle cx="${colX + 29}" cy="${y + 211}" r="3.2" fill="${theme.successText}" stroke="${theme.sidebar}" stroke-width="1.2"/>
        ${sub1Flow.svg}
        ${tx(colX + colW - 26, y + 206, 'Done · 19s', { fill: theme.successText, size: 11, font: MONO, anchor: 'end' })}
        ${ic(colX + colW - 20, y + 196, 12, theme.textMuted, ICONS.chevRight)}

        <!-- Final Reply Prose + Turn Actions Footer -->
        ${replyFlow.svg}
        ${tx(colX, y + 256, 'Today 13:25', { fill: theme.textFaint, size: 11, font: MONO })}
        ${ic(colX + 78, y + 246.5, 12, theme.textMuted, ICONS.copy)}
        ${ic(colX + 98, y + 246.5, 12, theme.textMuted, ICONS.gitFork)}
      </g>

      <!-- TURN 02: Active Streaming Turn + Mid-Turn Steered User Message -->
      <g id="回合02_运行中流式展开态_${theme.slug}">
        <rect x="${colX + 278}" y="${y + 274}" width="442" height="36" rx="12" fill="${theme.bubbleBg}"/>
        ${tx(colX + 292, y + 296.5, 'Now wire tool input previews and run the transcript unit tests.', { fill: theme.text, size: 13.5 })}

        <!-- Live Vertical Work Rail -->
        <line x1="${colX + 7}" y1="${y + 322}" x2="${colX + 7}" y2="${y + 464}" stroke="${theme.railLine}" stroke-opacity="${theme.railLineOp}" stroke-width="1"/>

        <!-- Step 1: Completed Thought (auto-collapsed) -->
        ${ic(colX + 18, y + 322, 12.5, theme.textMuted, ICONS.sparkle)}
        ${step1Flow.svg}
        ${tx(colX + colW - 18, y + 332.5, '1.4s', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
        ${ic(colX + colW - 13, y + 322.5, 11.5, theme.textMuted, ICONS.chevRight)}

        <!-- Step 2: Batched Read Row -->
        ${ic(colX + 18, y + 346, 12.5, theme.textMuted, ICONS.fileText)}
        ${step2Flow.svg}
        ${tx(colX + colW - 18, y + 356.5, '2 files', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
        ${ic(colX + colW - 13, y + 346.5, 11.5, theme.textMuted, ICONS.chevRight)}

        <!-- Step 3: Code Modification Row -->
        ${renderKindBadge(colX + 17, y + 369, 'M', 'M', theme)}
        ${tx(colX + 38, y + 380.5, 'packages/features/.../transcript/conversation-tool-entry.tsx', { fill: theme.text, size: 12, font: MONO })}
        ${renderDiffStats(colX + colW - 18, y + 380.5, '+28', '-9', theme, 11)}
        ${ic(colX + colW - 13, y + 370.5, 11.5, theme.textMuted, ICONS.chevRight)}

        <!-- Step 4: Active Streaming Bash with 3-Line Live Tail -->
        <circle cx="${colX + 24}" cy="${y + 400}" r="3.5" fill="${theme.accent}"/>
        ${tx(colX + 36, y + 404, 'pnpm --filter @batonai/ui test conversation-tool', { fill: theme.text, size: 12, font: MONO, weight: 500 })}
        ${tx(colX + colW, y + 404, 'Running · 2.4s', { fill: theme.accent, size: 11, font: MONO, weight: 500, anchor: 'end' })}

        ${ringRect(colX + 36, y + 412, colW - 36, 54, 7, theme.codeBg, theme, 'divider')}
        ${txCode(colX + 46, y + 427, 'RUN  v3.0.5  packages/ui', { fill: theme.textFaint, size: 11 })}
        ${txCode(colX + 46, y + 442.5, '✓ conversation-file-change-entry.test.tsx (4 tests) 118ms', { fill: theme.successText, size: 11 })}
        ${txCode(colX + 46, y + 458, '› running conversation-tool-details.test.tsx…', { fill: theme.textMuted, size: 11 })}

        <!-- Mid-Turn Steered Follow-Up Message (message.steered === true) -->
        <rect x="${colX + 356}" y="${y + 474}" width="364" height="32" rx="10" fill="${theme.bubbleBg}"/>
        <rect x="${colX + 366}" y="${y + 482}" width="52" height="16" rx="4" fill="${theme.accentBg}"/>
        ${tx(colX + 392, y + 493.5, 'Steered', { fill: theme.accentText, size: 9.5, font: MONO, weight: 600, anchor: 'middle' })}
        ${tx(colX + 425, y + 494, 'Also verify light-mode diff contrast while running.', { fill: theme.text, size: 12.5 })}
      </g>

      <!-- Floating Scroll-to-Latest Pill (ConversationViewport canJump — clear separation below Steered bubble) -->
      ${renderFloatingSurface(colX + colW / 2 - 14, y + 514, 28, 28, 14, theme)}
      ${ic(colX + colW / 2 - 7, y + 521, 14, theme.textSecondary, ICONS.chevronsDown)}

      <!-- Bottom Compact Running Composer Bar (fixed theme.shadowColor) -->
      <rect x="${colX}" y="${y + 556}" width="${colW}" height="46" rx="14" fill="${theme.shadowColor}" fill-opacity="${trayShadowOp}" filter="url(#${trayFilter})"/>
      ${ringRect(colX, y + 554, colW, 46, 14, theme.composerInner, theme, 'control')}
      ${tx(colX + 16, y + 581, 'Send a message to steer or queue for next turn…', { fill: theme.textMuted, size: 13, opacity: '0.85' })}
      <circle cx="${colX + colW - 23}" cy="${y + 577}" r="13" fill="${theme.actionFill}"/>
      <rect x="${colX + colW - 27.5}" y="${y + 572.5}" width="9" height="9" rx="1.8" fill="${theme.actionText}"/>

      <!-- Right Reserved 248px Authentic ConversationFloatingResources Card -->
      <g id="右栏资源浮框_248px_${theme.slug}">
        ${ringRect(resX, y + 86, resW, 178, 10, theme.sidebar, theme, 'divider')}
        ${renderMonogram(resX + 12, y + 96, 'NM', theme)}
        ${tx(resX + 37, y + 109, 'new-multica', { fill: theme.text, size: 12, weight: 600 })}
        ${ic(resX + resW - 24, y + 98.5, 13, theme.textMuted, ICONS.folderOpen)}
        ${hline(resX, y + 123, resX + resW, theme)}

        ${resRows
          .map((row, idx) => {
            const ry = y + 123 + idx * 35;
            const cy = ry + 17.5;
            const sep = idx > 0 ? hline(resX + 10, ry, resX + resW - 10, theme) : '';
            const metaSvg =
              row.metaKind === 'diff'
                ? renderDiffStats(resX + resW - 12, textY(cy, 11), row.add, row.del, theme, 11)
                : tx(resX + resW - 12, textY(cy, 11), row.meta, {
                    fill: row.metaColor,
                    size: 11,
                    font: MONO,
                    anchor: 'end',
                  });
            return `
              ${sep}
              ${ic(resX + 12, iconY(cy, 13), 13, theme.textMuted, row.icon)}
              ${tx(resX + 32, textY(cy, 12), row.label, { fill: theme.textSecondary, size: 12, weight: 500 })}
              ${metaSvg}
            `;
          })
          .join('')}
      </g>

      <!-- Right-Edge Turn Navigator Ticks + Cleanly Positioned Hover Preview -->
      <g id="右边缘回合刻度轨_${theme.slug}">
        <rect x="${railTickX - 8}" y="${y + 296}" width="10" height="2" rx="1" fill="${theme.textMuted}" fill-opacity="0.38"/>
        <rect x="${railTickX - 8}" y="${y + 310}" width="10" height="2" rx="1" fill="${theme.textMuted}" fill-opacity="0.38"/>
        <rect x="${railTickX - 12}" y="${y + 324}" width="14" height="2.4" rx="1.2" fill="${theme.text}"/>
        <rect x="${railTickX - 8}" y="${y + 338}" width="10" height="2" rx="1" fill="${theme.accent}"/>
        ${renderFloatingSurface(resX, y + 294, resW, 56, 8, theme)}
        ${tx(resX + 12, y + 313, 'Turn 3 · Audit scroll anchoring', { fill: theme.text, size: 11.5, weight: 600 })}
        ${tx(resX + 12, y + 330, 'Worked for 48s · Edited 2 files', { fill: theme.textMuted, size: 10.5 })}
        ${tx(resX + 12, y + 343, 'Today 13:25', { fill: theme.textFaint, size: 10, font: MONO })}
      </g>
    </g>
  `;
}

// ============================================================================
// CARD 01 · THINKING (REASONING) UI — 3 LIFECYCLE STATES
// ============================================================================
export function renderCard01Thinking(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;
  const railX = ix + 7;

  const stateAHead = renderFlow(
    ix + 36,
    y + 82,
    [
      { type: 'text', text: 'Thinking…', size: 12, weight: 500, fill: theme.text },
      {
        type: 'text',
        gap: 8,
        text: 'Checking virtualizer dynamic height measurement',
        size: 12,
        fill: theme.textMuted,
      },
    ],
    theme,
  );
  const stateBHead = renderFlow(
    ix + 36,
    y + 204,
    [
      { type: 'text', text: 'Thought', size: 12, weight: 500, fill: theme.textMuted },
      {
        type: 'text',
        gap: 8,
        text: 'Trace how ConversationToolEntry maps Item.input to subtitle…',
        size: 12,
        fill: theme.textMuted,
      },
    ],
    theme,
  );
  const stateCHead = renderFlow(
    ix + 36,
    y + 270,
    [
      { type: 'text', text: 'Thought', size: 12, weight: 500, fill: theme.textSecondary },
      {
        type: 'text',
        gap: 8,
        text: 'Trace how ConversationToolEntry maps Item.input to subtitle',
        size: 12,
        fill: theme.textMuted,
      },
    ],
    theme,
  );
  const proseLine1 = renderFlow(
    ix + 36,
    y + 304,
    [
      { type: 'text', text: 'Inspecting raw', size: 13, fill: theme.textSecondary },
      { type: 'code', gap: 6, text: 'Item.input', size: 11.5 },
      {
        type: 'text',
        gap: 6,
        text: 'across Claude Code and Codex adapters:',
        size: 13,
        fill: theme.textSecondary,
      },
    ],
    theme,
  );
  const proseLine2 = renderFlow(
    ix + 44,
    y + 327,
    [
      {
        type: 'text',
        text: '• Keep reasoning in 13px prose (never inside a',
        size: 13,
        fill: theme.textMuted,
      },
      { type: 'code', gap: 6, text: 'CodeBlock', size: 11.5 },
      { type: 'text', gap: 6, text: 'header);', size: 13, fill: theme.textMuted },
    ],
    theme,
  );

  return `
    ${renderCardFrame('01_Thinking思考三态规范', x, y, w, h, '01 · Thinking UI (Reasoning Lifecycle)', 'SPARKLE · 13PX PROSE', theme)}

      ${tx(ix, y + 58, 'A · STREAMING (IN_PROGRESS — 2-LINE LIVE WINDOW, AUTO-COLLAPSES ON NEXT STEP)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      <line x1="${railX}" y1="${y + 68}" x2="${railX}" y2="${y + 146}" stroke="${theme.railLine}" stroke-opacity="${theme.railLineOp}" stroke-width="1"/>
      ${ic(ix + 18, y + 71.5, 13, theme.accent, ICONS.sparkle)}
      ${stateAHead.svg}
      ${tx(ix + iw, y + 82, '2.8s', { fill: theme.accent, size: 11, font: MONO, anchor: 'end' })}

      ${tx(ix + 36, y + 106, 'When a user expands a single tool row inside a completed turn, TanStack Virtual', { fill: theme.textMuted, size: 12.5 })}
      ${tx(ix + 36, y + 126, 're-measures the turn container via ResizeObserver without resetting scrollTop…', { fill: theme.textMuted, size: 12.5, opacity: '0.82' })}

      ${hline(ix, y + 158, ix + iw, theme)}

      ${tx(ix, y + 177, 'B · COMPLETED · COLLAPSED (1-LINE EXTRACTED SUMMARY · QUIETER THAN TOOLS)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      <rect x="${ix + 12}" y="${y + 187}" width="${iw - 12}" height="25" rx="6" fill="${theme.hover}" fill-opacity="${theme.hoverOp}"/>
      <line x1="${railX}" y1="${y + 186}" x2="${railX}" y2="${y + 214}" stroke="${theme.railLine}" stroke-opacity="${theme.railLineOp}" stroke-width="1"/>
      ${ic(ix + 18, y + 193, 13, theme.textMuted, ICONS.sparkle)}
      ${stateBHead.svg}
      ${tx(ix + iw - 18, y + 204, '1.9s', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
      ${ic(ix + iw - 13, y + 193.5, 12, theme.textMuted, ICONS.chevRight)}

      ${hline(ix, y + 226, ix + iw, theme)}

      ${tx(ix, y + 245, 'C · COMPLETED · EXPANDED (13PX / 20.8PX NATURAL PROSE · NO CODEBLOCK WRAPPER)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      <line x1="${railX}" y1="${y + 256}" x2="${railX}" y2="${y + 388}" stroke="${theme.railLine}" stroke-opacity="${theme.railLineOp}" stroke-width="1"/>
      ${ic(ix + 18, y + 259, 13, theme.textMuted, ICONS.sparkle)}
      ${stateCHead.svg}
      ${tx(ix + iw - 18, y + 270, '1.9s', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
      ${ic(ix + iw - 13, y + 259.5, 12, theme.textMuted, ICONS.chevDown)}

      ${proseLine1.svg}
      ${proseLine2.svg}
      ${tx(ix + 44, y + 350, '• Strip leading **bold** headings to populate the collapsed 1-line preview;', { fill: theme.textMuted, size: 13 })}
      ${tx(ix + 44, y + 373, '• Use muted foreground so Bash & FileEdit rows anchor visual scanning.', { fill: theme.textMuted, size: 13 })}

      ${ringRect(ix, y + 412, iw, 44, 8, theme.sidebar, theme, 'divider')}
      ${tx(ix + 14, y + 430, 'Rule: Thought rows use muted title weight and auto-collapse when the next tool starts.', { fill: theme.textSecondary, size: 11.5 })}
      ${tx(ix + 14, y + 446, 'Zero box border; rendered as 13px/21.1px natural Markdown prose with inline code chips.', { fill: theme.textMuted, size: 11 })}
    </g>
  `;
}

// ============================================================================
// CARD 02 · BASH / COMMAND EXECUTION — 5 STATES (INCLUDING DECLINED/CANCELLED)
// ============================================================================
export function renderCard02Bash(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;
  const railX = ix + 7;

  const runHead = renderFlow(
    ix + 36,
    y + 67,
    [
      {
        type: 'text',
        text: 'pnpm --filter @batonai/desktop typecheck',
        size: 12,
        mono: true,
        weight: 500,
        fill: theme.text,
      },
      {
        type: 'chip',
        gap: 8,
        text: 'apps/desktop',
        size: 10,
        bg: theme.chipBg,
        fill: theme.textMuted,
        textSize: 12,
      },
    ],
    theme,
  );
  const failHead = renderFlow(
    ix + 36,
    y + 286.5,
    [
      {
        type: 'text',
        text: 'go test ./internal/modules/agentconversation',
        size: 11.5,
        mono: true,
        weight: 500,
        fill: theme.text,
      },
      {
        type: 'chip',
        gap: 6,
        text: 'daemon',
        size: 9.5,
        bg: theme.chipBg,
        fill: theme.textMuted,
        textSize: 11.5,
      },
    ],
    theme,
  );

  return `
    ${renderCardFrame('02_Bash命令执行五态', x, y, w, h, '02 · Bash / Command Execution (5 States)', 'MINI-TERMINAL · AUTO-FAIL', theme)}

      <line x1="${railX}" y1="${y + 56}" x2="${railX}" y2="${y + 454}" stroke="${theme.railLine}" stroke-opacity="${theme.railLineOp}" stroke-width="1"/>

      <!-- 1. Running (Live 2-Line Tail) -->
      ${ic(ix + 18, y + 56, 13, theme.accent, ICONS.terminal)}
      ${runHead.svg}
      ${tx(ix + iw, y + 67, 'Running · 3.2s', { fill: theme.accent, size: 11, font: MONO, weight: 500, anchor: 'end' })}

      ${ringRect(ix + 36, y + 75, iw - 36, 38, 7, theme.codeBg, theme, 'divider')}
      ${txCode(ix + 46, y + 90.5, '> @batonai/desktop@0.1.0 typecheck', { fill: theme.textFaint, size: 11 })}
      ${txCode(ix + 46, y + 105.5, '> tsc --noEmit --pretty false', { fill: theme.textMuted, size: 11 })}

      <!-- 2. Succeeded · Collapsed (Exit 0) -->
      <rect x="${ix + 12}" y="${y + 122}" width="${iw - 12}" height="24" rx="6" fill="${theme.hover}" fill-opacity="${theme.hoverOp}"/>
      ${ic(ix + 18, y + 128, 13, theme.textMuted, ICONS.terminal)}
      ${tx(ix + 36, y + 138.5, 'pnpm lint && pnpm test:boundaries', { fill: theme.text, size: 12, font: MONO, weight: 500 })}
      ${tx(ix + iw - 18, y + 138.5, '640ms', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
      ${ic(ix + iw - 13, y + 128, 12, theme.textMuted, ICONS.chevRight)}

      <!-- 3. Succeeded · Expanded (Unified Mini-Terminal with top-only rounded header) -->
      ${ic(ix + 18, y + 157, 13, theme.textMuted, ICONS.terminal)}
      ${tx(ix + 36, y + 167.5, 'pnpm --filter @batonai/ui test conversation-tool', { fill: theme.text, size: 12, font: MONO, weight: 500 })}
      ${tx(ix + iw - 18, y + 167.5, '412ms', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
      ${ic(ix + iw - 13, y + 157, 12, theme.textMuted, ICONS.chevDown)}

      ${ringRect(ix + 36, y + 176, iw - 36, 84, 8, theme.codeBg, theme, 'divider')}
      ${topRoundedRect(ix + 36.5, y + 176.5, iw - 37, 25, 7.5, theme.codeHeaderBg)}
      ${txCode(ix + 46, y + 193, '$ pnpm --filter @batonai/ui test conversation-tool', { fill: theme.textSecondary, size: 11 })}
      ${tx(ix + iw - 28, y + 193, 'Exit 0', { fill: theme.successText, size: 10.5, font: MONO, weight: 600, anchor: 'end' })}
      ${ic(ix + iw - 20, y + 183, 11.5, theme.textMuted, ICONS.copy)}
      ${hline(ix + 36, y + 202, ix + iw, theme)}
      ${txCode(ix + 46, y + 220, '✓ src/components/conversation-transcript/tool-details.test.tsx (6)', { fill: theme.successText, size: 11 })}
      ${txCode(ix + 46, y + 237, '✓ src/components/conversation-transcript/file-change.test.tsx (5)', { fill: theme.successText, size: 11 })}
      ${txCode(ix + 46, y + 253, 'Test Files  2 passed (2)  ·  Duration  412ms', { fill: theme.textMuted, size: 10.5 })}

      <!-- 4. Failed / Non-Zero Exit (Auto-Expanded, preserved indentation!) -->
      ${ic(ix + 18, y + 276, 13, theme.dangerText, ICONS.terminal)}
      ${failHead.svg}
      <rect x="${ix + iw - 94}" y="${y + 273.5}" width="74" height="17" rx="4.5" fill="${theme.dangerBg}"/>
      ${tx(ix + iw - 57, y + 285.5, 'Exit 1 · 1.4s', { fill: theme.dangerText, size: 10, font: MONO, weight: 600, anchor: 'middle' })}
      ${ic(ix + iw - 13, y + 276, 12, theme.textMuted, ICONS.chevDown)}

      ${ringRect(ix + 36, y + 296, iw - 36, 98, 8, theme.codeBg, theme, 'danger')}
      ${topRoundedRect(ix + 36.5, y + 296.5, iw - 37, 24, 7.5, theme.dangerBg, '0.7')}
      ${txCode(ix + 46, y + 312, '$ go test ./internal/modules/agentconversation/...', { fill: theme.textSecondary, size: 11 })}
      ${tx(ix + iw - 28, y + 312, 'Auto-expanded on failure', { fill: theme.dangerText, size: 10.5, weight: 500, anchor: 'end' })}
      ${ic(ix + iw - 20, y + 302.5, 11.5, theme.textMuted, ICONS.copy)}
      ${hline(ix + 36, y + 321, ix + iw, theme)}
      ${txCode(ix + 46, y + 340, '--- FAIL: TestTurnProjection_Order (0.02s)', { fill: theme.dangerText, size: 11.5, weight: 500 })}
      ${txCode(ix + 46, y + 358, '    projection_test.go:84: expected 3 turn rows, got 2', { fill: theme.text, size: 11.5 })}
      ${txCode(ix + 46, y + 376, 'FAIL  github.com/chovy-ai/batonai/daemon/internal/...  1.412s', { fill: theme.textMuted, size: 10.5 })}

      <!-- 5. Declined / Cancelled ItemStatus (ItemStatus: declined | cancelled) -->
      ${ic(ix + 18, y + 408, 13, theme.warnText, ICONS.circleX)}
      ${tx(ix + 36, y + 418.5, 'rm -rf ./tmp-cache && git reset --hard', { fill: theme.textMuted, size: 11.5, font: MONO })}
      <rect x="${ix + iw - 66}" y="${y + 406.5}" width="66" height="17" rx="4.5" fill="${theme.warnBg}"/>
      ${tx(ix + iw - 33, y + 418.5, 'Declined', { fill: theme.warnText, size: 10, font: MONO, weight: 600, anchor: 'middle' })}

      ${ic(ix + 18, y + 436, 13, theme.textFaint, ICONS.circleDashed)}
      ${tx(ix + 36, y + 446.5, 'pnpm --filter @batonai/ui test:browser', { fill: theme.textMuted, size: 11.5, font: MONO })}
      <rect x="${ix + iw - 70}" y="${y + 434.5}" width="70" height="17" rx="4.5" fill="${theme.chipBg}"/>
      ${tx(ix + iw - 35, y + 446.5, 'Cancelled', { fill: theme.textMuted, size: 10, font: MONO, weight: 600, anchor: 'middle' })}
    </g>
  `;
}

// ============================================================================
// CARD 03 · SEMANTIC TOOLS, MCP, EXPLORE BATCHING & BACKGROUND TASKS
// ============================================================================
export function renderCard03SemanticTools(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;
  const railX = ix + 7;

  const r1 = renderFlow(
    ix + 36,
    y + 84,
    [
      { type: 'text', text: 'Read', size: 12, weight: 500, fill: theme.text },
      {
        type: 'text',
        gap: 8,
        text: 'packages/ui/src/tokens.css',
        size: 12,
        mono: true,
        fill: theme.textSecondary,
      },
    ],
    theme,
  );
  const r2 = renderFlow(
    ix + 36,
    y + 111,
    [
      { type: 'text', text: 'Search', size: 12, weight: 500, fill: theme.text },
      { type: 'code', gap: 7, text: 'ring-shadow-divider', size: 11 },
      {
        type: 'text',
        gap: 7,
        text: 'in packages/ui/src',
        size: 11.5,
        mono: true,
        fill: theme.textMuted,
      },
    ],
    theme,
  );
  const r3 = renderFlow(
    ix + 36,
    y + 138,
    [
      { type: 'text', text: 'Glob', size: 12, weight: 500, fill: theme.text },
      {
        type: 'text',
        gap: 8,
        text: 'packages/ui/src/components/**/*.stories.tsx',
        size: 11.5,
        mono: true,
        fill: theme.textMuted,
      },
    ],
    theme,
  );
  const r4 = renderFlow(
    ix + 36,
    y + 165,
    [
      { type: 'text', text: 'Fetch', size: 12, weight: 500, fill: theme.text },
      {
        type: 'text',
        gap: 8,
        text: 'connectrpc.com/docs/go/error-handling',
        size: 11.5,
        mono: true,
        fill: theme.accent,
      },
    ],
    theme,
  );
  const r5 = renderFlow(
    ix + 36,
    y + 195.5,
    [
      {
        type: 'text',
        text: 'Explored 6 files, 3 searches',
        size: 12,
        weight: 500,
        fill: theme.text,
      },
      { type: 'text', gap: 7, text: '·', size: 12, fill: theme.textFaint },
      {
        type: 'text',
        gap: 7,
        text: 'Auto-grouped consecutive reads',
        size: 11.5,
        fill: theme.textMuted,
      },
    ],
    theme,
  );
  const mcpHead = renderFlow(
    ix + 36,
    y + 258,
    [
      {
        type: 'chip',
        text: 'github',
        size: 10,
        bg: theme.mcpBg,
        fill: theme.mcpText,
        textSize: 12,
      },
      {
        type: 'text',
        gap: 7,
        text: 'pull_request_read',
        size: 12,
        mono: true,
        weight: 500,
        fill: theme.text,
      },
      {
        type: 'text',
        gap: 8,
        text: '#82 · pixel-align main GUI',
        size: 11.5,
        fill: theme.textMuted,
      },
    ],
    theme,
  );
  const bgFlow = renderFlow(
    ix + 36,
    y + 467,
    [
      {
        type: 'chip',
        text: 'BG TASK',
        size: 9,
        bg: theme.accentBg,
        fill: theme.accentText,
        textSize: 12,
      },
      {
        type: 'text',
        gap: 7,
        text: 'pnpm --filter @batonai/ui storybook --ci',
        size: 11.5,
        mono: true,
        fill: theme.text,
      },
    ],
    theme,
  );
  const failDelegFlow = renderFlow(
    ix + 36,
    y + 498,
    [
      {
        type: 'chip',
        text: 'batonai_delegation',
        size: 9,
        bg: theme.dangerBg,
        fill: theme.dangerText,
        textSize: 12,
      },
      {
        type: 'text',
        gap: 7,
        text: 'delegate_task',
        size: 11.5,
        mono: true,
        weight: 500,
        fill: theme.dangerText,
      },
      { type: 'text', gap: 7, text: '· Turn busy (202015)', size: 11, fill: theme.textMuted },
    ],
    theme,
  );

  return `
    ${renderCardFrame('03_语义化工具调用与后台任务', x, y, w, h, '03 · Semantic Tools, MCP, Explore & Background Tasks', 'INPUT PARSER · BG TASK', theme)}

      ${tx(ix, y + 58, 'A · SEMANTIC SINGLE-LINE MAPPING (VERB + PRIMARY TARGET + METRIC)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      <line x1="${railX}" y1="${y + 68}" x2="${railX}" y2="${y + 506}" stroke="${theme.railLine}" stroke-opacity="${theme.railLineOp}" stroke-width="1"/>

      ${ic(ix + 18, y + 73, 13, theme.textMuted, ICONS.fileText)}
      ${r1.svg}
      ${tx(ix + iw - 18, y + 84, 'L1–120', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
      ${ic(ix + iw - 13, y + 73.5, 12, theme.textMuted, ICONS.chevRight)}

      ${ic(ix + 18, y + 100, 13, theme.textMuted, ICONS.search)}
      ${r2.svg}
      ${tx(ix + iw - 18, y + 111, '14 matches', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
      ${ic(ix + iw - 13, y + 100.5, 12, theme.textMuted, ICONS.chevRight)}

      ${ic(ix + 18, y + 127, 13, theme.textMuted, ICONS.folder)}
      ${r3.svg}
      ${tx(ix + iw - 18, y + 138, '26 files', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
      ${ic(ix + iw - 13, y + 127.5, 12, theme.textMuted, ICONS.chevRight)}

      ${ic(ix + 18, y + 154, 13, theme.textMuted, ICONS.link)}
      ${r4.svg}
      ${tx(ix + iw - 18, y + 165, '280ms', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
      ${ic(ix + iw - 13, y + 154.5, 12, theme.textMuted, ICONS.chevRight)}

      <!-- Consecutive Read/Search Batching -->
      <rect x="${ix + 12}" y="${y + 178}" width="${iw - 12}" height="26" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionSoftOp}"/>
      ${ic(ix + 18, y + 184.5, 13, theme.textSecondary, ICONS.layers)}
      ${r5.svg}
      ${tx(ix + iw - 18, y + 195.5, '1.6s', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
      ${ic(ix + iw - 13, y + 185, 12, theme.textMuted, ICONS.chevRight)}

      ${hline(ix + 18, y + 217, ix + iw, theme)}

      <!-- B · MCP Structured Input & Result -->
      ${tx(ix + 18, y + 236, 'B · MCP SERVER TOOL · EXPANDED STRUCTURED INPUT & RESULT', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      ${ic(ix + 18, y + 247, 13, theme.textMuted, ICONS.shapes)}
      ${mcpHead.svg}
      ${tx(ix + iw - 18, y + 258, '310ms', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
      ${ic(ix + iw - 13, y + 247.5, 12, theme.textMuted, ICONS.chevDown)}

      ${ringRect(ix + 36, y + 268, iw - 36, 152, 8, theme.codeBg, theme, 'divider')}
      ${topRoundedRect(ix + 36.5, y + 268.5, iw - 37, 24, 7.5, theme.codeHeaderBg)}
      ${tx(ix + 46, y + 284, 'INPUT', { fill: theme.textFaint, size: 9.5, font: MONO, weight: 600 })}
      ${txCode(ix + 88, y + 284, '{ "owner": "chovy-ai", "repo": "batonai", "pullNumber": 82 }', { fill: theme.textSecondary, size: 10.5 })}
      ${ic(ix + iw - 20, y + 274.5, 11.5, theme.textMuted, ICONS.copy)}
      ${hline(ix + 36, y + 293, ix + iw, theme)}

      ${tx(ix + 46, y + 311, 'RESULT', { fill: theme.textFaint, size: 9.5, font: MONO, weight: 600 })}
      ${txCode(ix + 46, y + 330, '"state": "MERGED",', { fill: theme.successText, size: 11.5 })}
      ${txCode(ix + 46, y + 348, '"title": "feat(ui): pixel-align main conversation GUI",', { fill: theme.text, size: 11.5 })}
      ${txCode(ix + 46, y + 366, '"changedFiles": 19,  "additions": 612,  "deletions": 194,', { fill: theme.textMuted, size: 11 })}
      ${txCode(ix + 46, y + 384, '"checks": "all_passed"', { fill: theme.textMuted, size: 11.5 })}
      ${hline(ix + 36, y + 397, ix + iw, theme)}
      ${tx(ix + 46, y + 413, 'MCP server: github  ·  Completed in 310ms', { fill: theme.textFaint, size: 10.5, font: MONO })}

      ${hline(ix + 18, y + 434, ix + iw, theme)}

      <!-- C · background_task item & Failed delegation tool call -->
      ${tx(ix + 18, y + 450, 'C · BACKGROUND_TASK ITEM & FAILED DELEGATION TOOL CALL (ONLY SHOWN ON FAILURE)', { fill: theme.textFaint, size: 9.5, weight: 600, font: MONO })}
      ${ic(ix + 18, y + 456, 13, theme.accent, ICONS.loader)}
      ${bgFlow.svg}
      ${tx(ix + iw, y + 467, 'Running · 14s', { fill: theme.accent, size: 10.5, font: MONO, anchor: 'end' })}

      ${ic(ix + 18, y + 487, 13, theme.dangerText, ICONS.alert)}
      ${failDelegFlow.svg}
      ${tx(ix + iw, y + 498, 'Failed', { fill: theme.dangerText, size: 10.5, font: MONO, weight: 600, anchor: 'end' })}
    </g>
  `;
}

// ============================================================================
// CARD 04 · CODE MODIFICATIONS, INLINE DIFF & INCOMPLETE/UNCONFIRMED EDGE CASES
// ============================================================================
export function renderCard04CodeChanges(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;
  const railX = ix + 7;
  const diffX = ix + 36;
  const diffW = iw - 36;

  return `
    ${renderCardFrame('04_代码修改与内联Diff规范', x, y, w, h, '04 · Code Modifications, Inline Diff & Edge Cases', 'A/M/D/R · INLINE HUNK', theme)}

      ${tx(ix, y + 58, 'A · TIMELINE FILE ROWS (CLICK ROW = INLINE HUNK · ↗ ICON = RIGHT CHANGES PANEL)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      <line x1="${railX}" y1="${y + 68}" x2="${railX}" y2="${y + 506}" stroke="${theme.railLine}" stroke-opacity="${theme.railLineOp}" stroke-width="1"/>

      <!-- Row 1: Added -->
      ${renderKindBadge(ix + 17, y + 73, 'A', 'A', theme)}
      ${tx(ix + 38, y + 84.5, 'packages/features/.../transcript/tool-summary.ts', { fill: theme.text, size: 12, font: MONO })}
      ${renderDiffStats(ix + iw - 42, y + 84.5, '+64', '', theme, 11)}
      ${ic(ix + iw - 34, y + 74.5, 12, theme.textMuted, ICONS.chevRight)}
      ${ic(ix + iw - 14, y + 74.5, 12, theme.textMuted, ICONS.arrowUpRight)}

      <!-- Row 2: Moved / Renamed -->
      ${renderKindBadge(ix + 17, y + 99, 'R', 'R', theme)}
      ${tx(ix + 38, y + 110.5, 'tool-log-row.tsx → conversation-tool-entry.tsx', { fill: theme.text, size: 12, font: MONO })}
      ${renderDiffStats(ix + iw - 42, y + 110.5, '+4', '-4', theme, 11)}
      ${ic(ix + iw - 34, y + 100.5, 12, theme.textMuted, ICONS.chevRight)}
      ${ic(ix + iw - 14, y + 100.5, 12, theme.textMuted, ICONS.arrowUpRight)}

      <!-- Row 3: Deleted -->
      ${renderKindBadge(ix + 17, y + 125, 'D', 'D', theme)}
      ${tx(ix + 38, y + 136.5, 'packages/ui/src/components/legacy-tool-card.tsx', { fill: theme.textMuted, size: 12, font: MONO })}
      ${renderDiffStats(ix + iw - 42, y + 136.5, '', '-82', theme, 11)}
      ${ic(ix + iw - 34, y + 126.5, 12, theme.textMuted, ICONS.chevRight)}
      ${ic(ix + iw - 14, y + 126.5, 12, theme.textMuted, ICONS.arrowUpRight)}

      <!-- Row 4: Modified — EXPANDED INLINE UNIFIED DIFF (top-only rounded header + preserved indent!) -->
      <rect x="${ix + 12}" y="${y + 150}" width="${iw - 12}" height="25" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      ${renderKindBadge(ix + 17, y + 155, 'M', 'M', theme)}
      ${tx(ix + 38, y + 166.5, 'conversation-tool-entry.tsx', { fill: theme.text, size: 12, font: MONO, weight: 500 })}
      ${renderDiffStats(ix + iw - 42, y + 166.5, '+28', '-9', theme, 11)}
      ${ic(ix + iw - 34, y + 156.5, 12, theme.text, ICONS.chevDown)}
      ${ic(ix + iw - 14, y + 156.5, 12, theme.accent, ICONS.arrowUpRight)}

      ${ringRect(diffX, y + 181, diffW, 200, 8, theme.codeBg, theme, 'divider')}
      ${topRoundedRect(diffX + 0.5, y + 181.5, diffW - 1, 23, 7.5, theme.codeHeaderBg)}
      ${tx(diffX + 10, y + 196.5, '@@ -100,6 +100,8 @@ export const ConversationToolEntry', { fill: theme.textFaint, size: 10.5, font: MONO })}
      ${tx(diffX + diffW - 10, y + 196.5, '2 hunks', { fill: theme.textFaint, size: 10.5, font: MONO, anchor: 'end' })}
      ${hline(diffX, y + 205, diffX + diffW, theme)}

      ${tx(diffX + 26, y + 221, '100', { fill: theme.textFaint, size: 10.5, font: MONO, anchor: 'end' })}
      ${txCode(diffX + 36, y + 221, '  const files = data.changes.map((edit) => {', { fill: theme.textMuted, size: 11.2 })}

      <rect x="${diffX + 1}" y="${y + 227}" width="${diffW - 2}" height="38" fill="${theme.diffDelBg}"/>
      ${tx(diffX + 26, y + 241, '101', { fill: theme.diffDelText, size: 10.5, font: MONO, anchor: 'end', opacity: '0.8' })}
      ${txCode(diffX + 36, y + 241, '-   const stats = lookupCachedStats(loadedChanges, edit.path);', { fill: theme.diffDelText, size: 11.2 })}
      ${tx(diffX + 26, y + 259, '102', { fill: theme.diffDelText, size: 10.5, font: MONO, anchor: 'end', opacity: '0.8' })}
      ${txCode(diffX + 36, y + 259, '-   return { path: edit.path, stats };', { fill: theme.diffDelText, size: 11.2 })}

      <rect x="${diffX + 1}" y="${y + 265}" width="${diffW - 2}" height="56" fill="${theme.diffAddBg}"/>
      ${tx(diffX + 26, y + 279, '101', { fill: theme.diffAddText, size: 10.5, font: MONO, anchor: 'end', opacity: '0.8' })}
      ${txCode(diffX + 36, y + 279, '+   const stats = countDiffLines(edit.diff)', { fill: theme.diffAddText, size: 11.2 })}
      ${tx(diffX + 26, y + 297, '102', { fill: theme.diffAddText, size: 10.5, font: MONO, anchor: 'end', opacity: '0.8' })}
      ${txCode(diffX + 36, y + 297, '+     ?? lookupCachedStats(loadedChanges, edit.path);', { fill: theme.diffAddText, size: 11.2 })}
      ${tx(diffX + 26, y + 315, '103', { fill: theme.diffAddText, size: 10.5, font: MONO, anchor: 'end', opacity: '0.8' })}
      ${txCode(diffX + 36, y + 315, '+   return { path: edit.path, kind: edit.kind, stats };', { fill: theme.diffAddText, size: 11.2 })}

      ${tx(diffX + 26, y + 336, '104', { fill: theme.textFaint, size: 10.5, font: MONO, anchor: 'end' })}
      ${txCode(diffX + 36, y + 336, '  });', { fill: theme.textMuted, size: 11.2 })}

      ${hline(diffX, y + 353, diffX + diffW, theme)}
      ${tx(diffX + 12, y + 371, 'Show remaining 19 lines ▾', { fill: theme.textMuted, size: 11, weight: 500 })}
      ${tx(diffX + diffW - 12, y + 371, 'Open in Changes panel ↗', { fill: theme.accent, size: 11, weight: 500, anchor: 'end' })}

      <!-- B · Multi-File Batch Header (FIXED dual-color +96 green / -21 red!) -->
      ${tx(ix + 18, y + 402, 'B · MULTI-FILE PATCH GROUPING & INCOMPLETE / UNCONFIRMED / NO-DIFF STATES', { fill: theme.textFaint, size: 9.5, weight: 600, font: MONO })}
      ${ringRect(ix + 18, y + 411, iw - 18, 30, 7, theme.sidebar, theme, 'divider')}
      ${ic(ix + 28, y + 420, 13, theme.accentText, ICONS.gitDiff)}
      ${tx(ix + 47, y + 430.5, 'Edited 4 files across packages/ui & features', { fill: theme.text, size: 12, weight: 500 })}
      ${renderDiffStats(ix + iw - 28, y + 430.5, '+96', '-21', theme, 11)}
      ${ic(ix + iw - 20, y + 420, 12, theme.textMuted, ICONS.chevRight)}

      <!-- C · File Change Edge States (changesIncomplete, unconfirmed, observed, binary no-diff) -->
      ${ringRect(ix + 18, y + 449, iw - 18, 28, 7, theme.warnBg, theme, 'warn')}
      ${ic(ix + 28, y + 457, 12.5, theme.warnText, ICONS.warnTri)}
      ${tx(ix + 46, y + 467, 'Change list may be incomplete · Showing recorded edits only', { fill: theme.warnText, size: 11, weight: 500 })}

      ${renderKindBadge(ix + 18, y + 488, 'M', 'M', theme)}
      ${tx(ix + 39, y + 499, 'assets/icon-512.png', { fill: theme.text, size: 11.5, font: MONO })}
      <rect x="${ix + 186}" y="${y + 487}" width="118" height="16" rx="4" fill="${theme.chipBg}"/>
      ${tx(ix + 245, y + 498.5, 'No displayable diff', { fill: theme.textMuted, size: 9.5, font: MONO, anchor: 'middle' })}
      <rect x="${ix + iw - 134}" y="${y + 487}" width="134" height="16" rx="4" fill="${theme.warnBg}"/>
      ${tx(ix + iw - 67, y + 498.5, 'Observed · Unconfirmed', { fill: theme.warnText, size: 9.5, font: MONO, anchor: 'middle' })}
    </g>
  `;
}

// ============================================================================
// CARD 05 · REPLY MARKDOWN (TABLE, BLOCKQUOTE, CODEBLOCK) & 3-ACTION SELECTION BAR
// ============================================================================
export function renderCard05ReplyAndMarkdown(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;

  // Measured highlight over exact words "subtle surface contrast"
  const prefixText = 'Reply code blocks use ';
  const selectedText = 'subtle surface contrast';
  const hlX = ix + measureText(prefixText, 13.5, 400, false);
  const hlW = Math.round(measureText(selectedText, 13.5, 400, false));

  const bulletFlow = renderFlow(
    ix,
    y + 137,
    [
      { type: 'text', text: '• Defined in tokens via', size: 13, fill: theme.textSecondary },
      { type: 'code', gap: 6, text: 'ring-shadow-divider', size: 11 },
      { type: 'text', gap: 6, text: 'at', size: 13, fill: theme.textSecondary },
      {
        type: 'text',
        gap: 5,
        text: 'code-block.tsx:94',
        size: 12,
        mono: true,
        weight: 500,
        fill: theme.accent,
      },
    ],
    theme,
  );

  // 3-Action Floating Selection Toolbar: Copy | Quote | Discuss in Side
  const selBarW = 244;
  const selBarX = Math.round(hlX + hlW / 2 - selBarW / 2);

  return `
    ${renderCardFrame('05_Markdown富排版与划词浮条', x, y, w, h, '05 · Reply Markdown, GFM Table & 3-Action Selection', 'PROSE · TABLE · SIDE', theme)}

      <!-- Floating Selection Toolbar (Copy | Quote | Discuss in Side — exact match to ConversationSelection) -->
      ${renderFloatingSurface(selBarX, y + 48, selBarW, 28, 8, theme)}
      ${ic(selBarX + 9, y + 56.5, 11.5, theme.textMuted, ICONS.copy)}
      ${tx(selBarX + 24, y + 66, 'Copy', { fill: theme.text, size: 11.5, weight: 500 })}
      <line x1="${selBarX + 60}" y1="${y + 54}" x2="${selBarX + 60}" y2="${y + 70}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      <rect x="${selBarX + 65}" y="${y + 51}" width="62" height="22" rx="5" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      ${ic(selBarX + 72, y + 56.5, 11.5, theme.text, ICONS.quote)}
      ${tx(selBarX + 87, y + 66, 'Quote', { fill: theme.text, size: 11.5, weight: 600 })}
      ${ic(selBarX + 135, y + 56.5, 11.5, theme.textMuted, ICONS.gitFork)}
      ${tx(selBarX + 150, y + 66, 'Discuss in side', { fill: theme.text, size: 11.5, weight: 500 })}

      <!-- Heading + Exact Highlighted Phrase + Bullet -->
      ${tx(ix, y + 95, 'Why frameless code blocks blended into prose', { fill: theme.text, size: 14.5, weight: 600 })}
      <rect x="${+(hlX - 2).toFixed(1)}" y="${y + 104}" width="${hlW + 4}" height="18" rx="3" fill="${theme.accent}" fill-opacity="0.16"/>
      ${tx(ix, y + 117.5, 'Reply code blocks use subtle surface contrast so answers stay scannable:', { fill: theme.text, size: 13.5 })}
      ${bulletFlow.svg}

      <!-- Blockquote (border-s-2) -->
      <line x1="${ix + 1}" y1="${y + 149}" x2="${ix + 1}" y2="${y + 169}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="2" stroke-linecap="round"/>
      ${tx(ix + 12, y + 163, 'Clicking any workspace file path opens the side preview or shows an access error toast.', { fill: theme.textMuted, size: 12 })}

      <!-- GFM Table (ConversationMarkdown table styling) -->
      ${ringRect(ix, y + 178, iw, 88, 7, theme.canvas, theme, 'divider')}
      ${topRoundedRect(ix + 0.5, y + 178.5, iw - 1, 26, 6.5, theme.sidebar)}
      ${tx(ix + 12, y + 195.5, 'Surface Role', { fill: theme.textSecondary, size: 11.5, weight: 600 })}
      ${tx(ix + 196, y + 195.5, 'Token', { fill: theme.textSecondary, size: 11.5, weight: 600 })}
      ${tx(ix + 390, y + 195.5, 'Type / Leading', { fill: theme.textSecondary, size: 11.5, weight: 600 })}
      ${hline(ix, y + 205, ix + iw, theme)}
      ${tx(ix + 12, y + 224, 'Reply prose', { fill: theme.text, size: 11.5 })}
      ${tx(ix + 196, y + 224, 'text-conversation', { fill: theme.textMuted, size: 11, font: MONO })}
      ${tx(ix + 390, y + 224, '14px / 22.75px (1.625)', { fill: theme.textMuted, size: 11, font: MONO })}
      ${hline(ix, y + 235, ix + iw, theme)}
      ${tx(ix + 12, y + 254, 'Reply code block', { fill: theme.text, size: 11.5 })}
      ${tx(ix + 196, y + 254, 'bg-code · ring-shadow', { fill: theme.textMuted, size: 11, font: MONO })}
      ${tx(ix + 390, y + 254, '13px / 17.9px (SF Mono)', { fill: theme.textMuted, size: 11, font: MONO })}

      <!-- Upgraded CodeBlock (top-only rounded header + preserved indent!) -->
      ${ringRect(ix, y + 278, iw, 146, 8, theme.codeBg, theme, 'divider')}
      ${topRoundedRect(ix + 0.5, y + 278.5, iw - 1, 27, 7.5, theme.codeHeaderBg)}
      ${ic(ix + 11, y + 286, 12, theme.textMuted, ICONS.fileCode)}
      ${tx(ix + 28, y + 296, 'typescript  ·  packages/ui/src/components/code-block/code-block.tsx', { fill: theme.textMuted, size: 11, font: MONO })}
      ${ic(ix + iw - 22, y + 286, 12, theme.textMuted, ICONS.copy)}
      ${hline(ix, y + 306, ix + iw, theme)}

      ${tx(ix + 26, y + 325, '92', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
      ${txCode(ix + 40, y + 325, 'export function resolveCodeSurface(appearance: CodeAppearance) {', { fill: theme.textSecondary, size: 12 })}
      <rect x="${ix + 1}" y="${y + 332}" width="${iw - 2}" height="21" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      <rect x="${ix + 1}" y="${y + 332}" width="2.5" height="21" fill="${theme.accent}"/>
      ${tx(ix + 26, y + 347, '93', { fill: theme.text, size: 11, font: MONO, weight: 600, anchor: 'end' })}
      ${txCode(ix + 40, y + 347, "  return appearance === 'card' ? 'bg-code ring-shadow-divider' : '';", { fill: theme.text, size: 12 })}
      ${tx(ix + 26, y + 369, '94', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
      ${txCode(ix + 40, y + 369, '}', { fill: theme.textSecondary, size: 12 })}
      ${tx(ix + 26, y + 391, '95', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
      ${txCode(ix + 40, y + 391, '// Virtualizes rows automatically beyond 80 lines', { fill: theme.textFaint, size: 11.5 })}
      ${tx(ix + 26, y + 412, '96', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
      ${txCode(ix + 40, y + 412, 'export const CODE_VIRTUAL_THRESHOLD = 80;', { fill: theme.textSecondary, size: 12 })}

      <!-- Completed Turn Action Bar -->
      ${tx(ix, y + 448, 'Today 13:28', { fill: theme.textFaint, size: 11, font: MONO })}
      ${ic(ix + 84, y + 438.5, 12.5, theme.textMuted, ICONS.copy)}
      ${tx(ix + 101, y + 448, 'Copy', { fill: theme.textMuted, size: 11.5 })}
      ${ic(ix + 144, y + 438.5, 12.5, theme.textMuted, ICONS.gitFork)}
      ${tx(ix + 161, y + 448, 'Fork from turn', { fill: theme.textMuted, size: 11.5 })}
      ${tx(ix + iw, y + 448, '142 tokens · 4.2s', { fill: theme.textFaint, size: 10.5, font: MONO, anchor: 'end' })}
    </g>
  `;
}

// ============================================================================
// CARD 06 · AGENT GENERATED MEDIA (IMAGE), ERROR ITEM & TURN LIFECYCLE FOOTERS
// ============================================================================
export function renderCard06MediaAndErrors(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;
  const isDark = theme.slug === 'dark';

  return `
    ${renderCardFrame('06_智能体媒体图片错误与回合状态', x, y, w, h, '06 · Agent Images, Error Items & Turn Lifecycle Footers', 'IMAGE · ERROR · FOOTERS', theme)}

      <!-- A · item.kind === 'image' (Ready / Loading / Failed) -->
      ${tx(ix, y + 58, 'A · AGENT-GENERATED IMAGE ITEM (READY · LOADING · FAILED RETRY)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}

      <!-- Ready Image Card (left 250px) -->
      ${ringRect(ix, y + 68, 250, 114, 9, theme.codeBg, theme, 'divider')}
      <!-- Stylized chart mockup inside image -->
      <rect x="${ix + 12}" y="${y + 80}" width="226" height="68" rx="5" fill="${isDark ? '#151c28' : '#eef4fa'}"/>
      <rect x="${ix + 24}" y="${y + 116}" width="22" height="24" rx="2.5" fill="${theme.accent}" fill-opacity="0.45"/>
      <rect x="${ix + 54}" y="${y + 104}" width="22" height="36" rx="2.5" fill="${theme.accent}" fill-opacity="0.65"/>
      <rect x="${ix + 84}" y="${y + 92}" width="22" height="48" rx="2.5" fill="${theme.accent}" fill-opacity="0.85"/>
      <rect x="${ix + 114}" y="${y + 110}" width="22" height="30" rx="2.5" fill="${theme.successText}" fill-opacity="0.55"/>
      <rect x="${ix + 144}" y="${y + 88}" width="22" height="52" rx="2.5" fill="${theme.successText}" fill-opacity="0.78"/>
      <rect x="${ix + 174}" y="${y + 98}" width="22" height="42" rx="2.5" fill="${theme.accent}" fill-opacity="0.6"/>
      ${ic(ix + 12, y + 157, 12, theme.textMuted, ICONS.eye)}
      ${tx(ix + 28, y + 167, 'View image', { fill: theme.textSecondary, size: 11.5, weight: 500 })}
      ${tx(ix + 238, y + 167, 'PNG · 1280×720', { fill: theme.textFaint, size: 10, font: MONO, anchor: 'end' })}

      <!-- Loading & Error Image States (right 312px stacked) -->
      ${ringRect(ix + 262, y + 68, iw - 262, 50, 8, theme.sidebar, theme, 'divider')}
      ${ic(ix + 276, y + 86.5, 13, theme.accent, ICONS.loader)}
      ${tx(ix + 296, y + 97, 'Loading image…', { fill: theme.textMuted, size: 12 })}
      ${tx(ix + iw - 12, y + 97, 'holdImage()', { fill: theme.textFaint, size: 10, font: MONO, anchor: 'end' })}

      ${ringRect(ix + 262, y + 126, iw - 262, 56, 8, theme.dangerBg, theme, 'danger')}
      ${ic(ix + 276, y + 141, 13, theme.dangerText, ICONS.alert)}
      ${tx(ix + 296, y + 151.5, 'Unable to load image preview', { fill: theme.dangerText, size: 11.5, weight: 500 })}
      ${tx(ix + 296, y + 169, 'Retry preview ↻', { fill: theme.text, size: 11, weight: 600 })}

      ${hline(ix, y + 198, ix + iw, theme)}

      <!-- B · item.kind === 'error' (Structured Execution Error Item inside Timeline) -->
      ${tx(ix, y + 216, 'B · IN-STREAM EXECUTION ERROR ITEM (ITEM.KIND === "ERROR")', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      ${ringRect(ix, y + 225, iw, 54, 8, theme.dangerBg, theme, 'danger')}
      ${ic(ix + 12, y + 237, 13.5, theme.dangerText, ICONS.alert)}
      ${tx(ix + 32, y + 247.5, 'Execution error · Tool runner crashed unexpectedly', { fill: theme.dangerText, size: 12, weight: 600 })}
      ${tx(ix + 32, y + 266, 'Provider process exited with signal SIGKILL while reading workspace index.', { fill: theme.textSecondary, size: 11.5 })}
      ${tx(ix + iw - 12, y + 247.5, 'trace_id logged', { fill: theme.textFaint, size: 10, font: MONO, anchor: 'end' })}

      ${hline(ix, y + 294, ix + iw, theme)}

      <!-- C · All 4 Turn Lifecycle Footers (showProcessing / Streaming / Interrupted / Failed) -->
      ${tx(ix, y + 312, 'C · TURN LIFECYCLE FOOTERS (PROCESSING · STREAMING · INTERRUPTED · FAILED)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}

      <!-- 1. Initial showProcessing (turn started, before first token/tool) -->
      ${ic(ix + 2, y + 326, 13, theme.textMuted, ICONS.loader)}
      ${tx(ix + 21, y + 336.5, 'Running', { fill: theme.textSecondary, size: 12, weight: 500 })}
      ${tx(ix + 78, y + 336.5, '·  Shown when turn.showProcessing is true before first row arrives', { fill: theme.textFaint, size: 11 })}

      <!-- 2. Active Streaming Reply -->
      <circle cx="${ix + 8}" cy="${y + 359}" r="3.5" fill="${theme.accent}"/>
      ${tx(ix + 21, y + 363, 'Generating reply…', { fill: theme.textMuted, size: 12 })}

      <!-- 3. Interrupted Turn Footer (Continue generating — generous button width) -->
      ${ringRect(ix, y + 378, iw, 38, 8, theme.sidebar, theme, 'divider')}
      ${ic(ix + 12, y + 390.5, 13.5, theme.warnText, ICONS.alert)}
      ${tx(ix + 32, y + 401, 'Stopped · Partial output preserved', { fill: theme.textSecondary, size: 12, weight: 500 })}
      ${ringRect(ix + iw - 156, y + 385, 146, 24, 6, theme.canvas, theme, 'control')}
      ${ic(ix + iw - 146, y + 391.5, 11.5, theme.text, ICONS.rotateCcw)}
      ${tx(ix + iw - 129, y + 401, 'Continue generating', { fill: theme.text, size: 11.2, weight: 500 })}

      <!-- 4. Failed Turn Footer (Retry) -->
      ${ringRect(ix, y + 424, iw, 44, 8, theme.dangerBg, theme, 'danger')}
      ${ic(ix + 12, y + 439.5, 13.5, theme.dangerText, ICONS.alert)}
      ${tx(ix + 32, y + 443, 'Failed · Provider request timed out after 120s', { fill: theme.dangerText, size: 12, weight: 500 })}
      ${tx(ix + 32, y + 459, 'Previous turns remain intact; retrying creates a fresh run.', { fill: theme.textMuted, size: 11 })}
      ${ringRect(ix + iw - 76, y + 434, 66, 24, 6, theme.canvas, theme, 'control')}
      ${ic(ix + iw - 66, y + 440.5, 11.5, theme.text, ICONS.rotateCcw)}
      ${tx(ix + iw - 49, y + 450, 'Retry', { fill: theme.text, size: 11.5, weight: 600 })}
    </g>
  `;
}

// ============================================================================
// CARD 07 · SUBAGENT DELEGATIONS (ALL 5 STATES) & COMPACTION / SYSTEM NOTICES
// ============================================================================
export function renderCard07SubagentsAndNotices(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;

  function subagentCard(
    cy,
    provider,
    dotColor,
    title,
    sub,
    statusLabel,
    statusColor,
    ringKind = 'divider',
  ) {
    const logo =
      provider === 'claude'
        ? claudeLogo(ix + 15, cy + 12.5, 14, theme.claude)
        : provider === 'codex'
          ? openaiLogo(ix + 15, cy + 12.5, 14, theme.openai)
          : renderAntigravityLogo(ix + 15, cy + 12.5, 14, theme.antigravity);
    return `
      ${ringRect(ix, cy, iw, 48, 9, theme.sidebar, theme, ringKind)}
      <rect x="${ix + 10}" y="${cy + 7.5}" width="24" height="24" rx="6" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="0.6"/>
      ${logo}
      <circle cx="${ix + 33}" cy="${cy + 30.5}" r="3.5" fill="${dotColor}" stroke="${theme.sidebar}" stroke-width="1.3"/>
      ${tx(ix + 44, cy + 20.5, title, { fill: theme.text, size: 12, weight: 600 })}
      ${tx(ix + 44, cy + 36.5, sub, { fill: theme.textMuted, size: 11 })}
      ${tx(ix + iw - 26, cy + 27.5, statusLabel, { fill: statusColor, size: 10.5, font: MONO, weight: 500, anchor: 'end' })}
      ${ic(ix + iw - 20, cy + 18, 12, theme.textMuted, ICONS.chevRight)}
    `;
  }

  // Exact centered system notices
  const compactRunning = renderFlow(
    0,
    0,
    [
      { type: 'icon', icon: ICONS.loader, size: 12, color: theme.accent, textSize: 11.5 },
      {
        type: 'text',
        gap: 6,
        text: 'Compacting conversation context…',
        size: 11.5,
        fill: theme.textSecondary,
      },
    ],
    theme,
  );
  const crX = Math.round(ix + (iw - compactRunning.endX) / 2);

  const compactDone = renderFlow(
    0,
    0,
    [
      { type: 'icon', icon: ICONS.layers, size: 12, color: theme.textMuted, textSize: 11.5 },
      {
        type: 'text',
        gap: 6,
        text: 'Compacted conversation context · 84k tokens freed',
        size: 11.5,
        fill: theme.textMuted,
      },
    ],
    theme,
  );
  const cdX = Math.round(ix + (iw - compactDone.endX) / 2);

  const wakeFlowMeasure = renderFlow(
    0,
    0,
    [
      {
        type: 'text',
        text: 'Subtask "Verify Storybook contrast" completed',
        size: 11.5,
        fill: theme.textMuted,
      },
      { type: 'text', gap: 14, text: 'View ↗', size: 11.5, weight: 500, fill: theme.accent },
    ],
    theme,
  );
  const wkX = Math.round(ix + (iw - wakeFlowMeasure.endX) / 2);
  const wakeRendered = renderFlow(
    wkX,
    textY(y + 454, 11.5),
    [
      {
        type: 'text',
        text: 'Subtask "Verify Storybook contrast" completed',
        size: 11.5,
        fill: theme.textMuted,
      },
      { type: 'text', gap: 14, text: 'View ↗', size: 11.5, weight: 500, fill: theme.accent },
    ],
    theme,
  );

  const swW = measureText('Switched model to Claude Opus 4.7 · High effort', 11, 400, false);
  const swX = Math.round(ix + (iw - swW) / 2);

  return `
    ${renderCardFrame('07_子智能体五态与系统分隔提示', x, y, w, h, '07 · Subagent Delegation (5 States) & System Notices', 'ALL 5 STATES · COMPACT', theme)}

      ${tx(ix, y + 58, 'A · DELEGATION CARDS (STAY VISIBLE OUTSIDE COLLAPSED WORK TOGGLE)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}

      ${subagentCard(y + 67, 'claude', theme.accent, 'Audit daemon store transaction boundaries', 'Reading internal/modules/agentconversation/internal/data…', 'Running · 34s', theme.accent)}
      ${subagentCard(y + 122, 'codex', theme.warnText, 'Generate SQLite migration & error codes', 'Needs your confirmation: Run make gen-codes', 'Awaiting confirm', theme.warnText, 'warn')}
      ${subagentCard(y + 177, 'antigravity', theme.successText, 'Verify Storybook light/dark contrast', 'Checked 14 transcript stories in headless Chromium', 'Done · 1m 12s', theme.successText)}
      ${subagentCard(y + 232, 'claude', theme.dangerText, 'Run full integration benchmark', 'Child session stopped: provider rate limit exceeded', 'Failed', theme.dangerText, 'danger')}
      ${subagentCard(y + 287, 'codex', theme.textFaint, 'Backfill legacy session fixtures', 'Stopped by parent conversation (ErrCancelledByParent)', 'Stopped', theme.textMuted)}

      ${hline(ix, y + 349, ix + iw, theme)}

      <!-- B · Compaction (In-Progress + Completed), Wake Notice & Model Switch -->
      ${tx(ix, y + 367, 'B · INLINE COMPACTION (IN_PROGRESS & COMPLETED) + WAKE & MODEL NOTICES', { fill: theme.textFaint, size: 9.5, weight: 600, font: MONO })}

      <!-- Compaction in_progress -->
      <line x1="${ix}" y1="${y + 390}" x2="${crX - 10}" y2="${y + 390}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${
        renderFlow(
          crX,
          textY(y + 390, 11.5),
          [
            { type: 'icon', icon: ICONS.loader, size: 12, color: theme.accent, textSize: 11.5 },
            {
              type: 'text',
              gap: 6,
              text: 'Compacting conversation context…',
              size: 11.5,
              fill: theme.textSecondary,
            },
          ],
          theme,
        ).svg
      }
      <line x1="${crX + compactRunning.endX + 10}" y1="${y + 390}" x2="${ix + iw}" y2="${y + 390}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

      <!-- Compaction completed -->
      <line x1="${ix}" y1="${y + 422}" x2="${cdX - 10}" y2="${y + 422}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${
        renderFlow(
          cdX,
          textY(y + 422, 11.5),
          [
            { type: 'icon', icon: ICONS.layers, size: 12, color: theme.textMuted, textSize: 11.5 },
            {
              type: 'text',
              gap: 6,
              text: 'Compacted conversation context · 84k tokens freed',
              size: 11.5,
              fill: theme.textMuted,
            },
          ],
          theme,
        ).svg
      }
      <line x1="${cdX + compactDone.endX + 10}" y1="${y + 422}" x2="${ix + iw}" y2="${y + 422}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

      <!-- Wake notice (message.kind === 'delegation') -->
      <line x1="${ix}" y1="${y + 454}" x2="${wkX - 10}" y2="${y + 454}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${wakeRendered.svg}
      <line x1="${wakeRendered.endX + 10}" y1="${y + 454}" x2="${ix + iw}" y2="${y + 454}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

      <!-- Model switch notice -->
      <line x1="${ix}" y1="${y + 486}" x2="${swX - 10}" y2="${y + 486}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${tx(ix + iw / 2, textY(y + 486, 11), 'Switched model to Claude Opus 4.7 · High effort', { fill: theme.textFaint, size: 11, anchor: 'middle' })}
      <line x1="${swX + swW + 10}" y1="${y + 486}" x2="${ix + iw}" y2="${y + 486}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    </g>
  `;
}
