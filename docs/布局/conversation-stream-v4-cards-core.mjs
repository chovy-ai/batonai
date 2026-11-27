import {
  boxY,
  claudeLogo,
  hline,
  ICONS,
  ic,
  iconY,
  MONO,
  measureFlow,
  measureText,
  openaiLogo,
  renderAntigravityLogo,
  renderCardFrame,
  renderCenteredOriginDivider,
  renderDiffStats,
  renderFloatingSurface,
  renderFlowCY,
  renderFlowRightCY,
  renderKindBadge,
  renderMonogram,
  ringRect,
  textY,
  topRoundedRect,
  tx,
  txCode,
} from './conversation-stream-v4-primitives.mjs';

// ============================================================================
// SECTION A · HERO FULL-COLUMN SHOWCASE (Borderless Resting + Steered Streaming)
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

  // Header breadcrumb — NO resting hover box! Strict symmetric 8px spacing around '/'
  const hdrCY = y + 20;
  const headerFlow = renderFlowCY(
    x + 42,
    hdrCY,
    [
      { type: 'text', text: 'new-multica', size: 12.5, fill: theme.textMuted },
      { type: 'text', gap: 8, text: '/', size: 12.5, fill: theme.textMuted, opacity: '0.45' },
      {
        type: 'text',
        gap: 8,
        text: 'Main conversation GUI alignment',
        size: 12.5,
        fill: theme.textMuted,
      },
      { type: 'text', gap: 8, text: '/', size: 12.5, fill: theme.textMuted, opacity: '0.45' },
      {
        type: 'text',
        gap: 8,
        text: 'Refactor assistant work timeline & diff rendering',
        size: 13,
        weight: 600,
        fill: theme.text,
      },
    ],
    theme,
  );

  // Turn 01 user bubble inline text (rowCY aligned)
  const turn1UserFlow = renderFlowCY(
    colX + 210,
    y + 127,
    [
      { type: 'text', text: 'Audit scroll anchoring in', size: 13.5, fill: theme.text },
      { type: 'icon', gap: 6, icon: ICONS.fileCode, size: 12.5, color: theme.accent },
      {
        type: 'text',
        gap: 4,
        text: 'conversation-turn-panel.tsx',
        size: 12,
        mono: true,
        weight: 500,
        fill: theme.accent,
      },
      { type: 'text', gap: 6, text: 'and subagents.', size: 13.5, fill: theme.text },
    ],
    theme,
  );

  // Turn 01 quiet work toggle — NO resting background/border!
  const workCY = y + 165;
  const workFlow = renderFlowCY(
    colX,
    workCY,
    [
      { type: 'text', text: 'Worked for 48s', size: 12, weight: 500, fill: theme.textSecondary },
      { type: 'text', gap: 6, text: '·', size: 12, fill: theme.textFaint },
      { type: 'text', gap: 6, text: 'Edited 2 files', size: 12, fill: theme.textMuted },
      {
        type: 'text',
        gap: 7,
        text: '+42',
        size: 11,
        mono: true,
        weight: 600,
        fill: theme.diffAddText,
      },
      {
        type: 'text',
        gap: 5,
        text: '-11',
        size: 11,
        mono: true,
        weight: 600,
        fill: theme.diffDelText,
      },
      { type: 'text', gap: 6, text: '·', size: 12, fill: theme.textFaint },
      { type: 'text', gap: 6, text: '3 commands', size: 12, fill: theme.textMuted },
      { type: 'text', gap: 6, text: '·', size: 12, fill: theme.textFaint },
      { type: 'text', gap: 6, text: '4 reads', size: 12, fill: theme.textMuted },
      { type: 'icon', gap: 6, icon: ICONS.chevRight, size: 11.5, color: theme.textMuted },
    ],
    theme,
  );

  // Turn 01 Subagent delegation row — borderless resting state (matches ConversationDelegationCard)
  const sub1CY = y + 198;
  const sub1Flow = renderFlowCY(
    colX + 30,
    sub1CY,
    [
      {
        type: 'text',
        text: 'Verify virtualizer height measurement',
        size: 12,
        weight: 500,
        fill: theme.text,
      },
      { type: 'text', gap: 6, text: '·', size: 12, fill: theme.textFaint },
      {
        type: 'text',
        gap: 6,
        text: 'Checked 120-turn dynamic resize without drift',
        size: 11.5,
        fill: theme.textMuted,
      },
    ],
    theme,
  );
  const sub1Right = renderFlowRightCY(
    colX + colW,
    sub1CY,
    [
      { type: 'text', text: 'Done · 19s', size: 11, mono: true, fill: theme.successText },
      { type: 'icon', gap: 6, icon: ICONS.chevRight, size: 11.5, color: theme.textMuted },
    ],
    theme,
  );

  // Turn 01 final reply + cleanly aligned action footer
  const replyFlow = renderFlowCY(
    colX,
    y + 231,
    [
      { type: 'text', text: 'Updated work toggling to call', size: 14, fill: theme.text },
      { type: 'code', gap: 6, text: 'preservePosition', size: 11.5 },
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
  const replyFooter = renderFlowCY(
    colX,
    y + 253,
    [
      { type: 'text', text: 'Today 13:25', size: 11, mono: true, fill: theme.textFaint },
      { type: 'icon', gap: 12, icon: ICONS.copy, size: 12, color: theme.textMuted },
      { type: 'icon', gap: 10, icon: ICONS.gitFork, size: 12, color: theme.textMuted },
    ],
    theme,
  );

  // Turn 02 Live Rail — ALL leading icons centered on anchorCX = colX + 24.5, ALL text starts at colX + 38!
  const anchorCX = colX + 24.5;
  const textX = colX + 38;
  const s1CY = y + 328;
  const s2CY = y + 353;
  const s3CY = y + 378;
  const s4CY = y + 403;

  const step1Flow = renderFlowCY(
    textX,
    s1CY,
    [
      { type: 'text', text: 'Thought', size: 12, weight: 500, fill: theme.textMuted },
      {
        type: 'text',
        gap: 7,
        text: 'Extract primary path, search query, and MCP server from Item.input…',
        size: 12,
        fill: theme.textMuted,
      },
    ],
    theme,
  );
  const step1Right = renderFlowRightCY(
    colX + colW,
    s1CY,
    [
      { type: 'text', text: '1.4s', size: 11, mono: true, fill: theme.textFaint },
      { type: 'icon', gap: 6, icon: ICONS.chevRight, size: 11.5, color: theme.textMuted },
    ],
    theme,
  );

  const step2Flow = renderFlowCY(
    textX,
    s2CY,
    [
      { type: 'text', text: 'Read', size: 12, weight: 500, fill: theme.text },
      {
        type: 'text',
        gap: 7,
        text: 'conversation-tool-entry.tsx, conversation-tool-details.tsx',
        size: 11.5,
        mono: true,
        fill: theme.textMuted,
      },
    ],
    theme,
  );
  const step2Right = renderFlowRightCY(
    colX + colW,
    s2CY,
    [
      { type: 'text', text: '2 files', size: 11, mono: true, fill: theme.textFaint },
      { type: 'icon', gap: 6, icon: ICONS.chevRight, size: 11.5, color: theme.textMuted },
    ],
    theme,
  );

  // Steered mid-turn bubble
  const steerCY = y + 492;
  const steerFlow = renderFlowCY(
    colX + 366,
    steerCY,
    [
      {
        type: 'chip',
        text: 'Steered',
        size: 9.5,
        bg: theme.accentBg,
        fill: theme.accentText,
        h: 17,
        padX: 6,
      },
      {
        type: 'text',
        gap: 8,
        text: 'Also verify light-mode diff contrast while running.',
        size: 12.5,
        fill: theme.text,
      },
    ],
    theme,
  );

  // Floating resource card rows (4 authentic rows)
  const resRows = [
    { icon: ICONS.gitDiff, label: 'Changes', metaKind: 'diff', add: '+70', del: '-20' },
    { icon: ICONS.gitPr, label: 'Pull requests', meta: 'PR #83', metaColor: theme.successText },
    { icon: ICONS.folder, label: 'Files', meta: 'new-multica', metaColor: theme.textMuted },
    { icon: ICONS.eye, label: 'Preview', meta: '1 tab', metaColor: theme.accentText },
  ];

  // Right header model pill + icons
  const claudePillW = Math.round(12 + 6 + measureText('Claude 4.6', 10.5, 500, false) + 16);
  const claudePillX = x + w - 80 - claudePillW;

  return `
    <g id="00_整窗对话流实景_${theme.slug}">
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="0.9"/>

      <!-- 40px Conversation Page Header (Clean resting breadcrumb — NO hover bg box) -->
      ${renderMonogram(x + 16, hdrCY, 'NM', theme)}
      ${headerFlow.svg}
      <rect x="${claudePillX}" y="${boxY(hdrCY, 20)}" width="${claudePillW}" height="20" rx="5" fill="${theme.chipBg}"/>
      ${claudeLogo(claudePillX + 8, iconY(hdrCY, 12), 12, theme.claude)}
      ${tx(claudePillX + 25, textY(hdrCY, 10.5), 'Claude 4.6', { fill: theme.textMuted, size: 10.5, weight: 500 })}
      ${ic(x + w - 60, iconY(hdrCY, 14), 14, theme.textMuted, ICONS.ellipsis)}
      ${ic(x + w - 34, iconY(hdrCY, 14), 14, theme.textMuted, ICONS.panelRight)}
      ${hline(x, y + 40, x + w, theme)}

      <!-- Subtle Top Scroll Fade -->
      <rect x="${x + 1}" y="${y + 41}" width="${w - 2}" height="12" fill="url(#cs-fade-top-${theme.slug})"/>

      <!-- Borderless Resting In-Stream Origin Divider (NO border/bg when not hovered!) -->
      ${renderCenteredOriginDivider(colX, y + 63, colW, ICONS.gitFork, theme.textMuted, 'Forked from', 'Main conversation GUI alignment', theme, false)}

      <!-- TURN 01: Completed Turn (Borderless Resting Work Toggle + Borderless Subagent + Final Reply) -->
      <g id="回合01_已完成默认折叠态_${theme.slug}">
        <rect x="${colX + 196}" y="${y + 84}" width="524" height="60" rx="12" fill="${theme.bubbleBg}"/>
        <line x1="${colX + 210}" y1="${y + 95}" x2="${colX + 210}" y2="${y + 109}" stroke="${theme.textMuted}" stroke-opacity="0.45" stroke-width="2" stroke-linecap="round"/>
        ${tx(colX + 218, textY(y + 102, 11.5), 'Keep intermediate reasoning and tool logs compact on completed turns', { fill: theme.textMuted, size: 11.5 })}
        ${turn1UserFlow.svg}

        <!-- Quiet Single-Line Work Toggle (borderless, no resting bg) -->
        ${workFlow.svg}

        <!-- Subagent Delegation Row (borderless resting state matching ConversationDelegationCard) -->
        ${openaiLogo(colX + 4, iconY(sub1CY, 14), 14, theme.openai)}
        <circle cx="${colX + 18}" cy="${sub1CY + 6}" r="3" fill="${theme.successText}" stroke="${theme.canvas}" stroke-width="1.2"/>
        ${sub1Flow.svg}
        ${sub1Right.svg}

        <!-- Final Reply Prose + Turn Actions Footer -->
        ${replyFlow.svg}
        ${replyFooter.svg}
      </g>

      <!-- TURN 02: Active Streaming Turn + Mid-Turn Steered User Message -->
      <g id="回合02_运行中流式展开态_${theme.slug}">
        <rect x="${colX + 278}" y="${y + 273}" width="442" height="36" rx="12" fill="${theme.bubbleBg}"/>
        ${tx(colX + 292, textY(y + 291, 13.5), 'Now wire tool input previews and run the transcript unit tests.', { fill: theme.text, size: 13.5 })}

        <!-- Live Vertical Work Rail -->
        <line x1="${colX + 7}" y1="${s1CY - 6}" x2="${colX + 7}" y2="${y + 468}" stroke="${theme.railLine}" stroke-opacity="${theme.railLineOp}" stroke-width="1"/>

        <!-- Step 1: Thought -->
        ${ic(anchorCX - 6.5, iconY(s1CY, 13), 13, theme.textMuted, ICONS.sparkle)}
        ${step1Flow.svg}
        ${step1Right.svg}

        <!-- Step 2: Read -->
        ${ic(anchorCX - 6.5, iconY(s2CY, 13), 13, theme.textMuted, ICONS.fileText)}
        ${step2Flow.svg}
        ${step2Right.svg}

        <!-- Step 3: File Change -->
        ${renderKindBadge(anchorCX, s3CY, 'M', 'M', theme)}
        ${tx(textX, textY(s3CY, 11.5), 'packages/features/.../transcript/conversation-tool-entry.tsx', { fill: theme.text, size: 11.5, font: MONO })}
        ${renderDiffStats(colX + colW - 18, s3CY, '+28', '-9', theme, 11)}
        ${ic(colX + colW - 11.5, iconY(s3CY, 11.5), 11.5, theme.textMuted, ICONS.chevRight)}

        <!-- Step 4: Active Streaming Bash -->
        <circle cx="${anchorCX}" cy="${s4CY}" r="3.5" fill="${theme.accent}"/>
        ${tx(textX, textY(s4CY, 11.5), 'pnpm --filter @batonai/ui test conversation-tool', { fill: theme.text, size: 11.5, font: MONO, weight: 500 })}
        ${tx(colX + colW, textY(s4CY, 11), 'Running · 2.4s', { fill: theme.accent, size: 11, font: MONO, weight: 500, anchor: 'end' })}

        ${ringRect(textX, y + 414, colW - 38, 54, 7, theme.codeBg, theme, 'divider')}
        ${txCode(textX + 10, textY(y + 425, 11), 'RUN  v3.0.5  packages/ui', { fill: theme.textFaint, size: 11 })}
        ${txCode(textX + 10, textY(y + 441, 11), '✓ conversation-file-change-entry.test.tsx (4 tests) 118ms', { fill: theme.successText, size: 11 })}
        ${txCode(textX + 10, textY(y + 457, 11), '› running conversation-tool-details.test.tsx…', { fill: theme.textMuted, size: 11 })}

        <!-- Mid-Turn Steered Follow-Up Message -->
        <rect x="${colX + 356}" y="${y + 476}" width="364" height="32" rx="10" fill="${theme.bubbleBg}"/>
        ${steerFlow.svg}
      </g>

      <!-- Floating Scroll-to-Latest Pill -->
      ${renderFloatingSurface(colX + colW / 2 - 14, y + 514, 28, 28, 14, theme)}
      ${ic(colX + colW / 2 - 7, y + 521, 14, theme.textSecondary, ICONS.chevronsDown)}

      <!-- Bottom Compact Running Composer Bar -->
      <rect x="${colX}" y="${y + 554}" width="${colW}" height="46" rx="14" fill="${theme.shadowColor}" fill-opacity="${trayShadowOp}" filter="url(#${trayFilter})"/>
      ${ringRect(colX, y + 552, colW, 46, 14, theme.composerInner, theme, 'control')}
      ${tx(colX + 16, textY(y + 575, 13), 'Send a message to steer or queue for next turn…', { fill: theme.textMuted, size: 13, opacity: '0.85' })}
      <circle cx="${colX + colW - 23}" cy="${y + 575}" r="13" fill="${theme.actionFill}"/>
      <rect x="${colX + colW - 27.5}" y="${y + 570.5}" width="9" height="9" rx="1.8" fill="${theme.actionText}"/>

      <!-- Right Reserved 248px Authentic ConversationFloatingResources Card -->
      <g id="右栏资源浮框_248px_${theme.slug}">
        ${ringRect(resX, y + 84, resW, 178, 10, theme.sidebar, theme, 'divider')}
        ${renderMonogram(resX + 12, y + 103, 'NM', theme)}
        ${tx(resX + 37, textY(y + 103, 12), 'new-multica', { fill: theme.text, size: 12, weight: 600 })}
        ${ic(resX + resW - 25, iconY(y + 103, 13), 13, theme.textMuted, ICONS.folderOpen)}
        ${hline(resX, y + 122, resX + resW, theme)}

        ${resRows
          .map((row, idx) => {
            const ry = y + 122 + idx * 35;
            const cy = ry + 17.5;
            const sep = idx > 0 ? hline(resX + 10, ry, resX + resW - 10, theme) : '';
            const metaSvg =
              row.metaKind === 'diff'
                ? renderDiffStats(resX + resW - 12, cy, row.add, row.del, theme, 11)
                : tx(resX + resW - 12, textY(cy, 11), row.meta, {
                    fill: row.metaColor,
                    size: 11,
                    font: MONO,
                    anchor: 'end',
                  });
            return `
              ${sep}
              ${ic(resX + 13, iconY(cy, 13), 13, theme.textMuted, row.icon)}
              ${tx(resX + 33, textY(cy, 12), row.label, { fill: theme.textSecondary, size: 12, weight: 500 })}
              ${metaSvg}
            `;
          })
          .join('')}
      </g>

      <!-- Right-Edge Turn Navigator Ticks + Hover Preview -->
      <g id="右边缘回合刻度轨_${theme.slug}">
        <rect x="${railTickX - 8}" y="${y + 296}" width="10" height="2" rx="1" fill="${theme.textMuted}" fill-opacity="0.38"/>
        <rect x="${railTickX - 8}" y="${y + 310}" width="10" height="2" rx="1" fill="${theme.textMuted}" fill-opacity="0.38"/>
        <rect x="${railTickX - 12}" y="${y + 324}" width="14" height="2.4" rx="1.2" fill="${theme.text}"/>
        <rect x="${railTickX - 8}" y="${y + 338}" width="10" height="2" rx="1" fill="${theme.accent}"/>
        ${renderFloatingSurface(resX, y + 292, resW, 58, 8, theme)}
        ${tx(resX + 12, textY(y + 308, 11.5), 'Turn 3 · Audit scroll anchoring', { fill: theme.text, size: 11.5, weight: 600 })}
        ${tx(resX + 12, textY(y + 324, 10.5), 'Worked for 48s · Edited 2 files', { fill: theme.textMuted, size: 10.5 })}
        ${tx(resX + 12, textY(y + 339, 10), 'Today 13:25', { fill: theme.textFaint, size: 10, font: MONO })}
      </g>
    </g>
  `;
}

// ============================================================================
// CARD 01 · THINKING (REASONING) UI — 3 LIFECYCLE STATES (BORDERLESS RESTING)
// ============================================================================
export function renderCard01Thinking(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;
  const railX = ix + 7;
  const anchorCX = ix + 24.5;
  const textX = ix + 38;

  const aCY = y + 79;
  const bCY = y + 201;
  const cCY = y + 266;

  const stateAHead = renderFlowCY(
    textX,
    aCY,
    [
      { type: 'text', text: 'Thinking…', size: 12, weight: 500, fill: theme.text },
      {
        type: 'text',
        gap: 6,
        text: 'Checking virtualizer dynamic height measurement',
        size: 12,
        fill: theme.textMuted,
      },
    ],
    theme,
  );
  const stateBHead = renderFlowCY(
    textX,
    bCY,
    [
      { type: 'text', text: 'Thought', size: 12, weight: 500, fill: theme.textMuted },
      {
        type: 'text',
        gap: 7,
        text: 'Trace how ConversationToolEntry maps Item.input to subtitle…',
        size: 12,
        fill: theme.textMuted,
      },
    ],
    theme,
  );
  const stateBRight = renderFlowRightCY(
    ix + iw,
    bCY,
    [
      { type: 'text', text: '1.9s', size: 11, mono: true, fill: theme.textFaint },
      { type: 'icon', gap: 6, icon: ICONS.chevRight, size: 11.5, color: theme.textMuted },
    ],
    theme,
  );
  const stateCHead = renderFlowCY(
    textX,
    cCY,
    [
      { type: 'text', text: 'Thought', size: 12, weight: 500, fill: theme.textSecondary },
      {
        type: 'text',
        gap: 7,
        text: 'Trace how ConversationToolEntry maps Item.input to subtitle',
        size: 12,
        fill: theme.textMuted,
      },
    ],
    theme,
  );
  const stateCRight = renderFlowRightCY(
    ix + iw,
    cCY,
    [
      { type: 'text', text: '1.9s', size: 11, mono: true, fill: theme.textFaint },
      { type: 'icon', gap: 6, icon: ICONS.chevDown, size: 11.5, color: theme.textMuted },
    ],
    theme,
  );

  const proseLine1 = renderFlowCY(
    textX,
    y + 298,
    [
      { type: 'text', text: 'Inspecting raw', size: 13, fill: theme.textSecondary },
      { type: 'code', gap: 6, text: 'Item.input', size: 11 },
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
  const proseLine2 = renderFlowCY(
    textX + 8,
    y + 322,
    [
      {
        type: 'text',
        text: '• Keep reasoning in 13px prose (never inside a',
        size: 13,
        fill: theme.textMuted,
      },
      { type: 'code', gap: 5, text: 'CodeBlock', size: 11 },
      { type: 'text', gap: 5, text: 'header);', size: 13, fill: theme.textMuted },
    ],
    theme,
  );

  return `
    ${renderCardFrame('01_Thinking思考三态规范', x, y, w, h, '01 · Thinking UI (Reasoning Lifecycle)', 'SPARKLE · 13PX PROSE', theme)}

      ${tx(ix, y + 58, 'A · STREAMING (IN_PROGRESS — 2-LINE LIVE WINDOW, AUTO-COLLAPSES ON NEXT STEP)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      <line x1="${railX}" y1="${aCY - 7}" x2="${railX}" y2="${y + 144}" stroke="${theme.railLine}" stroke-opacity="${theme.railLineOp}" stroke-width="1"/>
      ${ic(anchorCX - 6.5, iconY(aCY, 13), 13, theme.accent, ICONS.sparkle)}
      ${stateAHead.svg}
      ${tx(ix + iw, textY(aCY, 11), '2.8s', { fill: theme.accent, size: 11, font: MONO, anchor: 'end' })}

      ${tx(textX, textY(y + 104, 12.5), 'When a user expands a single tool row inside a completed turn, TanStack Virtual', { fill: theme.textMuted, size: 12.5 })}
      ${tx(textX, textY(y + 124, 12.5), 're-measures the turn container via ResizeObserver without resetting scrollTop…', { fill: theme.textMuted, size: 12.5, opacity: '0.82' })}

      ${hline(ix, y + 157, ix + iw, theme)}

      <!-- State B: Borderless resting collapsed row (NO resting hover box!) -->
      ${tx(ix, y + 176, 'B · COMPLETED · COLLAPSED (BORDERLESS RESTING 1-LINE SUMMARY)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      <line x1="${railX}" y1="${bCY - 10}" x2="${railX}" y2="${bCY + 10}" stroke="${theme.railLine}" stroke-opacity="${theme.railLineOp}" stroke-width="1"/>
      ${ic(anchorCX - 6.5, iconY(bCY, 13), 13, theme.textMuted, ICONS.sparkle)}
      ${stateBHead.svg}
      ${stateBRight.svg}

      ${hline(ix, y + 224, ix + iw, theme)}

      ${tx(ix, y + 243, 'C · COMPLETED · EXPANDED (13PX / 20.8PX NATURAL PROSE · NO CODEBLOCK WRAPPER)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      <line x1="${railX}" y1="${cCY - 7}" x2="${railX}" y2="${y + 382}" stroke="${theme.railLine}" stroke-opacity="${theme.railLineOp}" stroke-width="1"/>
      ${ic(anchorCX - 6.5, iconY(cCY, 13), 13, theme.textMuted, ICONS.sparkle)}
      ${stateCHead.svg}
      ${stateCRight.svg}

      ${proseLine1.svg}
      ${proseLine2.svg}
      ${tx(textX + 8, textY(y + 345, 13), '• Strip leading **bold** headings to populate the collapsed 1-line preview;', { fill: theme.textMuted, size: 13 })}
      ${tx(textX + 8, textY(y + 368, 13), '• Use muted foreground so Bash & FileEdit rows anchor visual scanning.', { fill: theme.textMuted, size: 13 })}

      ${ringRect(ix, y + 406, iw, 48, 8, theme.sidebar, theme, 'divider')}
      ${tx(ix + 14, textY(y + 422, 11.5), 'Rule: Thought rows stay borderless at rest and auto-collapse when the next tool starts.', { fill: theme.textSecondary, size: 11.5 })}
      ${tx(ix + 14, textY(y + 440, 11), 'Zero box border; rendered as 13px/21.1px natural Markdown prose with inline code chips.', { fill: theme.textMuted, size: 11 })}
    </g>
  `;
}

// ============================================================================
// CARD 02 · BASH / COMMAND EXECUTION — 5 STATES (UNIFIED OPTICAL GRID)
// ============================================================================
export function renderCard02Bash(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;
  const railX = ix + 7;
  const anchorCX = ix + 24.5;
  const textX = ix + 38;

  const r1CY = y + 63;
  const r2CY = y + 134;
  const r3CY = y + 163;
  const r4CY = y + 281;
  const r5CY = y + 414;
  const r6CY = y + 444;

  const runHead = renderFlowCY(
    textX,
    r1CY,
    [
      {
        type: 'text',
        text: 'pnpm --filter @batonai/desktop typecheck',
        size: 11.5,
        mono: true,
        weight: 500,
        fill: theme.text,
      },
      {
        type: 'chip',
        gap: 8,
        text: 'apps/desktop',
        size: 9.5,
        bg: theme.chipBg,
        fill: theme.textMuted,
        h: 17,
      },
    ],
    theme,
  );
  const r2Right = renderFlowRightCY(
    ix + iw,
    r2CY,
    [
      { type: 'text', text: '640ms', size: 11, mono: true, fill: theme.textFaint },
      { type: 'icon', gap: 6, icon: ICONS.chevRight, size: 11.5, color: theme.textMuted },
    ],
    theme,
  );
  const r3Right = renderFlowRightCY(
    ix + iw,
    r3CY,
    [
      { type: 'text', text: '412ms', size: 11, mono: true, fill: theme.textFaint },
      { type: 'icon', gap: 6, icon: ICONS.chevDown, size: 11.5, color: theme.textMuted },
    ],
    theme,
  );
  const r3HdrRight = renderFlowRightCY(
    ix + iw - 10,
    y + 188,
    [
      {
        type: 'text',
        text: 'Exit 0',
        size: 10.5,
        mono: true,
        weight: 600,
        fill: theme.successText,
      },
      { type: 'icon', gap: 10, icon: ICONS.copy, size: 11.5, color: theme.textMuted },
    ],
    theme,
  );

  const failHead = renderFlowCY(
    textX,
    r4CY,
    [
      {
        type: 'text',
        text: 'go test ./internal/modules/agentconversation',
        size: 11.2,
        mono: true,
        weight: 500,
        fill: theme.text,
      },
      {
        type: 'chip',
        gap: 7,
        text: 'daemon',
        size: 9.5,
        bg: theme.chipBg,
        fill: theme.textMuted,
        h: 17,
      },
    ],
    theme,
  );
  const r4Right = renderFlowRightCY(
    ix + iw,
    r4CY,
    [
      {
        type: 'chip',
        text: 'Exit 1 · 1.4s',
        size: 10,
        bg: theme.dangerBg,
        fill: theme.dangerText,
        h: 18,
        padX: 7,
      },
      { type: 'icon', gap: 6, icon: ICONS.chevDown, size: 11.5, color: theme.textMuted },
    ],
    theme,
  );
  const r4HdrRight = renderFlowRightCY(
    ix + iw - 10,
    y + 307,
    [
      {
        type: 'text',
        text: 'Auto-expanded on failure',
        size: 10.5,
        weight: 500,
        fill: theme.dangerText,
      },
      { type: 'icon', gap: 10, icon: ICONS.copy, size: 11.5, color: theme.textMuted },
    ],
    theme,
  );

  return `
    ${renderCardFrame('02_Bash命令执行五态', x, y, w, h, '02 · Bash / Command Execution (5 States)', 'MINI-TERMINAL · AUTO-FAIL', theme)}

      <line x1="${railX}" y1="${r1CY - 7}" x2="${railX}" y2="${r6CY}" stroke="${theme.railLine}" stroke-opacity="${theme.railLineOp}" stroke-width="1"/>

      <!-- 1. Running -->
      ${ic(anchorCX - 6.5, iconY(r1CY, 13), 13, theme.accent, ICONS.terminal)}
      ${runHead.svg}
      ${tx(ix + iw, textY(r1CY, 11), 'Running · 3.2s', { fill: theme.accent, size: 11, font: MONO, weight: 500, anchor: 'end' })}

      ${ringRect(textX, y + 75, iw - 38, 40, 7, theme.codeBg, theme, 'divider')}
      ${txCode(textX + 10, textY(y + 88, 11), '> @batonai/desktop@0.1.0 typecheck', { fill: theme.textFaint, size: 11 })}
      ${txCode(textX + 10, textY(y + 104, 11), '> tsc --noEmit --pretty false', { fill: theme.textMuted, size: 11 })}

      <!-- 2. Succeeded · Collapsed (Borderless resting — NO resting hover box!) -->
      ${ic(anchorCX - 6.5, iconY(r2CY, 13), 13, theme.textMuted, ICONS.terminal)}
      ${tx(textX, textY(r2CY, 11.5), 'pnpm lint && pnpm test:boundaries', { fill: theme.text, size: 11.5, font: MONO, weight: 500 })}
      ${r2Right.svg}

      <!-- 3. Succeeded · Expanded Mini-Terminal -->
      ${ic(anchorCX - 6.5, iconY(r3CY, 13), 13, theme.textMuted, ICONS.terminal)}
      ${tx(textX, textY(r3CY, 11.5), 'pnpm --filter @batonai/ui test conversation-tool', { fill: theme.text, size: 11.5, font: MONO, weight: 500 })}
      ${r3Right.svg}

      ${ringRect(textX, y + 175, iw - 38, 86, 8, theme.codeBg, theme, 'divider')}
      ${topRoundedRect(textX + 0.5, y + 175.5, iw - 39, 25, 7.5, theme.codeHeaderBg)}
      ${txCode(textX + 10, textY(y + 188, 11), '$ pnpm --filter @batonai/ui test conversation-tool', { fill: theme.textSecondary, size: 11 })}
      ${r3HdrRight.svg}
      ${hline(textX, y + 201, ix + iw, theme)}
      ${txCode(textX + 10, textY(y + 216, 11), '✓ src/components/conversation-transcript/tool-details.test.tsx (6)', { fill: theme.successText, size: 11 })}
      ${txCode(textX + 10, textY(y + 233, 11), '✓ src/components/conversation-transcript/file-change.test.tsx (5)', { fill: theme.successText, size: 11 })}
      ${txCode(textX + 10, textY(y + 250, 10.5), 'Test Files  2 passed (2)  ·  Duration  412ms', { fill: theme.textMuted, size: 10.5 })}

      <!-- 4. Failed / Non-Zero Exit -->
      ${ic(anchorCX - 6.5, iconY(r4CY, 13), 13, theme.dangerText, ICONS.terminal)}
      ${failHead.svg}
      ${r4Right.svg}

      ${ringRect(textX, y + 294, iw - 38, 98, 8, theme.codeBg, theme, 'danger')}
      ${topRoundedRect(textX + 0.5, y + 294.5, iw - 39, 25, 7.5, theme.dangerBg, '0.7')}
      ${txCode(textX + 10, textY(y + 307, 11), '$ go test ./internal/modules/agentconversation/...', { fill: theme.textSecondary, size: 11 })}
      ${r4HdrRight.svg}
      ${hline(textX, y + 320, ix + iw, theme)}
      ${txCode(textX + 10, textY(y + 336, 11), '--- FAIL: TestTurnProjection_Order (0.02s)', { fill: theme.dangerText, size: 11, weight: 500 })}
      ${txCode(textX + 10, textY(y + 354, 11), '    projection_test.go:84: expected 3 turn rows, got 2', { fill: theme.text, size: 11 })}
      ${txCode(textX + 10, textY(y + 372, 10.5), 'FAIL  github.com/chovy-ai/batonai/daemon/internal/...  1.412s', { fill: theme.textMuted, size: 10.5 })}

      <!-- 5. Declined & Cancelled -->
      ${ic(anchorCX - 6.5, iconY(r5CY, 13), 13, theme.warnText, ICONS.circleX)}
      ${tx(textX, textY(r5CY, 11.5), 'rm -rf ./tmp-cache && git reset --hard', { fill: theme.textMuted, size: 11.5, font: MONO })}
      <rect x="${ix + iw - 70}" y="${boxY(r5CY, 18)}" width="70" height="18" rx="4.5" fill="${theme.warnBg}"/>
      ${tx(ix + iw - 35, textY(r5CY, 10), 'Declined', { fill: theme.warnText, size: 10, font: MONO, weight: 600, anchor: 'middle' })}

      ${ic(anchorCX - 6.5, iconY(r6CY, 13), 13, theme.textFaint, ICONS.circleDashed)}
      ${tx(textX, textY(r6CY, 11.5), 'pnpm --filter @batonai/ui test:browser', { fill: theme.textMuted, size: 11.5, font: MONO })}
      <rect x="${ix + iw - 70}" y="${boxY(r6CY, 18)}" width="70" height="18" rx="4.5" fill="${theme.chipBg}"/>
      ${tx(ix + iw - 35, textY(r6CY, 10), 'Cancelled', { fill: theme.textMuted, size: 10, font: MONO, weight: 600, anchor: 'middle' })}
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
  const anchorCX = ix + 24.5;
  const textX = ix + 38;

  const y1 = y + 79;
  const y2 = y + 107;
  const y3 = y + 135;
  const y4 = y + 163;
  const y5 = y + 193;
  const yMcp = y + 255;
  const yBg = y + 464;
  const yFail = y + 495;

  const r1 = renderFlowCY(
    textX,
    y1,
    [
      { type: 'text', text: 'Read', size: 12, weight: 500, fill: theme.text },
      {
        type: 'text',
        gap: 7,
        text: 'packages/ui/src/tokens.css',
        size: 11.5,
        mono: true,
        fill: theme.textSecondary,
      },
    ],
    theme,
  );
  const r1Right = renderFlowRightCY(
    ix + iw,
    y1,
    [
      { type: 'text', text: 'L1–120', size: 11, mono: true, fill: theme.textFaint },
      { type: 'icon', gap: 6, icon: ICONS.chevRight, size: 11.5, color: theme.textMuted },
    ],
    theme,
  );

  const r2 = renderFlowCY(
    textX,
    y2,
    [
      { type: 'text', text: 'Search', size: 12, weight: 500, fill: theme.text },
      { type: 'code', gap: 6, text: 'ring-shadow-divider', size: 11 },
      {
        type: 'text',
        gap: 6,
        text: 'in packages/ui/src',
        size: 11.5,
        mono: true,
        fill: theme.textMuted,
      },
    ],
    theme,
  );
  const r2Right = renderFlowRightCY(
    ix + iw,
    y2,
    [
      { type: 'text', text: '14 matches', size: 11, mono: true, fill: theme.textFaint },
      { type: 'icon', gap: 6, icon: ICONS.chevRight, size: 11.5, color: theme.textMuted },
    ],
    theme,
  );

  const r3 = renderFlowCY(
    textX,
    y3,
    [
      { type: 'text', text: 'Glob', size: 12, weight: 500, fill: theme.text },
      {
        type: 'text',
        gap: 7,
        text: 'packages/ui/src/components/**/*.stories.tsx',
        size: 11.5,
        mono: true,
        fill: theme.textMuted,
      },
    ],
    theme,
  );
  const r3Right = renderFlowRightCY(
    ix + iw,
    y3,
    [
      { type: 'text', text: '26 files', size: 11, mono: true, fill: theme.textFaint },
      { type: 'icon', gap: 6, icon: ICONS.chevRight, size: 11.5, color: theme.textMuted },
    ],
    theme,
  );

  const r4 = renderFlowCY(
    textX,
    y4,
    [
      { type: 'text', text: 'Fetch', size: 12, weight: 500, fill: theme.text },
      {
        type: 'text',
        gap: 7,
        text: 'connectrpc.com/docs/go/error-handling',
        size: 11.5,
        mono: true,
        fill: theme.accent,
      },
    ],
    theme,
  );
  const r4Right = renderFlowRightCY(
    ix + iw,
    y4,
    [
      { type: 'text', text: '280ms', size: 11, mono: true, fill: theme.textFaint },
      { type: 'icon', gap: 6, icon: ICONS.chevRight, size: 11.5, color: theme.textMuted },
    ],
    theme,
  );

  // Borderless resting Explore group (no resting gray rect!)
  const r5 = renderFlowCY(
    textX,
    y5,
    [
      {
        type: 'text',
        text: 'Explored 6 files, 3 searches',
        size: 12,
        weight: 500,
        fill: theme.text,
      },
      { type: 'text', gap: 6, text: '·', size: 12, fill: theme.textFaint },
      {
        type: 'text',
        gap: 6,
        text: 'Auto-grouped consecutive reads',
        size: 11.5,
        fill: theme.textMuted,
      },
    ],
    theme,
  );
  const r5Right = renderFlowRightCY(
    ix + iw,
    y5,
    [
      { type: 'text', text: '1.6s', size: 11, mono: true, fill: theme.textFaint },
      { type: 'icon', gap: 6, icon: ICONS.chevRight, size: 11.5, color: theme.textMuted },
    ],
    theme,
  );

  const mcpHead = renderFlowCY(
    textX,
    yMcp,
    [
      { type: 'chip', text: 'github', size: 10, bg: theme.mcpBg, fill: theme.mcpText, h: 17 },
      {
        type: 'text',
        gap: 7,
        text: 'pull_request_read',
        size: 11.5,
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
  const mcpRight = renderFlowRightCY(
    ix + iw,
    yMcp,
    [
      { type: 'text', text: '310ms', size: 11, mono: true, fill: theme.textFaint },
      { type: 'icon', gap: 6, icon: ICONS.chevDown, size: 11.5, color: theme.textMuted },
    ],
    theme,
  );

  const mcpInputCY = y + 280.5;
  const mcpInputFlow = renderFlowCY(
    textX + 10,
    mcpInputCY,
    [
      { type: 'text', text: 'INPUT', size: 9.5, mono: true, weight: 600, fill: theme.textFaint },
      {
        type: 'text',
        gap: 10,
        text: '{ "owner": "chovy-ai", "repo": "batonai", "pullNumber": 82 }',
        size: 10.5,
        mono: true,
        fill: theme.textSecondary,
      },
    ],
    theme,
  );

  const bgFlow = renderFlowCY(
    textX,
    yBg,
    [
      { type: 'chip', text: 'BG TASK', size: 9, bg: theme.accentBg, fill: theme.accentText, h: 17 },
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
  const failDelegFlow = renderFlowCY(
    textX,
    yFail,
    [
      {
        type: 'chip',
        text: 'batonai_delegation',
        size: 9,
        bg: theme.dangerBg,
        fill: theme.dangerText,
        h: 17,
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
      { type: 'text', gap: 6, text: '· Turn busy (202015)', size: 11, fill: theme.textMuted },
    ],
    theme,
  );

  return `
    ${renderCardFrame('03_语义化工具调用与后台任务', x, y, w, h, '03 · Semantic Tools, MCP, Explore & Background Tasks', 'INPUT PARSER · BG TASK', theme)}

      ${tx(ix, y + 58, 'A · SEMANTIC SINGLE-LINE MAPPING (VERB + PRIMARY TARGET + METRIC)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      <line x1="${railX}" y1="${y1 - 7}" x2="${railX}" y2="${yFail + 6}" stroke="${theme.railLine}" stroke-opacity="${theme.railLineOp}" stroke-width="1"/>

      ${ic(anchorCX - 6.5, iconY(y1, 13), 13, theme.textMuted, ICONS.fileText)}
      ${r1.svg}
      ${r1Right.svg}

      ${ic(anchorCX - 6.5, iconY(y2, 13), 13, theme.textMuted, ICONS.search)}
      ${r2.svg}
      ${r2Right.svg}

      ${ic(anchorCX - 6.5, iconY(y3, 13), 13, theme.textMuted, ICONS.folder)}
      ${r3.svg}
      ${r3Right.svg}

      ${ic(anchorCX - 6.5, iconY(y4, 13), 13, theme.textMuted, ICONS.link)}
      ${r4.svg}
      ${r4Right.svg}

      ${ic(anchorCX - 6.5, iconY(y5, 13), 13, theme.textSecondary, ICONS.layers)}
      ${r5.svg}
      ${r5Right.svg}

      ${hline(ix + 18, y + 215, ix + iw, theme)}

      <!-- B · MCP Structured Input & Result -->
      ${tx(ix + 18, y + 235, 'B · MCP SERVER TOOL · EXPANDED STRUCTURED INPUT & RESULT', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      ${ic(anchorCX - 6.5, iconY(yMcp, 13), 13, theme.textMuted, ICONS.shapes)}
      ${mcpHead.svg}
      ${mcpRight.svg}

      ${ringRect(textX, y + 268, iw - 38, 152, 8, theme.codeBg, theme, 'divider')}
      ${topRoundedRect(textX + 0.5, y + 268.5, iw - 39, 24, 7.5, theme.codeHeaderBg)}
      ${mcpInputFlow.svg}
      ${ic(ix + iw - 20, iconY(mcpInputCY, 11.5), 11.5, theme.textMuted, ICONS.copy)}
      ${hline(textX, y + 293, ix + iw, theme)}

      ${tx(textX + 10, textY(y + 308, 9.5), 'RESULT', { fill: theme.textFaint, size: 9.5, font: MONO, weight: 600 })}
      ${txCode(textX + 10, textY(y + 327, 11), '"state": "MERGED",', { fill: theme.successText, size: 11 })}
      ${txCode(textX + 10, textY(y + 345, 11), '"title": "feat(ui): pixel-align main conversation GUI",', { fill: theme.text, size: 11 })}
      ${txCode(textX + 10, textY(y + 363, 10.5), '"changedFiles": 19,  "additions": 612,  "deletions": 194,', { fill: theme.textMuted, size: 10.5 })}
      ${txCode(textX + 10, textY(y + 381, 11), '"checks": "all_passed"', { fill: theme.textMuted, size: 11 })}
      ${hline(textX, y + 396, ix + iw, theme)}
      ${tx(textX + 10, textY(y + 408, 10.5), 'MCP server: github  ·  Completed in 310ms', { fill: theme.textFaint, size: 10.5, font: MONO })}

      ${hline(ix + 18, y + 433, ix + iw, theme)}

      <!-- C · background_task & Failed delegation tool call -->
      ${tx(ix + 18, y + 449, 'C · BACKGROUND_TASK ITEM & FAILED DELEGATION TOOL CALL (ONLY SHOWN ON FAILURE)', { fill: theme.textFaint, size: 9.5, weight: 600, font: MONO })}
      ${ic(anchorCX - 6.5, iconY(yBg, 13), 13, theme.accent, ICONS.loader)}
      ${bgFlow.svg}
      ${tx(ix + iw, textY(yBg, 10.5), 'Running · 14s', { fill: theme.accent, size: 10.5, font: MONO, anchor: 'end' })}

      ${ic(anchorCX - 6.5, iconY(yFail, 13), 13, theme.dangerText, ICONS.alert)}
      ${failDelegFlow.svg}
      ${tx(ix + iw, textY(yFail, 10.5), 'Failed', { fill: theme.dangerText, size: 10.5, font: MONO, weight: 600, anchor: 'end' })}
    </g>
  `;
}

// ============================================================================
// CARD 04 · CODE MODIFICATIONS, INLINE DIFF & EDGE CASES (PRO DIFF COLUMNS!)
// ============================================================================
export function renderCard04CodeChanges(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;
  const railX = ix + 7;
  const anchorCX = ix + 24.5;
  const textX = ix + 38;
  const diffX = textX;
  const diffW = iw - 38;

  const r1CY = y + 80;
  const r2CY = y + 107;
  const r3CY = y + 134;
  const r4CY = y + 162;

  function fileRowRight(rowCY, addStr, delStr, chevDesc, arrowColor) {
    const chevX = ix + iw - 32;
    const arrowX = ix + iw - 12;
    return `
      ${renderDiffStats(chevX - 7, rowCY, addStr, delStr, theme, 11)}
      ${ic(chevX, iconY(rowCY, 11.5), 11.5, chevDesc === ICONS.chevDown ? theme.text : theme.textMuted, chevDesc)}
      ${ic(arrowX, iconY(rowCY, 11.5), 11.5, arrowColor, ICONS.arrowUpRight)}
    `;
  }

  // Diff footer links with crisp Baton icons instead of Unicode symbols
  const diffFooterCY = y + 367;
  const footerLeft = renderFlowCY(
    diffX + 12,
    diffFooterCY,
    [
      {
        type: 'text',
        text: 'Show remaining 19 lines',
        size: 11,
        weight: 500,
        fill: theme.textMuted,
      },
      { type: 'icon', gap: 4, icon: ICONS.chevDown, size: 11, color: theme.textMuted },
    ],
    theme,
  );
  const footerRight = renderFlowRightCY(
    diffX + diffW - 12,
    diffFooterCY,
    [
      { type: 'text', text: 'Open in Changes panel', size: 11, weight: 500, fill: theme.accent },
      { type: 'icon', gap: 4, icon: ICONS.arrowUpRight, size: 11, color: theme.accent },
    ],
    theme,
  );

  // Edge states row via renderFlowCY
  const edgeCY = y + 496;
  const edgeLeft = renderFlowCY(
    textX,
    edgeCY,
    [
      { type: 'text', text: 'assets/icon-512.png', size: 11.5, mono: true, fill: theme.text },
      {
        type: 'chip',
        gap: 8,
        text: 'No displayable diff',
        size: 9.5,
        bg: theme.chipBg,
        fill: theme.textMuted,
        h: 17,
      },
    ],
    theme,
  );

  // Batch header
  const batchCY = y + 427;
  const warnCY = y + 464;

  // Dedicated diff columns: line number ends at diffX+28, sign centered at diffX+37, code starts at diffX+47!
  const lnRightX = diffX + 28;
  const signCX = diffX + 37;
  const codeX = diffX + 47;

  return `
    ${renderCardFrame('04_代码修改与内联Diff规范', x, y, w, h, '04 · Code Modifications, Inline Diff & Edge Cases', 'A/M/D/R · INLINE HUNK', theme)}

      ${tx(ix, y + 58, 'A · TIMELINE FILE ROWS (CLICK ROW = INLINE HUNK · ↗ ICON = RIGHT CHANGES PANEL)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      <line x1="${railX}" y1="${r1CY - 7}" x2="${railX}" y2="${edgeCY}" stroke="${theme.railLine}" stroke-opacity="${theme.railLineOp}" stroke-width="1"/>

      ${renderKindBadge(anchorCX, r1CY, 'A', 'A', theme)}
      ${tx(textX, textY(r1CY, 11.5), 'packages/features/.../transcript/tool-summary.ts', { fill: theme.text, size: 11.5, font: MONO })}
      ${fileRowRight(r1CY, '+64', '', ICONS.chevRight, theme.textMuted)}

      ${renderKindBadge(anchorCX, r2CY, 'R', 'R', theme)}
      ${tx(textX, textY(r2CY, 11.5), 'tool-log-row.tsx → conversation-tool-entry.tsx', { fill: theme.text, size: 11.5, font: MONO })}
      ${fileRowRight(r2CY, '+4', '-4', ICONS.chevRight, theme.textMuted)}

      ${renderKindBadge(anchorCX, r3CY, 'D', 'D', theme)}
      ${tx(textX, textY(r3CY, 11.5), 'packages/ui/src/components/legacy-tool-card.tsx', { fill: theme.textMuted, size: 11.5, font: MONO })}
      ${fileRowRight(r3CY, '', '-82', ICONS.chevRight, theme.textMuted)}

      <!-- Active Expanded Modified Row -->
      <rect x="${ix + 12}" y="${boxY(r4CY, 25)}" width="${iw - 12}" height="25" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      ${renderKindBadge(anchorCX, r4CY, 'M', 'M', theme)}
      ${tx(textX, textY(r4CY, 11.5), 'conversation-tool-entry.tsx', { fill: theme.text, size: 11.5, font: MONO, weight: 500 })}
      ${fileRowRight(r4CY, '+28', '-9', ICONS.chevDown, theme.accent)}

      <!-- Inline Diff Card (Crisp 3-column alignment: Line# | Sign | Code) -->
      ${ringRect(diffX, y + 180, diffW, 200, 8, theme.codeBg, theme, 'divider')}
      ${topRoundedRect(diffX + 0.5, y + 180.5, diffW - 1, 24, 7.5, theme.codeHeaderBg)}
      ${tx(diffX + 10, textY(y + 192.5, 10.5), '@@ -100,6 +100,8 @@ export const ConversationToolEntry', { fill: theme.textFaint, size: 10.5, font: MONO })}
      ${tx(diffX + diffW - 10, textY(y + 192.5, 10.5), '2 hunks', { fill: theme.textFaint, size: 10.5, font: MONO, anchor: 'end' })}
      ${hline(diffX, y + 205, diffX + diffW, theme)}

      ${tx(lnRightX, textY(y + 217, 10.5), '100', { fill: theme.textFaint, size: 10.5, font: MONO, anchor: 'end' })}
      ${txCode(codeX, textY(y + 217, 11), 'const files = data.changes.map((edit) => {', { fill: theme.textMuted, size: 11 })}

      <rect x="${diffX + 1}" y="${y + 227}" width="${diffW - 2}" height="38" fill="${theme.diffDelBg}"/>
      ${tx(lnRightX, textY(y + 236.5, 10.5), '101', { fill: theme.diffDelText, size: 10.5, font: MONO, anchor: 'end', opacity: '0.8' })}
      ${tx(signCX, textY(y + 236.5, 11), '-', { fill: theme.diffDelText, size: 11, font: MONO, weight: 600, anchor: 'middle' })}
      ${txCode(codeX, textY(y + 236.5, 11), '  const stats = lookupCachedStats(loadedChanges, edit.path);', { fill: theme.diffDelText, size: 11 })}
      ${tx(lnRightX, textY(y + 255, 10.5), '102', { fill: theme.diffDelText, size: 10.5, font: MONO, anchor: 'end', opacity: '0.8' })}
      ${tx(signCX, textY(y + 255, 11), '-', { fill: theme.diffDelText, size: 11, font: MONO, weight: 600, anchor: 'middle' })}
      ${txCode(codeX, textY(y + 255, 11), '  return { path: edit.path, stats };', { fill: theme.diffDelText, size: 11 })}

      <rect x="${diffX + 1}" y="${y + 265}" width="${diffW - 2}" height="56" fill="${theme.diffAddBg}"/>
      ${tx(lnRightX, textY(y + 274.5, 10.5), '101', { fill: theme.diffAddText, size: 10.5, font: MONO, anchor: 'end', opacity: '0.8' })}
      ${tx(signCX, textY(y + 274.5, 11), '+', { fill: theme.diffAddText, size: 11, font: MONO, weight: 600, anchor: 'middle' })}
      ${txCode(codeX, textY(y + 274.5, 11), '  const stats = countDiffLines(edit.diff)', { fill: theme.diffAddText, size: 11 })}
      ${tx(lnRightX, textY(y + 293, 10.5), '102', { fill: theme.diffAddText, size: 10.5, font: MONO, anchor: 'end', opacity: '0.8' })}
      ${tx(signCX, textY(y + 293, 11), '+', { fill: theme.diffAddText, size: 11, font: MONO, weight: 600, anchor: 'middle' })}
      ${txCode(codeX, textY(y + 293, 11), '    ?? lookupCachedStats(loadedChanges, edit.path);', { fill: theme.diffAddText, size: 11 })}
      ${tx(lnRightX, textY(y + 311.5, 10.5), '103', { fill: theme.diffAddText, size: 10.5, font: MONO, anchor: 'end', opacity: '0.8' })}
      ${tx(signCX, textY(y + 311.5, 11), '+', { fill: theme.diffAddText, size: 11, font: MONO, weight: 600, anchor: 'middle' })}
      ${txCode(codeX, textY(y + 311.5, 11), '  return { path: edit.path, kind: edit.kind, stats };', { fill: theme.diffAddText, size: 11 })}

      ${tx(lnRightX, textY(y + 334, 10.5), '104', { fill: theme.textFaint, size: 10.5, font: MONO, anchor: 'end' })}
      ${txCode(codeX, textY(y + 334, 11), '});', { fill: theme.textMuted, size: 11 })}

      ${hline(diffX, y + 353, diffX + diffW, theme)}
      ${footerLeft.svg}
      ${footerRight.svg}

      <!-- B · Multi-File Batch & Edge Cases -->
      ${tx(ix + 18, y + 402, 'B · MULTI-FILE PATCH GROUPING & INCOMPLETE / UNCONFIRMED / NO-DIFF STATES', { fill: theme.textFaint, size: 9.5, weight: 600, font: MONO })}
      ${ringRect(ix + 18, boxY(batchCY, 30), iw - 18, 30, 7, theme.sidebar, theme, 'divider')}
      ${ic(ix + 28, iconY(batchCY, 13), 13, theme.accentText, ICONS.gitDiff)}
      ${tx(ix + 48, textY(batchCY, 12), 'Edited 4 files across packages/ui & features', { fill: theme.text, size: 12, weight: 500 })}
      ${renderDiffStats(ix + iw - 28, batchCY, '+96', '-21', theme, 11)}
      ${ic(ix + iw - 20, iconY(batchCY, 11.5), 11.5, theme.textMuted, ICONS.chevRight)}

      ${ringRect(ix + 18, boxY(warnCY, 28), iw - 18, 28, 7, theme.warnBg, theme, 'warn')}
      ${ic(ix + 28, iconY(warnCY, 12.5), 12.5, theme.warnText, ICONS.warnTri)}
      ${tx(ix + 47, textY(warnCY, 11), 'Change list may be incomplete · Showing recorded edits only', { fill: theme.warnText, size: 11, weight: 500 })}

      ${renderKindBadge(anchorCX, edgeCY, 'M', 'M', theme)}
      ${edgeLeft.svg}
      <rect x="${ix + iw - 138}" y="${boxY(edgeCY, 17)}" width="138" height="17" rx="4" fill="${theme.warnBg}"/>
      ${tx(ix + iw - 69, textY(edgeCY, 9.5), 'Observed · Unconfirmed', { fill: theme.warnText, size: 9.5, font: MONO, anchor: 'middle' })}
    </g>
  `;
}

// ============================================================================
// CARD 05 · REPLY MARKDOWN, GFM TABLE & 3-ACTION SELECTION BAR
// ============================================================================
export function renderCard05ReplyAndMarkdown(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;

  // Measured highlight over exact words "subtle surface contrast"
  const prefixText = 'Reply code blocks use ';
  const selectedText = 'subtle surface contrast';
  const hlX = ix + measureText(prefixText, 13.5, 400, false);
  const hlW = Math.round(measureText(selectedText, 13.5, 400, false));

  // Mathematically balanced 3-Action Selection Toolbar (Copy | Quote | Discuss in side)
  const selBarCY = y + 63;
  const selItems = [
    {
      type: 'btn',
      icon: ICONS.copy,
      iconSize: 11.5,
      iconColor: theme.textMuted,
      text: 'Copy',
      size: 11.5,
      weight: 500,
      fill: theme.text,
      h: 22,
      padX: 8,
    },
    { type: 'vsep', gap: 4, h: 14 },
    {
      type: 'btn',
      gap: 4,
      icon: ICONS.quote,
      iconSize: 11.5,
      iconColor: theme.text,
      text: 'Quote',
      size: 11.5,
      weight: 600,
      fill: theme.text,
      bg: theme.selection,
      bgOp: theme.selectionOp,
      h: 22,
      padX: 8,
      rx: 5,
    },
    {
      type: 'btn',
      gap: 4,
      icon: ICONS.gitFork,
      iconSize: 11.5,
      iconColor: theme.textMuted,
      text: 'Discuss in side',
      size: 11.5,
      weight: 500,
      fill: theme.text,
      h: 22,
      padX: 8,
    },
  ];
  const selContentW = measureFlow(selItems);
  const selBarW = Math.round(selContentW + 8);
  const selBarX = Math.max(ix, Math.round(hlX + hlW / 2 - selBarW / 2));
  const selFlow = renderFlowCY(selBarX + 4, selBarCY, selItems, theme);

  const bulletFlow = renderFlowCY(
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
        size: 11.5,
        mono: true,
        weight: 500,
        fill: theme.accent,
      },
    ],
    theme,
  );

  const codeHdrCY = y + 292;
  const codeHdrFlow = renderFlowCY(
    ix + 11,
    codeHdrCY,
    [
      { type: 'icon', icon: ICONS.fileCode, size: 12, color: theme.textMuted },
      {
        type: 'text',
        gap: 6,
        text: 'typescript  ·  packages/ui/src/components/code-block/code-block.tsx',
        size: 11,
        mono: true,
        fill: theme.textMuted,
      },
    ],
    theme,
  );

  const footCY = y + 448;
  const footerFlow = renderFlowCY(
    ix,
    footCY,
    [
      { type: 'text', text: 'Today 13:28', size: 11, mono: true, fill: theme.textFaint },
      { type: 'icon', gap: 14, icon: ICONS.copy, size: 12, color: theme.textMuted },
      { type: 'text', gap: 5, text: 'Copy', size: 11.5, fill: theme.textMuted },
      { type: 'icon', gap: 14, icon: ICONS.gitFork, size: 12, color: theme.textMuted },
      { type: 'text', gap: 5, text: 'Fork from turn', size: 11.5, fill: theme.textMuted },
    ],
    theme,
  );

  return `
    ${renderCardFrame('05_Markdown富排版与划词浮条', x, y, w, h, '05 · Reply Markdown, GFM Table & 3-Action Selection', 'PROSE · TABLE · SIDE', theme)}

      ${renderFloatingSurface(selBarX, boxY(selBarCY, 28), selBarW, 28, 8, theme)}
      ${selFlow.svg}

      ${tx(ix, textY(y + 94, 14.5), 'Why frameless code blocks blended into prose', { fill: theme.text, size: 14.5, weight: 600 })}
      <rect x="${+(hlX - 3).toFixed(1)}" y="${boxY(y + 115, 19)}" width="${hlW + 6}" height="19" rx="3" fill="${theme.accent}" fill-opacity="0.16"/>
      ${tx(ix, textY(y + 115, 13.5), 'Reply code blocks use subtle surface contrast so answers stay scannable:', { fill: theme.text, size: 13.5 })}
      ${bulletFlow.svg}

      <line x1="${ix + 1}" y1="${y + 151}" x2="${ix + 1}" y2="${y + 170}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="2" stroke-linecap="round"/>
      ${tx(ix + 12, textY(y + 160.5, 12), 'Clicking any workspace file path opens the side preview or shows an access error toast.', { fill: theme.textMuted, size: 12 })}

      <!-- GFM Table -->
      ${ringRect(ix, y + 179, iw, 88, 7, theme.canvas, theme, 'divider')}
      ${topRoundedRect(ix + 0.5, y + 179.5, iw - 1, 27, 6.5, theme.sidebar)}
      ${tx(ix + 12, textY(y + 193, 11.5), 'Surface Role', { fill: theme.textSecondary, size: 11.5, weight: 600 })}
      ${tx(ix + 196, textY(y + 193, 11.5), 'Token', { fill: theme.textSecondary, size: 11.5, weight: 600 })}
      ${tx(ix + 390, textY(y + 193, 11.5), 'Type / Leading', { fill: theme.textSecondary, size: 11.5, weight: 600 })}
      ${hline(ix, y + 207, ix + iw, theme)}
      ${tx(ix + 12, textY(y + 222, 11.5), 'Reply prose', { fill: theme.text, size: 11.5 })}
      ${tx(ix + 196, textY(y + 222, 11), 'text-conversation', { fill: theme.textMuted, size: 11, font: MONO })}
      ${tx(ix + 390, textY(y + 222, 11), '14px / 22.75px (1.625)', { fill: theme.textMuted, size: 11, font: MONO })}
      ${hline(ix, y + 237, ix + iw, theme)}
      ${tx(ix + 12, textY(y + 252, 11.5), 'Reply code block', { fill: theme.text, size: 11.5 })}
      ${tx(ix + 196, textY(y + 252, 11), 'bg-code · ring-shadow', { fill: theme.textMuted, size: 11, font: MONO })}
      ${tx(ix + 390, textY(y + 252, 11), '13px / 17.9px (Menlo)', { fill: theme.textMuted, size: 11, font: MONO })}

      <!-- CodeBlock -->
      ${ringRect(ix, y + 278, iw, 148, 8, theme.codeBg, theme, 'divider')}
      ${topRoundedRect(ix + 0.5, y + 278.5, iw - 1, 27, 7.5, theme.codeHeaderBg)}
      ${codeHdrFlow.svg}
      ${ic(ix + iw - 22, iconY(codeHdrCY, 12), 12, theme.textMuted, ICONS.copy)}
      ${hline(ix, y + 306, ix + iw, theme)}

      ${tx(ix + 26, textY(y + 321, 11), '92', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
      ${txCode(ix + 40, textY(y + 321, 11.5), 'export function resolveCodeSurface(appearance: CodeAppearance) {', { fill: theme.textSecondary, size: 11.5 })}
      <rect x="${ix + 1}" y="${y + 332}" width="${iw - 2}" height="21" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      <rect x="${ix + 1}" y="${y + 332}" width="2.5" height="21" fill="${theme.accent}"/>
      ${tx(ix + 26, textY(y + 342.5, 11), '93', { fill: theme.text, size: 11, font: MONO, weight: 600, anchor: 'end' })}
      ${txCode(ix + 40, textY(y + 342.5, 11.5), "  return appearance === 'card' ? 'bg-code ring-shadow-divider' : '';", { fill: theme.text, size: 11.5 })}
      ${tx(ix + 26, textY(y + 365, 11), '94', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
      ${txCode(ix + 40, textY(y + 365, 11.5), '}', { fill: theme.textSecondary, size: 11.5 })}
      ${tx(ix + 26, textY(y + 387, 11), '95', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
      ${txCode(ix + 40, textY(y + 387, 11.5), '// Virtualizes rows automatically beyond 80 lines', { fill: theme.textFaint, size: 11.5 })}
      ${tx(ix + 26, textY(y + 409, 11), '96', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
      ${txCode(ix + 40, textY(y + 409, 11.5), 'export const CODE_VIRTUAL_THRESHOLD = 80;', { fill: theme.textSecondary, size: 11.5 })}

      ${footerFlow.svg}
      ${tx(ix + iw, textY(footCY, 10.5), '142 tokens · 4.2s', { fill: theme.textFaint, size: 10.5, font: MONO, anchor: 'end' })}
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

  const imgFootCY = y + 167;
  const imgFootFlow = renderFlowCY(
    ix + 12,
    imgFootCY,
    [
      { type: 'icon', icon: ICONS.eye, size: 12, color: theme.textMuted },
      {
        type: 'text',
        gap: 5,
        text: 'View image',
        size: 11.5,
        weight: 500,
        fill: theme.textSecondary,
      },
    ],
    theme,
  );

  const loadCY = y + 93;
  const loadFlow = renderFlowCY(
    ix + 276,
    loadCY,
    [
      { type: 'icon', icon: ICONS.loader, size: 13, color: theme.accent },
      { type: 'text', gap: 7, text: 'Loading image…', size: 12, fill: theme.textMuted },
    ],
    theme,
  );

  const errImgL1 = y + 145;
  const errImgL2 = y + 164;
  const errImgRetry = renderFlowCY(
    ix + 296,
    errImgL2,
    [
      { type: 'icon', icon: ICONS.rotateCcw, size: 11, color: theme.text },
      { type: 'text', gap: 5, text: 'Retry preview', size: 11, weight: 600, fill: theme.text },
    ],
    theme,
  );

  const execL1 = y + 243;
  const procCY = y + 332;
  const procFlow = renderFlowCY(
    ix + 2,
    procCY,
    [
      { type: 'icon', icon: ICONS.loader, size: 13, color: theme.textMuted },
      { type: 'text', gap: 6, text: 'Running', size: 12, weight: 500, fill: theme.textSecondary },
      { type: 'text', gap: 6, text: '·', size: 12, fill: theme.textFaint },
      {
        type: 'text',
        gap: 6,
        text: 'Shown when turn.showProcessing is true before first row',
        size: 11,
        fill: theme.textFaint,
      },
    ],
    theme,
  );

  const streamCY = y + 357;
  const streamFlow = renderFlowCY(
    ix + 5,
    streamCY,
    [
      { type: 'dot', r: 3.5, fill: theme.accent },
      { type: 'text', gap: 9, text: 'Generating reply…', size: 12, fill: theme.textMuted },
    ],
    theme,
  );

  const stopCY = y + 396;
  const stopBtn = renderFlowRightCY(
    ix + iw - 10,
    stopCY,
    [
      {
        type: 'btn',
        icon: ICONS.rotateCcw,
        iconSize: 11.5,
        iconColor: theme.text,
        text: 'Continue generating',
        size: 11.2,
        weight: 500,
        fill: theme.text,
        ringKind: 'control',
        bg: theme.canvas,
        h: 24,
        padX: 10,
      },
    ],
    theme,
  );

  const failCY = y + 448;
  const failL1 = y + 439;
  const failBtn = renderFlowRightCY(
    ix + iw - 10,
    failCY,
    [
      {
        type: 'btn',
        icon: ICONS.rotateCcw,
        iconSize: 11.5,
        iconColor: theme.text,
        text: 'Retry',
        size: 11.5,
        weight: 600,
        fill: theme.text,
        ringKind: 'control',
        bg: theme.canvas,
        h: 24,
        padX: 10,
      },
    ],
    theme,
  );

  return `
    ${renderCardFrame('06_智能体媒体图片错误与回合状态', x, y, w, h, '06 · Agent Images, Error Items & Turn Lifecycle Footers', 'IMAGE · ERROR · FOOTERS', theme)}

      ${tx(ix, y + 58, 'A · AGENT-GENERATED IMAGE ITEM (READY · LOADING · FAILED RETRY)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}

      <!-- Ready Image Card -->
      ${ringRect(ix, y + 68, 250, 114, 9, theme.codeBg, theme, 'divider')}
      <rect x="${ix + 12}" y="${y + 80}" width="226" height="68" rx="5" fill="${isDark ? '#151c28' : '#eef4fa'}"/>
      <rect x="${ix + 24}" y="${y + 116}" width="22" height="24" rx="2.5" fill="${theme.accent}" fill-opacity="0.45"/>
      <rect x="${ix + 54}" y="${y + 104}" width="22" height="36" rx="2.5" fill="${theme.accent}" fill-opacity="0.65"/>
      <rect x="${ix + 84}" y="${y + 92}" width="22" height="48" rx="2.5" fill="${theme.accent}" fill-opacity="0.85"/>
      <rect x="${ix + 114}" y="${y + 110}" width="22" height="30" rx="2.5" fill="${theme.successText}" fill-opacity="0.55"/>
      <rect x="${ix + 144}" y="${y + 88}" width="22" height="52" rx="2.5" fill="${theme.successText}" fill-opacity="0.78"/>
      <rect x="${ix + 174}" y="${y + 98}" width="22" height="42" rx="2.5" fill="${theme.accent}" fill-opacity="0.6"/>
      ${imgFootFlow.svg}
      ${tx(ix + 238, textY(imgFootCY, 10), 'PNG · 1280×720', { fill: theme.textFaint, size: 10, font: MONO, anchor: 'end' })}

      <!-- Loading & Error Image States -->
      ${ringRect(ix + 262, y + 68, iw - 262, 50, 8, theme.sidebar, theme, 'divider')}
      ${loadFlow.svg}
      ${tx(ix + iw - 12, textY(loadCY, 10), 'holdImage()', { fill: theme.textFaint, size: 10, font: MONO, anchor: 'end' })}

      ${ringRect(ix + 262, y + 126, iw - 262, 56, 8, theme.dangerBg, theme, 'danger')}
      ${ic(ix + 276, iconY(errImgL1, 13), 13, theme.dangerText, ICONS.alert)}
      ${tx(ix + 296, textY(errImgL1, 11.5), 'Unable to load image preview', { fill: theme.dangerText, size: 11.5, weight: 500 })}
      ${errImgRetry.svg}

      ${hline(ix, y + 198, ix + iw, theme)}

      <!-- B · In-Stream Execution Error Item -->
      ${tx(ix, y + 216, 'B · IN-STREAM EXECUTION ERROR ITEM (ITEM.KIND === "ERROR")', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      ${ringRect(ix, y + 225, iw, 54, 8, theme.dangerBg, theme, 'danger')}
      ${ic(ix + 12, iconY(execL1, 13.5), 13.5, theme.dangerText, ICONS.alert)}
      ${tx(ix + 32, textY(execL1, 12), 'Execution error · Tool runner crashed unexpectedly', { fill: theme.dangerText, size: 12, weight: 600 })}
      ${tx(ix + 32, textY(y + 262, 11.5), 'Provider process exited with signal SIGKILL while reading workspace index.', { fill: theme.textSecondary, size: 11.5 })}
      ${tx(ix + iw - 12, textY(execL1, 10), 'trace_id logged', { fill: theme.textFaint, size: 10, font: MONO, anchor: 'end' })}

      ${hline(ix, y + 294, ix + iw, theme)}

      <!-- C · All 4 Turn Lifecycle Footers -->
      ${tx(ix, y + 312, 'C · TURN LIFECYCLE FOOTERS (PROCESSING · STREAMING · INTERRUPTED · FAILED)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      ${procFlow.svg}
      ${streamFlow.svg}

      ${ringRect(ix, y + 377, iw, 38, 8, theme.sidebar, theme, 'divider')}
      ${ic(ix + 12, iconY(stopCY, 13.5), 13.5, theme.warnText, ICONS.alert)}
      ${tx(ix + 32, textY(stopCY, 12), 'Stopped · Partial output preserved', { fill: theme.textSecondary, size: 12, weight: 500 })}
      ${stopBtn.svg}

      ${ringRect(ix, y + 424, iw, 48, 8, theme.dangerBg, theme, 'danger')}
      ${ic(ix + 12, iconY(failL1, 13.5), 13.5, theme.dangerText, ICONS.alert)}
      ${tx(ix + 32, textY(failL1, 12), 'Failed · Provider request timed out after 120s', { fill: theme.dangerText, size: 12, weight: 500 })}
      ${tx(ix + 32, textY(y + 457, 11), 'Previous turns remain intact; retrying creates a fresh run.', { fill: theme.textMuted, size: 11 })}
      ${failBtn.svg}
    </g>
  `;
}

// ============================================================================
// CARD 07 · SUBAGENT DELEGATIONS (BORDERLESS RESTING + HOVER + 5 STATES) & NOTICES
// ============================================================================
export function renderCard07SubagentsAndNotices(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;

  // Borderless & backgroundless at rest (matches ConversationDelegationCard: border-transparent hover:bg-hover)
  function subagentRow(
    cyTop,
    provider,
    dotColor,
    title,
    sub,
    statusLabel,
    statusColor,
    hovered = false,
  ) {
    const rowH = 48;
    const rowCY = cyTop + rowH / 2;
    const logo =
      provider === 'claude'
        ? claudeLogo(ix + 12, iconY(rowCY, 16), 16, theme.claude)
        : provider === 'codex'
          ? openaiLogo(ix + 12, iconY(rowCY, 16), 16, theme.openai)
          : renderAntigravityLogo(ix + 12, iconY(rowCY, 16), 16, theme.antigravity);
    const rightSide = renderFlowRightCY(
      ix + iw - 8,
      rowCY,
      [
        { type: 'text', text: statusLabel, size: 11, mono: true, weight: 500, fill: statusColor },
        {
          type: 'icon',
          gap: 6,
          icon: ICONS.chevRight,
          size: 11.5,
          color: hovered ? theme.text : theme.textMuted,
        },
      ],
      theme,
    );
    const bgSvg = hovered
      ? `<rect x="${ix}" y="${cyTop}" width="${iw}" height="${rowH}" rx="8" fill="${theme.hover}" fill-opacity="${theme.hoverOp}"/>`
      : '';
    const hoverTag = hovered
      ? `<rect x="${ix + 38 + measureText(title, 12, 600, false) + 8}" y="${boxY(rowCY - 7.5, 15)}" width="40" height="15" rx="3.5" fill="${theme.chipBg}"/>${tx(ix + 38 + measureText(title, 12, 600, false) + 28, textY(rowCY - 7.5, 9), 'Hover', { fill: theme.textMuted, size: 9, font: MONO, anchor: 'middle' })}`
      : '';
    return `
      ${bgSvg}
      ${logo}
      <circle cx="${ix + 27.5}" cy="${rowCY + 7}" r="3.2" fill="${dotColor}" stroke="${hovered ? theme.sidebar : theme.canvas}" stroke-width="1.3"/>
      ${tx(ix + 38, textY(rowCY - 7.5, 12), title, { fill: theme.text, size: 12, weight: 600 })}
      ${hoverTag}
      ${tx(ix + 38, textY(rowCY + 8.5, 11), sub, { fill: theme.textMuted, size: 11 })}
      ${rightSide.svg}
    `;
  }

  function centeredNotice(rowCY, items) {
    const contentW = measureFlow(items);
    const startX = Math.round(ix + (iw - contentW) / 2);
    const flow = renderFlowCY(startX, rowCY, items, theme);
    return `
      <line x1="${ix}" y1="${rowCY}" x2="${startX - 10}" y2="${rowCY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${flow.svg}
      <line x1="${flow.endX + 10}" y1="${rowCY}" x2="${ix + iw}" y2="${rowCY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    `;
  }

  return `
    ${renderCardFrame('07_子智能体五态与系统分隔提示', x, y, w, h, '07 · Subagent Delegation (5 States) & System Notices', 'BORDERLESS · HOVER', theme)}

      ${tx(ix, y + 58, 'A · DELEGATION ROWS (BORDERLESS AT REST · BG-HOVER ONLY ON HOVER)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}

      ${subagentRow(y + 68, 'claude', theme.accent, 'Audit daemon store transaction boundaries', 'Reading internal/modules/agentconversation/internal/data…', 'Running · 34s', theme.accent, true)}
      ${subagentRow(y + 120, 'codex', theme.warnText, 'Generate SQLite migration & error codes', 'Needs your confirmation: Run make gen-codes', 'Awaiting confirm', theme.warnText, false)}
      ${subagentRow(y + 172, 'antigravity', theme.successText, 'Verify Storybook light/dark contrast', 'Checked 14 transcript stories in headless Chromium', 'Done · 1m 12s', theme.successText, false)}
      ${subagentRow(y + 224, 'claude', theme.dangerText, 'Run full integration benchmark', 'Child session stopped: provider rate limit exceeded', 'Failed', theme.dangerText, false)}
      ${subagentRow(y + 276, 'codex', theme.textFaint, 'Backfill legacy session fixtures', 'Stopped by parent conversation (ErrCancelledByParent)', 'Stopped', theme.textMuted, false)}

      ${hline(ix, y + 340, ix + iw, theme)}

      ${tx(ix, y + 359, 'B · INLINE COMPACTION (IN_PROGRESS & COMPLETED) + WAKE & MODEL NOTICES', { fill: theme.textFaint, size: 9.5, weight: 600, font: MONO })}

      ${centeredNotice(y + 386, [
        { type: 'icon', icon: ICONS.loader, size: 12, color: theme.accent },
        {
          type: 'text',
          gap: 6,
          text: 'Compacting conversation context…',
          size: 11.5,
          fill: theme.textSecondary,
        },
      ])}
      ${centeredNotice(y + 419, [
        { type: 'icon', icon: ICONS.layers, size: 12, color: theme.textMuted },
        {
          type: 'text',
          gap: 6,
          text: 'Compacted conversation context · 84k tokens freed',
          size: 11.5,
          fill: theme.textMuted,
        },
      ])}
      ${centeredNotice(y + 452, [
        {
          type: 'text',
          text: 'Subtask "Verify Storybook contrast" completed',
          size: 11.5,
          fill: theme.textMuted,
        },
        { type: 'text', gap: 10, text: 'View', size: 11.5, weight: 500, fill: theme.accent },
        { type: 'icon', gap: 3, icon: ICONS.arrowUpRight, size: 11.5, color: theme.accent },
      ])}
      ${centeredNotice(y + 485, [
        {
          type: 'text',
          text: 'Switched model to Claude Opus 4.7 · High effort',
          size: 11,
          fill: theme.textFaint,
        },
      ])}
    </g>
  `;
}
