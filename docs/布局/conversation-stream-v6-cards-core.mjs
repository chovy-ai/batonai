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
  renderQuotaRing,
  ringRect,
  textY,
  topRoundedRect,
  tx,
  txCode,
} from './conversation-stream-v6-primitives.mjs';

// ============================================================================
// SECTION A · HERO FULL-COLUMN SHOWCASE (Mac 14" 1440px Board · Borderless Resting)
// ============================================================================
export function renderHeroShowcase(x, y, w, h, theme) {
  const colX = x + 80;
  const colW = 840;
  const resX = colX + colW + 76;
  const resW = 308;
  const railTickX = x + w - 20;
  const isDark = theme.slug === 'dark';
  const trayFilter = isDark ? 'cs-shadow-tray-dark' : 'cs-shadow-tray-light';
  const trayShadowOp = isDark ? '0.38' : '0.085';

  // Header breadcrumb — 44px PageHeader matching v26 & Task Board v3
  const hdrCY = y + 22;
  const headerFlow = renderFlowCY(
    x + 48,
    hdrCY,
    [
      { type: 'text', text: 'new-multica', size: 14, fill: theme.textMuted },
      { type: 'text', gap: 8, text: '/', size: 14, fill: theme.textMuted, opacity: '0.45' },
      {
        type: 'text',
        gap: 8,
        text: 'Main conversation GUI alignment',
        size: 14,
        fill: theme.textMuted,
      },
      { type: 'text', gap: 8, text: '/', size: 14, fill: theme.textMuted, opacity: '0.45' },
      {
        type: 'text',
        gap: 8,
        text: 'Refactor assistant work timeline & diff rendering',
        size: 14,
        weight: 600,
        fill: theme.text,
      },
    ],
    theme,
  );

  // Turn 01 user bubble inline text (14px user bubble prose — tightly hugged to measured width!)
  const turn1Quote = 'Keep intermediate reasoning and tool logs compact on completed turns';
  const turn1QuoteW = 9 + measureText(turn1Quote, 12, 400, false);
  const turn1UserItems = [
    { type: 'text', text: 'Audit scroll anchoring in', size: 14, fill: theme.text },
    { type: 'icon', gap: 6, icon: ICONS.fileCode, size: 14, color: theme.accent },
    {
      type: 'text',
      gap: 5,
      text: 'conversation-turn-panel.tsx',
      size: 13,
      mono: true,
      weight: 500,
      fill: theme.accent,
    },
    { type: 'text', gap: 6, text: 'and subagents.', size: 14, fill: theme.text },
  ];
  const turn1BubbleW = Math.round(Math.max(turn1QuoteW, measureFlow(turn1UserItems)) + 28);
  const turn1BubbleX = colX + colW - turn1BubbleW;
  const turn1UserFlow = renderFlowCY(turn1BubbleX + 14, y + 135, turn1UserItems, theme);

  // Turn 01 quiet work toggle — NO resting background/border!
  const workCY = y + 174;
  const workFlow = renderFlowCY(
    colX,
    workCY,
    [
      { type: 'text', text: 'Worked for 48s', size: 13, fill: theme.textMuted },
      { type: 'text', gap: 7, text: '·', size: 13, fill: theme.textFaint },
      { type: 'text', gap: 7, text: 'Edited 2 files', size: 13, fill: theme.textMuted },
      {
        type: 'text',
        gap: 8,
        text: '+42',
        size: 12,
        mono: true,
        weight: 600,
        fill: theme.diffAddText,
      },
      {
        type: 'text',
        gap: 6,
        text: '-11',
        size: 12,
        mono: true,
        weight: 600,
        fill: theme.diffDelText,
      },
      { type: 'text', gap: 7, text: '·', size: 13, fill: theme.textFaint },
      { type: 'text', gap: 7, text: '3 commands', size: 13, fill: theme.textMuted },
      { type: 'text', gap: 7, text: '·', size: 13, fill: theme.textFaint },
      { type: 'text', gap: 7, text: '4 reads', size: 13, fill: theme.textMuted },
      { type: 'icon', gap: 6, icon: ICONS.chevRight, size: 12, color: theme.textMuted },
    ],
    theme,
  );

  // Turn 01 Subagent delegation row — borderless resting state
  const sub1CY = y + 206;
  const sub1Flow = renderFlowCY(
    colX + 34,
    sub1CY,
    [
      {
        type: 'text',
        text: 'Verify virtualizer height measurement',
        size: 13,
        weight: 500,
        fill: theme.text,
      },
      { type: 'text', gap: 7, text: '·', size: 13, fill: theme.textFaint },
      {
        type: 'text',
        gap: 7,
        text: 'Checked 120-turn dynamic resize without drift',
        size: 12.5,
        fill: theme.textMuted,
      },
    ],
    theme,
  );
  const sub1Right = renderFlowRightCY(
    colX + colW,
    sub1CY,
    [
      { type: 'text', text: 'Done · 19s', size: 12, mono: true, fill: theme.successText },
      { type: 'icon', gap: 6, icon: ICONS.chevRight, size: 12, color: theme.textMuted },
    ],
    theme,
  );

  // Turn 01 final reply (14.5px prose) + cleanly aligned action footer
  const replyFlow = renderFlowCY(
    colX,
    y + 240,
    [
      { type: 'text', text: 'Updated work toggling to call', size: 14.5, fill: theme.text },
      { type: 'code', gap: 6, text: 'preservePosition', size: 12.5 },
      {
        type: 'text',
        gap: 6,
        text: 'before collapsing rows so scroll stays locked.',
        size: 14.5,
        fill: theme.text,
      },
    ],
    theme,
  );
  const replyFooter = renderFlowCY(
    colX,
    y + 264,
    [
      { type: 'text', text: 'Today 13:25', size: 12, mono: true, fill: theme.textFaint },
      { type: 'icon', gap: 14, icon: ICONS.copy, size: 14, color: theme.textMuted },
      { type: 'icon', gap: 12, icon: ICONS.gitFork, size: 14, color: theme.textMuted },
    ],
    theme,
  );

  // Turn 02 Live Rail — ALL leading icons centered on anchorCX = colX + 26, ALL text starts at colX + 44!
  const anchorCX = colX + 26;
  const textX = colX + 44;
  const s1CY = y + 344;
  const s2CY = y + 371;
  const s3CY = y + 398;
  const s4CY = y + 425;

  const step1Flow = renderFlowCY(
    textX,
    s1CY,
    [
      { type: 'text', text: 'Thought', size: 13, fill: theme.textMuted },
      {
        type: 'text',
        gap: 8,
        text: 'Extract primary path, search query, and MCP server from Item.input…',
        size: 13,
        fill: theme.textMuted,
      },
    ],
    theme,
  );
  const step1Right = renderFlowRightCY(
    colX + colW,
    s1CY,
    [
      { type: 'text', text: '1.4s', size: 12, mono: true, fill: theme.textFaint },
      { type: 'icon', gap: 6, icon: ICONS.chevRight, size: 12, color: theme.textMuted },
    ],
    theme,
  );

  const step2Flow = renderFlowCY(
    textX,
    s2CY,
    [
      { type: 'text', text: 'Read', size: 13, fill: theme.textMuted },
      {
        type: 'text',
        gap: 8,
        text: 'conversation-tool-entry.tsx, conversation-tool-details.tsx',
        size: 12.5,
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
      { type: 'text', text: '2 files', size: 12, mono: true, fill: theme.textFaint },
      { type: 'icon', gap: 6, icon: ICONS.chevRight, size: 12, color: theme.textMuted },
    ],
    theme,
  );

  // Steered mid-turn bubble (14px matching Turn 1 & Turn 2 user bubbles)
  const steerCY = y + 525;
  const steerItems = [
    {
      type: 'chip',
      text: 'Steered',
      size: 11.5,
      bg: theme.accentBg,
      fill: theme.accentText,
      h: 21,
      padX: 7,
    },
    {
      type: 'text',
      gap: 9,
      text: 'Also verify light-mode diff contrast while running.',
      size: 14,
      fill: theme.text,
    },
  ];
  const steerBubbleW = Math.round(measureFlow(steerItems) + 28);
  const steerBubbleX = colX + colW - steerBubbleW;
  const steerFlow = renderFlowCY(steerBubbleX + 14, steerCY, steerItems, theme);

  // Turn 02 user bubble
  const turn2Text = 'Now wire tool input previews and run the transcript unit tests.';
  const turn2BubbleW = Math.round(measureText(turn2Text, 14, 400, false) + 28);
  const turn2BubbleX = colX + colW - turn2BubbleW;

  // Floating resource card rows (4 authentic rows matching v26 ResourceOverviewCard)
  const resRows = [
    {
      id: 'changes',
      icon: ICONS.gitDiff,
      label: 'Changes',
      metaKind: 'diff',
      add: '+70',
      del: '-20',
      hovered: true,
    },
    {
      id: 'pr',
      icon: ICONS.gitPr,
      label: 'Pull Requests',
      metaKind: 'pr',
      meta: 'PR #83',
      metaColor: theme.successText,
    },
    {
      id: 'files',
      icon: ICONS.folder,
      label: 'Files',
      meta: 'new-multica',
      metaColor: theme.textMuted,
    },
    {
      id: 'preview',
      icon: ICONS.eye,
      label: 'Preview',
      meta: '1 tab',
      metaColor: theme.accentText,
    },
  ];

  // Canonical 1-Layer Post-Send Active Composer (112px · 1:1 parity with v26 & composer-v6)
  const compY = y + 586;
  const compH = 112;
  const compTbCY = compY + 80;
  const modelPillX = colX + 66;
  const modelPillW = 208;
  const stopCX = colX + colW - 23;
  const queueW = 62;
  const queueX = stopCX - 15 - 8 - queueW;
  const quotaCX = queueX - 22;

  return `
    <g id="00_整窗对话流实景_${theme.slug}">
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="0.9"/>

      <!-- 44px Conversation Page Header (Clean resting breadcrumb — NO hover bg box, NO redundant model pill) -->
      ${renderMonogram(x + 16, hdrCY, 'NM', theme)}
      ${headerFlow.svg}
      ${ic(x + w - 66, iconY(hdrCY, 16), 16, theme.textMuted, ICONS.ellipsis)}
      ${ic(x + w - 36, iconY(hdrCY, 16), 16, theme.textMuted, ICONS.panelRight)}
      ${hline(x, y + 44, x + w, theme)}

      <!-- Subtle Top Scroll Fade -->
      <rect x="${x + 1}" y="${y + 45}" width="${w - 2}" height="14" fill="url(#cs-fade-top-${theme.slug})"/>

      <!-- Borderless Resting In-Stream Origin Divider (NO border/bg when not hovered!) -->
      ${renderCenteredOriginDivider(colX, y + 68, colW, ICONS.gitFork, theme.textMuted, 'Forked from', 'Main conversation GUI alignment', theme, false)}

      <!-- TURN 01: Completed Turn (Borderless Resting Work Toggle + Borderless Subagent + Final Reply) -->
      <g id="回合01_已完成默认折叠态_${theme.slug}">
        <rect x="${turn1BubbleX}" y="${y + 88}" width="${turn1BubbleW}" height="66" rx="12" fill="${theme.bubbleBg}"/>
        <line x1="${turn1BubbleX + 14}" y1="${y + 99}" x2="${turn1BubbleX + 14}" y2="${y + 115}" stroke="${theme.textMuted}" stroke-opacity="0.45" stroke-width="2" stroke-linecap="round"/>
        ${tx(turn1BubbleX + 23, textY(y + 107, 12), turn1Quote, { fill: theme.textMuted, size: 12 })}
        ${turn1UserFlow.svg}

        <!-- Quiet Single-Line Work Toggle (borderless, no resting bg) -->
        ${workFlow.svg}

        <!-- Subagent Delegation Row (borderless resting state matching ConversationDelegationCard) -->
        ${openaiLogo(colX + 4, iconY(sub1CY, 16), 16, theme.openai)}
        <circle cx="${colX + 20}" cy="${sub1CY + 6.5}" r="3.4" fill="${theme.successText}" stroke="${theme.canvas}" stroke-width="1.3"/>
        ${sub1Flow.svg}
        ${sub1Right.svg}

        <!-- Final Reply Prose (14.5px / 23.5px) + Turn Actions Footer -->
        ${replyFlow.svg}
        ${replyFooter.svg}
      </g>

      <!-- TURN 02: Active Streaming Turn + Mid-Turn Steered User Message -->
      <g id="回合02_运行中流式展开态_${theme.slug}">
        <rect x="${turn2BubbleX}" y="${y + 286}" width="${turn2BubbleW}" height="38" rx="12" fill="${theme.bubbleBg}"/>
        ${tx(turn2BubbleX + 14, textY(y + 305, 14), turn2Text, { fill: theme.text, size: 14 })}

        <!-- Live Vertical Work Rail -->
        <line x1="${colX + 7}" y1="${s1CY - 8}" x2="${colX + 7}" y2="${y + 502}" stroke="${theme.railLine}" stroke-opacity="${theme.railLineOp}" stroke-width="1"/>

        <!-- Step 1: Thought -->
        ${ic(anchorCX - 7, iconY(s1CY, 14), 14, theme.textMuted, ICONS.sparkle)}
        ${step1Flow.svg}
        ${step1Right.svg}

        <!-- Step 2: Read -->
        ${ic(anchorCX - 7, iconY(s2CY, 14), 14, theme.textMuted, ICONS.fileText)}
        ${step2Flow.svg}
        ${step2Right.svg}

        <!-- Step 3: File Change -->
        ${renderKindBadge(anchorCX, s3CY, 'M', 'M', theme)}
        ${tx(textX, textY(s3CY, 12.5), 'packages/features/.../transcript/conversation-tool-entry.tsx', { fill: theme.textMuted, size: 12.5, font: MONO })}
        ${renderDiffStats(colX + colW - 20, s3CY, '+28', '-9', theme, 12)}
        ${ic(colX + colW - 12, iconY(s3CY, 12), 12, theme.textMuted, ICONS.chevRight)}

        <!-- Step 4: Active Streaming Bash -->
        ${ic(anchorCX - 7, iconY(s4CY, 14), 14, theme.accent, ICONS.terminal)}
        ${tx(textX, textY(s4CY, 13), 'pnpm --filter @batonai/ui test conversation-tool', { fill: theme.textMuted, size: 13, font: MONO })}
        ${tx(colX + colW, textY(s4CY, 12), 'Running · 2.4s', { fill: theme.accent, size: 12, font: MONO, weight: 500, anchor: 'end' })}

        ${ringRect(textX, y + 438, colW - 44, 64, 8, theme.codeBg, theme, 'divider')}
        ${txCode(textX + 12, textY(y + 452, 12.5), 'RUN  v3.0.5  packages/ui', { fill: theme.textFaint, size: 12.5 })}
        ${txCode(textX + 12, textY(y + 470, 12.5), '✓ conversation-file-change-entry.test.tsx (4 tests) 118ms', { fill: theme.successText, size: 12.5 })}
        ${txCode(textX + 12, textY(y + 488, 12.5), '› running conversation-tool-details.test.tsx…', { fill: theme.textMuted, size: 12.5 })}

        <!-- Mid-Turn Steered Follow-Up Message (14px user bubble prose) -->
        <rect x="${steerBubbleX}" y="${y + 508}" width="${steerBubbleW}" height="34" rx="11" fill="${theme.bubbleBg}"/>
        ${steerFlow.svg}
      </g>

      <!-- Floating Scroll-to-Latest Pill -->
      ${renderFloatingSurface(colX + colW / 2 - 16, y + 548, 32, 32, 16, theme)}
      ${ic(colX + colW / 2 - 8, y + 556, 16, theme.textSecondary, ICONS.chevronsDown)}

      <!-- Bottom Canonical 1-Layer Post-Send Active Composer (112px + Bottom Toolbar: + @ Model Quota Queue Stop) -->
      <rect x="${colX}" y="${compY + 3.5}" width="${colW}" height="${compH}" rx="15" fill="${theme.shadowColor}" fill-opacity="${trayShadowOp}" filter="url(#${trayFilter})"/>
      ${ringRect(colX, compY, colW, compH, 15, theme.composerInner, theme, 'control')}
      ${tx(colX + 16, textY(compY + 26, 14), 'Continue conversation, @ to mention, / for commands', { fill: theme.textMuted, size: 14, opacity: '0.78' })}
      ${ic(colX + 14, iconY(compTbCY, 16), 16, theme.textMuted, ICONS.plus)}
      ${ic(colX + 40, iconY(compTbCY, 16), 16, theme.textMuted, ICONS.atSign)}
      <rect x="${modelPillX}" y="${boxY(compTbCY, 30)}" width="${modelPillW}" height="30" rx="8" fill="${theme.selection}" fill-opacity="${theme.selectionSoftOp}"/>
      ${claudeLogo(modelPillX + 9, iconY(compTbCY, 16), 16, theme.claude)}
      ${tx(modelPillX + 31, textY(compTbCY, 13.5), 'Claude Sonnet 4.6', { fill: theme.text, size: 13.5, weight: 500 })}
      ${tx(modelPillX + 165, textY(compTbCY, 13), 'High', { fill: theme.textMuted, size: 13 })}
      ${renderQuotaRing(quotaCX, compTbCY, 0.34, theme)}
      <g opacity="0.45">
        <rect x="${queueX}" y="${boxY(compTbCY, 28)}" width="${queueW}" height="28" rx="14" fill="${theme.selection}" fill-opacity="${theme.selectionOp}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.75"/>
        ${tx(queueX + queueW / 2, textY(compTbCY, 12.5), 'Queue', { fill: theme.text, size: 12.5, weight: 500, anchor: 'middle' })}
      </g>
      <circle cx="${stopCX}" cy="${compTbCY}" r="15" fill="${theme.actionFill}"/>
      <rect x="${stopCX - 5}" y="${compTbCY - 5}" width="10" height="10" rx="2" fill="${theme.actionText}"/>

      <!-- Right Reserved 308px Floating ConversationFloatingResources Card (shadow-floating + 12px ChevronRight) -->
      <g id="右栏资源浮框_308px_${theme.slug}">
        ${renderFloatingSurface(resX, y + 88, resW, 208, 12, theme)}
        ${renderMonogram(resX + 14, y + 112, 'NM', theme)}
        ${tx(resX + 42, textY(y + 112, 13.5), 'new-multica', { fill: theme.text, size: 13.5, weight: 600 })}
        ${ic(resX + resW - 28, iconY(y + 112, 16), 16, theme.textMuted, ICONS.folderOpen)}
        ${hline(resX + 10, y + 134, resX + resW - 10, theme)}

        ${resRows
          .map((row, idx) => {
            const ry = y + 140 + idx * 38;
            const cy = ry + 17;
            const hoverBg = row.hovered
              ? `<rect x="${resX + 6}" y="${ry}" width="${resW - 12}" height="34" rx="7" fill="${theme.hover}" fill-opacity="${theme.hoverOp}"/>`
              : '';
            const metaRightX = resX + resW - 30;
            let metaSvg = '';
            if (row.metaKind === 'diff') {
              metaSvg = renderDiffStats(metaRightX, cy, row.add, row.del, theme, 12);
            } else if (row.metaKind === 'pr') {
              metaSvg = renderFlowRightCY(
                metaRightX,
                cy,
                [
                  { type: 'dot', r: 3.2, fill: theme.successText },
                  {
                    type: 'text',
                    gap: 6,
                    text: row.meta,
                    size: 12,
                    mono: true,
                    weight: 500,
                    fill: row.metaColor,
                  },
                ],
                theme,
              ).svg;
            } else {
              metaSvg = tx(metaRightX, textY(cy, 12), row.meta, {
                fill: row.metaColor,
                size: 12,
                font: MONO,
                anchor: 'end',
              });
            }
            return `
              ${hoverBg}
              ${ic(resX + 14, iconY(cy, 15), 15, row.hovered ? theme.text : theme.textMuted, row.icon)}
              ${tx(resX + 37, textY(cy, 13), row.label, { fill: row.hovered ? theme.text : theme.textSecondary, size: 13, weight: 500 })}
              ${metaSvg}
              ${ic(resX + resW - 22, iconY(cy, 12), 12, theme.textMuted, ICONS.chevRight, row.hovered ? 0.92 : 0.62)}
            `;
          })
          .join('')}
      </g>

      <!-- Right-Edge Turn Navigator Ticks + Hover Preview -->
      <g id="右边缘回合刻度轨_${theme.slug}">
        <rect x="${railTickX - 10}" y="${y + 338}" width="12" height="2" rx="1" fill="${theme.textMuted}" fill-opacity="0.38"/>
        <rect x="${railTickX - 10}" y="${y + 354}" width="12" height="2" rx="1" fill="${theme.textMuted}" fill-opacity="0.38"/>
        <rect x="${railTickX - 14}" y="${y + 370}" width="16" height="2.6" rx="1.3" fill="${theme.text}"/>
        <rect x="${railTickX - 10}" y="${y + 386}" width="12" height="2" rx="1" fill="${theme.accent}"/>
        ${renderFloatingSurface(resX, y + 334, resW, 72, 9, theme)}
        ${tx(resX + 14, textY(y + 352, 13), 'Turn 3 · Audit scroll anchoring', { fill: theme.text, size: 13, weight: 600 })}
        ${tx(resX + 14, textY(y + 372, 12), 'Worked for 48s · Edited 2 files', { fill: theme.textMuted, size: 12 })}
        ${tx(resX + 14, textY(y + 391, 11.5), 'Today 13:25', { fill: theme.textFaint, size: 11.5, font: MONO })}
      </g>
    </g>
  `;
}

// ============================================================================
// CARD 01 · THINKING (REASONING) UI — 3 LIFECYCLE STATES (BORDERLESS RESTING)
// ============================================================================
export function renderCard01Thinking(x, y, w, h, theme) {
  const ix = x + 20;
  const iw = w - 40;
  const railX = ix + 7;
  const anchorCX = ix + 26;
  const textX = ix + 44;

  const aCY = y + 92;
  const bCY = y + 220;
  const cCY = y + 294;

  const stateAHead = renderFlowCY(
    textX,
    aCY,
    [
      { type: 'text', text: 'Thinking…', size: 13, fill: theme.textMuted },
      {
        type: 'text',
        gap: 7,
        text: 'Checking virtualizer dynamic height measurement',
        size: 13,
        fill: theme.textMuted,
      },
    ],
    theme,
  );
  const stateBHead = renderFlowCY(
    textX,
    bCY,
    [
      { type: 'text', text: 'Thought', size: 13, fill: theme.textMuted },
      {
        type: 'text',
        gap: 8,
        text: 'Trace how ConversationToolEntry maps Item.input to subtitle…',
        size: 13,
        fill: theme.textMuted,
      },
    ],
    theme,
  );
  const stateBRight = renderFlowRightCY(
    ix + iw,
    bCY,
    [
      { type: 'text', text: '1.9s', size: 12, mono: true, fill: theme.textFaint },
      { type: 'icon', gap: 6, icon: ICONS.chevRight, size: 12, color: theme.textMuted },
    ],
    theme,
  );
  const stateCHead = renderFlowCY(
    textX,
    cCY,
    [
      { type: 'text', text: 'Thought', size: 13, fill: theme.textMuted },
      {
        type: 'text',
        gap: 8,
        text: 'Trace how ConversationToolEntry maps Item.input to subtitle',
        size: 13,
        fill: theme.textMuted,
      },
    ],
    theme,
  );
  const stateCRight = renderFlowRightCY(
    ix + iw,
    cCY,
    [
      { type: 'text', text: '1.9s', size: 12, mono: true, fill: theme.textFaint },
      { type: 'icon', gap: 6, icon: ICONS.chevDown, size: 12, color: theme.textMuted },
    ],
    theme,
  );

  const proseLine1 = renderFlowCY(
    textX,
    y + 328,
    [
      { type: 'text', text: 'Inspecting raw', size: 13, fill: theme.textMuted },
      { type: 'code', gap: 6, text: 'Item.input', size: 12, fill: theme.textMuted },
      {
        type: 'text',
        gap: 6,
        text: 'across Claude Code and Codex adapters:',
        size: 13,
        fill: theme.textMuted,
      },
    ],
    theme,
  );
  const proseLine2 = renderFlowCY(
    textX + 8,
    y + 356,
    [
      {
        type: 'text',
        text: '• Keep reasoning in 13px prose (never inside a',
        size: 13,
        fill: theme.textMuted,
      },
      { type: 'code', gap: 6, text: 'CodeBlock', size: 12, fill: theme.textMuted },
      { type: 'text', gap: 6, text: 'header);', size: 13, fill: theme.textMuted },
    ],
    theme,
  );

  return `
    ${renderCardFrame('01_Thinking思考三态规范', x, y, w, h, '01 · Thinking UI (Reasoning Lifecycle)', 'SPARKLE · 13PX PROSE', theme)}

      ${tx(ix, y + 66, 'A · STREAMING (IN_PROGRESS — 2-LINE LIVE WINDOW, AUTO-COLLAPSES ON NEXT STEP)', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}
      <line x1="${railX}" y1="${aCY - 8}" x2="${railX}" y2="${y + 154}" stroke="${theme.railLine}" stroke-opacity="${theme.railLineOp}" stroke-width="1"/>
      ${ic(anchorCX - 7, iconY(aCY, 14), 14, theme.accent, ICONS.sparkle)}
      ${stateAHead.svg}
      ${tx(ix + iw, textY(aCY, 12), '2.8s', { fill: theme.accent, size: 12, font: MONO, anchor: 'end' })}

      ${tx(textX, textY(y + 119, 13), 'When a user expands a single tool row inside a completed turn, TanStack Virtual', { fill: theme.textMuted, size: 13 })}
      ${tx(textX, textY(y + 141, 13), 're-measures the turn container via ResizeObserver without resetting scrollTop…', { fill: theme.textMuted, size: 13, opacity: theme.slug === 'dark' ? '0.94' : '0.92' })}

      ${hline(ix, y + 170, ix + iw, theme)}

      <!-- State B: Borderless resting collapsed row (NO resting hover box!) -->
      ${tx(ix, y + 192, 'B · COMPLETED · COLLAPSED (BORDERLESS RESTING 1-LINE SUMMARY)', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}
      <line x1="${railX}" y1="${bCY - 11}" x2="${railX}" y2="${bCY + 11}" stroke="${theme.railLine}" stroke-opacity="${theme.railLineOp}" stroke-width="1"/>
      ${ic(anchorCX - 7, iconY(bCY, 14), 14, theme.textMuted, ICONS.sparkle)}
      ${stateBHead.svg}
      ${stateBRight.svg}

      ${hline(ix, y + 244, ix + iw, theme)}

      ${tx(ix, y + 266, 'C · COMPLETED · EXPANDED (13PX / 21PX NATURAL PROSE · NO CODEBLOCK WRAPPER)', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}
      <line x1="${railX}" y1="${cCY - 8}" x2="${railX}" y2="${y + 422}" stroke="${theme.railLine}" stroke-opacity="${theme.railLineOp}" stroke-width="1"/>
      ${ic(anchorCX - 7, iconY(cCY, 14), 14, theme.textMuted, ICONS.sparkle)}
      ${stateCHead.svg}
      ${stateCRight.svg}

      ${proseLine1.svg}
      ${proseLine2.svg}
      ${tx(textX + 8, textY(y + 382, 13), '• Strip leading **bold** headings to populate the collapsed 1-line preview;', { fill: theme.textMuted, size: 13 })}
      ${tx(textX + 8, textY(y + 406, 13), '• Keep all reasoning and tool-call rows muted regular weight so replies stay primary.', { fill: theme.textMuted, size: 13 })}

      ${ringRect(ix, y + 454, iw, 64, 9, theme.sidebar, theme, 'divider')}
      ${tx(ix + 16, textY(y + 474, 12.5), 'Rule: Thought rows stay borderless at rest and auto-collapse when the next tool starts.', { fill: theme.textSecondary, size: 12.5 })}
      ${tx(ix + 16, textY(y + 498, 12), 'Zero box border; rendered as 13px/21px thinking prose (vs 14.5px reply prose) with 12px chips.', { fill: theme.textMuted, size: 12 })}
    </g>
  `;
}

// ============================================================================
// CARD 02 · BASH / COMMAND EXECUTION — 5 STATES (UNIFIED OPTICAL GRID)
// ============================================================================
export function renderCard02Bash(x, y, w, h, theme) {
  const ix = x + 20;
  const iw = w - 40;
  const railX = ix + 7;
  const anchorCX = ix + 26;
  const textX = ix + 44;

  const r1CY = y + 90;
  const r2CY = y + 170;
  const r3CY = y + 199;
  const r4CY = y + 333;
  const r5CY = y + 477;
  const r6CY = y + 511;

  const runHead = renderFlowCY(
    textX,
    r1CY,
    [
      {
        type: 'text',
        text: 'pnpm --filter @batonai/desktop typecheck',
        size: 13,
        mono: true,
        fill: theme.textMuted,
      },
      {
        type: 'chip',
        gap: 8,
        text: 'apps/desktop',
        size: 11.5,
        bg: theme.chipBg,
        fill: theme.textMuted,
        h: 21,
      },
    ],
    theme,
  );
  const r2Right = renderFlowRightCY(
    ix + iw,
    r2CY,
    [
      { type: 'text', text: '640ms', size: 12, mono: true, fill: theme.textFaint },
      { type: 'icon', gap: 6, icon: ICONS.chevRight, size: 12, color: theme.textMuted },
    ],
    theme,
  );
  const r3Right = renderFlowRightCY(
    ix + iw,
    r3CY,
    [
      { type: 'text', text: '412ms', size: 12, mono: true, fill: theme.textFaint },
      { type: 'icon', gap: 6, icon: ICONS.chevDown, size: 12, color: theme.textMuted },
    ],
    theme,
  );
  const r3HdrRight = renderFlowRightCY(
    ix + iw - 12,
    y + 226,
    [
      {
        type: 'text',
        text: 'Exit 0',
        size: 12,
        mono: true,
        weight: 600,
        fill: theme.successText,
      },
      { type: 'icon', gap: 10, icon: ICONS.copy, size: 14, color: theme.textMuted },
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
        size: 13,
        mono: true,
        fill: theme.textMuted,
      },
      {
        type: 'chip',
        gap: 8,
        text: 'daemon',
        size: 11.5,
        bg: theme.chipBg,
        fill: theme.textMuted,
        h: 21,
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
        size: 11.5,
        bg: theme.dangerBg,
        fill: theme.dangerText,
        h: 22,
        padX: 8,
      },
      { type: 'icon', gap: 6, icon: ICONS.chevDown, size: 12, color: theme.textMuted },
    ],
    theme,
  );
  const r4HdrRight = renderFlowRightCY(
    ix + iw - 12,
    y + 360,
    [
      {
        type: 'text',
        text: 'Auto-expanded on failure',
        size: 11.5,
        weight: 500,
        fill: theme.dangerText,
      },
      { type: 'icon', gap: 10, icon: ICONS.copy, size: 14, color: theme.textMuted },
    ],
    theme,
  );

  return `
    ${renderCardFrame('02_Bash命令执行五态', x, y, w, h, '02 · Bash / Command Execution (5 States)', 'MINI-TERMINAL · AUTO-FAIL', theme)}

      ${tx(ix, y + 66, 'A · COMMAND LIFECYCLE (RUNNING · SUCCEEDED · FAILED · DECLINED / CANCELLED)', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}
      <line x1="${railX}" y1="${r1CY - 8}" x2="${railX}" y2="${r6CY + 6}" stroke="${theme.railLine}" stroke-opacity="${theme.railLineOp}" stroke-width="1"/>

      <!-- 1. Running -->
      ${ic(anchorCX - 7, iconY(r1CY, 14), 14, theme.accent, ICONS.terminal)}
      ${runHead.svg}
      ${tx(ix + iw, textY(r1CY, 12), 'Running · 3.2s', { fill: theme.accent, size: 12, font: MONO, weight: 500, anchor: 'end' })}

      ${ringRect(textX, y + 104, iw - 44, 46, 8, theme.codeBg, theme, 'divider')}
      ${txCode(textX + 12, textY(y + 118, 13), '> @batonai/desktop@0.1.0 typecheck', { fill: theme.textFaint, size: 13 })}
      ${txCode(textX + 12, textY(y + 137, 13), '> tsc --noEmit --pretty false', { fill: theme.textMuted, size: 13 })}

      <!-- 2. Succeeded · Collapsed (Borderless resting — NO resting hover box!) -->
      ${ic(anchorCX - 7, iconY(r2CY, 14), 14, theme.textMuted, ICONS.terminal)}
      ${tx(textX, textY(r2CY, 13), 'pnpm lint && pnpm test:boundaries', { fill: theme.textMuted, size: 13, font: MONO })}
      ${r2Right.svg}

      <!-- 3. Succeeded · Expanded Mini-Terminal -->
      ${ic(anchorCX - 7, iconY(r3CY, 14), 14, theme.textMuted, ICONS.terminal)}
      ${tx(textX, textY(r3CY, 13), 'pnpm --filter @batonai/ui test conversation-tool', { fill: theme.textMuted, size: 13, font: MONO })}
      ${r3Right.svg}

      ${ringRect(textX, y + 213, iw - 44, 98, 8, theme.codeBg, theme, 'divider')}
      ${topRoundedRect(textX + 0.5, y + 213.5, iw - 45, 26, 7.5, theme.codeHeaderBg)}
      ${txCode(textX + 12, textY(y + 226, 12), '$ pnpm --filter @batonai/ui test conversation-tool', { fill: theme.textMuted, size: 12 })}
      ${r3HdrRight.svg}
      ${hline(textX, y + 240, ix + iw, theme)}
      ${txCode(textX + 12, textY(y + 256, 13), '✓ src/components/conversation-transcript/tool-details.test.tsx (6)', { fill: theme.successText, size: 13 })}
      ${txCode(textX + 12, textY(y + 276, 13), '✓ src/components/conversation-transcript/file-change.test.tsx (5)', { fill: theme.successText, size: 13 })}
      ${txCode(textX + 12, textY(y + 296, 13), 'Test Files  2 passed (2)  ·  Duration  412ms', { fill: theme.textMuted, size: 13 })}

      <!-- 4. Failed / Non-Zero Exit -->
      ${ic(anchorCX - 7, iconY(r4CY, 14), 14, theme.dangerText, ICONS.terminal)}
      ${failHead.svg}
      ${r4Right.svg}

      ${ringRect(textX, y + 347, iw - 44, 106, 8, theme.codeBg, theme, 'danger')}
      ${topRoundedRect(textX + 0.5, y + 347.5, iw - 45, 26, 7.5, theme.dangerBg, '0.7')}
      ${txCode(textX + 12, textY(y + 360, 12), '$ go test ./internal/modules/agentconversation/...', { fill: theme.textMuted, size: 12 })}
      ${r4HdrRight.svg}
      ${hline(textX, y + 374, ix + iw, theme)}
      ${txCode(textX + 12, textY(y + 392, 13), '--- FAIL: TestTurnProjection_Order (0.02s)', { fill: theme.dangerText, size: 13, weight: 500 })}
      ${txCode(textX + 12, textY(y + 413, 13), '    projection_test.go:84: expected 3 turn rows, got 2', { fill: theme.text, size: 13 })}
      ${txCode(textX + 12, textY(y + 434, 13), 'FAIL  github.com/chovy-ai/batonai/daemon/internal/...  1.412s', { fill: theme.textMuted, size: 13 })}

      <!-- 5. Declined & Cancelled -->
      ${ic(anchorCX - 7, iconY(r5CY, 14), 14, theme.warnText, ICONS.circleX)}
      ${tx(textX, textY(r5CY, 13), 'rm -rf ./tmp-cache && git reset --hard', { fill: theme.textMuted, size: 13, font: MONO })}
      <rect x="${ix + iw - 78}" y="${boxY(r5CY, 22)}" width="78" height="22" rx="5" fill="${theme.warnBg}"/>
      ${tx(ix + iw - 39, textY(r5CY, 11.5), 'Declined', { fill: theme.warnText, size: 11.5, font: MONO, weight: 600, anchor: 'middle' })}

      ${ic(anchorCX - 7, iconY(r6CY, 14), 14, theme.textFaint, ICONS.circleDashed)}
      ${tx(textX, textY(r6CY, 13), 'pnpm --filter @batonai/ui test:browser', { fill: theme.textMuted, size: 13, font: MONO })}
      <rect x="${ix + iw - 82}" y="${boxY(r6CY, 22)}" width="82" height="22" rx="5" fill="${theme.chipBg}"/>
      ${tx(ix + iw - 41, textY(r6CY, 11.5), 'Cancelled', { fill: theme.textMuted, size: 11.5, font: MONO, weight: 600, anchor: 'middle' })}
    </g>
  `;
}

// ============================================================================
// CARD 03 · SEMANTIC TOOLS, MCP, EXPLORE BATCHING & BACKGROUND TASKS
// ============================================================================
export function renderCard03SemanticTools(x, y, w, h, theme) {
  const ix = x + 20;
  const iw = w - 40;
  const railX = ix + 7;
  const anchorCX = ix + 26;
  const textX = ix + 44;

  const y1 = y + 90;
  const y2 = y + 120;
  const y3 = y + 150;
  const y4 = y + 180;
  const y5 = y + 212;
  const yMcp = y + 282;
  const yBg = y + 538;
  const yFail = y + 572;

  const r1 = renderFlowCY(
    textX,
    y1,
    [
      { type: 'text', text: 'Read', size: 13, fill: theme.textMuted },
      {
        type: 'text',
        gap: 8,
        text: 'packages/ui/src/tokens.css',
        size: 12.5,
        mono: true,
        fill: theme.textMuted,
      },
    ],
    theme,
  );
  const r1Right = renderFlowRightCY(
    ix + iw,
    y1,
    [
      { type: 'text', text: 'L1–120', size: 12, mono: true, fill: theme.textFaint },
      { type: 'icon', gap: 6, icon: ICONS.chevRight, size: 12, color: theme.textMuted },
    ],
    theme,
  );

  const r2 = renderFlowCY(
    textX,
    y2,
    [
      { type: 'text', text: 'Search', size: 13, fill: theme.textMuted },
      { type: 'code', gap: 7, text: 'ring-shadow-divider', size: 12, fill: theme.textMuted },
      {
        type: 'text',
        gap: 7,
        text: 'in packages/ui/src',
        size: 12.5,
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
      { type: 'text', text: '14 matches', size: 12, mono: true, fill: theme.textFaint },
      { type: 'icon', gap: 6, icon: ICONS.chevRight, size: 12, color: theme.textMuted },
    ],
    theme,
  );

  const r3 = renderFlowCY(
    textX,
    y3,
    [
      { type: 'text', text: 'Glob', size: 13, fill: theme.textMuted },
      {
        type: 'text',
        gap: 8,
        text: 'packages/ui/src/components/**/*.stories.tsx',
        size: 12.5,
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
      { type: 'text', text: '26 files', size: 12, mono: true, fill: theme.textFaint },
      { type: 'icon', gap: 6, icon: ICONS.chevRight, size: 12, color: theme.textMuted },
    ],
    theme,
  );

  const r4 = renderFlowCY(
    textX,
    y4,
    [
      { type: 'text', text: 'Fetch', size: 13, fill: theme.textMuted },
      {
        type: 'text',
        gap: 8,
        text: 'connectrpc.com/docs/go/error-handling',
        size: 12.5,
        mono: true,
        fill: theme.textMuted,
      },
    ],
    theme,
  );
  const r4Right = renderFlowRightCY(
    ix + iw,
    y4,
    [
      { type: 'text', text: '280ms', size: 12, mono: true, fill: theme.textFaint },
      { type: 'icon', gap: 6, icon: ICONS.chevRight, size: 12, color: theme.textMuted },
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
        size: 13,
        fill: theme.textMuted,
      },
      { type: 'text', gap: 7, text: '·', size: 13, fill: theme.textFaint },
      {
        type: 'text',
        gap: 7,
        text: 'Auto-grouped consecutive reads',
        size: 12.5,
        fill: theme.textMuted,
      },
    ],
    theme,
  );
  const r5Right = renderFlowRightCY(
    ix + iw,
    y5,
    [
      { type: 'text', text: '1.6s', size: 12, mono: true, fill: theme.textFaint },
      { type: 'icon', gap: 6, icon: ICONS.chevRight, size: 12, color: theme.textMuted },
    ],
    theme,
  );

  const mcpHead = renderFlowCY(
    textX,
    yMcp,
    [
      { type: 'chip', text: 'github', size: 11.5, bg: theme.mcpBg, fill: theme.mcpText, h: 21 },
      {
        type: 'text',
        gap: 8,
        text: 'pull_request_read',
        size: 12.5,
        mono: true,
        fill: theme.textMuted,
      },
      {
        type: 'text',
        gap: 8,
        text: '#82 · pixel-align main GUI',
        size: 12.5,
        fill: theme.textMuted,
      },
    ],
    theme,
  );
  const mcpRight = renderFlowRightCY(
    ix + iw,
    yMcp,
    [
      { type: 'text', text: '310ms', size: 12, mono: true, fill: theme.textFaint },
      { type: 'icon', gap: 6, icon: ICONS.chevDown, size: 12, color: theme.textMuted },
    ],
    theme,
  );

  const mcpInputCY = y + 312;
  const mcpInputFlow = renderFlowCY(
    textX + 12,
    mcpInputCY,
    [
      { type: 'text', text: 'INPUT', size: 11, mono: true, weight: 600, fill: theme.textFaint },
      {
        type: 'text',
        gap: 10,
        text: '{ "owner": "chovy-ai", "repo": "batonai", "pullNumber": 82 }',
        size: 12,
        mono: true,
        fill: theme.textMuted,
      },
    ],
    theme,
  );

  const bgFlow = renderFlowCY(
    textX,
    yBg,
    [
      {
        type: 'chip',
        text: 'BG TASK',
        size: 11,
        bg: theme.accentBg,
        fill: theme.accentText,
        h: 21,
      },
      {
        type: 'text',
        gap: 8,
        text: 'pnpm --filter @batonai/ui storybook --ci',
        size: 12.5,
        mono: true,
        fill: theme.textMuted,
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
        size: 11,
        bg: theme.dangerBg,
        fill: theme.dangerText,
        h: 21,
      },
      {
        type: 'text',
        gap: 8,
        text: 'delegate_task',
        size: 12.5,
        mono: true,
        fill: theme.textMuted,
      },
      { type: 'text', gap: 7, text: '· Turn busy (202015)', size: 12, fill: theme.textMuted },
    ],
    theme,
  );

  return `
    ${renderCardFrame('03_语义化工具调用与后台任务', x, y, w, h, '03 · Semantic Tools, MCP, Explore & Background Tasks', 'INPUT PARSER · BG TASK', theme)}

      ${tx(ix, y + 66, 'A · SEMANTIC SINGLE-LINE MAPPING (VERB + PRIMARY TARGET + METRIC)', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}
      <line x1="${railX}" y1="${y1 - 8}" x2="${railX}" y2="${y5 + 8}" stroke="${theme.railLine}" stroke-opacity="${theme.railLineOp}" stroke-width="1"/>

      ${ic(anchorCX - 7, iconY(y1, 14), 14, theme.textMuted, ICONS.fileText)}
      ${r1.svg}
      ${r1Right.svg}

      ${ic(anchorCX - 7, iconY(y2, 14), 14, theme.textMuted, ICONS.search)}
      ${r2.svg}
      ${r2Right.svg}

      ${ic(anchorCX - 7, iconY(y3, 14), 14, theme.textMuted, ICONS.folder)}
      ${r3.svg}
      ${r3Right.svg}

      ${ic(anchorCX - 7, iconY(y4, 14), 14, theme.textMuted, ICONS.link)}
      ${r4.svg}
      ${r4Right.svg}

      ${ic(anchorCX - 7, iconY(y5, 14), 14, theme.textMuted, ICONS.layers)}
      ${r5.svg}
      ${r5Right.svg}

      ${hline(ix, y + 236, ix + iw, theme)}

      <!-- B · MCP Structured Input & Result (Per-Section Timeline Rail) -->
      ${tx(ix, y + 256, 'B · MCP SERVER TOOL · EXPANDED STRUCTURED INPUT & RESULT', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}
      <line x1="${railX}" y1="${yMcp - 8}" x2="${railX}" y2="${y + 474}" stroke="${theme.railLine}" stroke-opacity="${theme.railLineOp}" stroke-width="1"/>
      ${ic(anchorCX - 7, iconY(yMcp, 14), 14, theme.textMuted, ICONS.shapes)}
      ${mcpHead.svg}
      ${mcpRight.svg}

      ${ringRect(textX, y + 298, iw - 44, 176, 8, theme.codeBg, theme, 'divider')}
      ${topRoundedRect(textX + 0.5, y + 298.5, iw - 45, 27, 7.5, theme.codeHeaderBg)}
      ${mcpInputFlow.svg}
      ${ic(ix + iw - 24, iconY(mcpInputCY, 14), 14, theme.textMuted, ICONS.copy)}
      ${hline(textX, y + 326, ix + iw, theme)}

      ${tx(textX + 12, textY(y + 344, 11), 'RESULT', { fill: theme.textFaint, size: 11, font: MONO, weight: 600 })}
      ${txCode(textX + 12, textY(y + 366, 12.5), '"state": "MERGED",', { fill: theme.successText, size: 12.5 })}
      ${txCode(textX + 12, textY(y + 387, 12.5), '"title": "feat(ui): pixel-align main conversation GUI",', { fill: theme.textMuted, size: 12.5 })}
      ${txCode(textX + 12, textY(y + 408, 12.5), '"changedFiles": 19,  "additions": 612,  "deletions": 194,', { fill: theme.textMuted, size: 12.5 })}
      ${txCode(textX + 12, textY(y + 429, 12.5), '"checks": "all_passed"', { fill: theme.textMuted, size: 12.5 })}
      ${hline(textX, y + 446, ix + iw, theme)}
      ${tx(textX + 12, textY(y + 460, 11.5), 'MCP server: github  ·  Completed in 310ms', { fill: theme.textFaint, size: 11.5, font: MONO })}

      ${hline(ix, y + 490, ix + iw, theme)}

      <!-- C · background_task & Failed delegation tool call (Per-Section Timeline Rail) -->
      ${tx(ix, y + 510, 'C · BACKGROUND_TASK & FAILED DELEGATION CALL (ONLY SHOWN ON FAILURE)', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}
      <line x1="${railX}" y1="${yBg - 8}" x2="${railX}" y2="${yFail + 8}" stroke="${theme.railLine}" stroke-opacity="${theme.railLineOp}" stroke-width="1"/>
      ${ic(anchorCX - 7, iconY(yBg, 14), 14, theme.accent, ICONS.loader)}
      ${bgFlow.svg}
      ${tx(ix + iw, textY(yBg, 12), 'Running · 14s', { fill: theme.accent, size: 12, font: MONO, anchor: 'end' })}

      ${ic(anchorCX - 7, iconY(yFail, 14), 14, theme.dangerText, ICONS.alert)}
      ${failDelegFlow.svg}
      ${tx(ix + iw, textY(yFail, 12), 'Failed', { fill: theme.dangerText, size: 12, font: MONO, weight: 600, anchor: 'end' })}
    </g>
  `;
}

// ============================================================================
// CARD 04 · CODE MODIFICATIONS, INLINE DIFF & EDGE CASES (PRO DIFF COLUMNS!)
// ============================================================================
export function renderCard04CodeChanges(x, y, w, h, theme) {
  const ix = x + 20;
  const iw = w - 40;
  const railX = ix + 7;
  const anchorCX = ix + 26;
  const textX = ix + 44;
  const diffX = textX;
  const diffW = iw - 44;

  const r1CY = y + 90;
  const r2CY = y + 120;
  const r3CY = y + 150;
  const r4CY = y + 182;

  function fileRowRight(rowCY, addStr, delStr, chevDesc, arrowColor) {
    const chevX = ix + iw - 42;
    const arrowX = ix + iw - 20;
    return `
      ${renderDiffStats(chevX - 8, rowCY, addStr, delStr, theme, 12)}
      ${ic(chevX, iconY(rowCY, 12), 12, theme.textMuted, chevDesc)}
      ${ic(arrowX, iconY(rowCY, 12), 12, arrowColor, ICONS.arrowUpRight)}
    `;
  }

  // Diff footer links with crisp Baton icons
  const diffFooterCY = y + 413;
  const footerLeft = renderFlowCY(
    diffX + 12,
    diffFooterCY,
    [
      {
        type: 'text',
        text: 'Show remaining 19 lines',
        size: 12,
        weight: 500,
        fill: theme.textMuted,
      },
      { type: 'icon', gap: 5, icon: ICONS.chevDown, size: 12, color: theme.textMuted },
    ],
    theme,
  );
  const footerRight = renderFlowRightCY(
    diffX + diffW - 12,
    diffFooterCY,
    [
      { type: 'text', text: 'Open in Changes panel', size: 12, weight: 500, fill: theme.accent },
      { type: 'icon', gap: 5, icon: ICONS.arrowUpRight, size: 12, color: theme.accent },
    ],
    theme,
  );

  // Edge states row via renderFlowCY
  const edgeCY = y + 574;
  const edgeLeft = renderFlowCY(
    textX,
    edgeCY,
    [
      { type: 'text', text: 'assets/icon-512.png', size: 12.5, mono: true, fill: theme.textMuted },
      {
        type: 'chip',
        gap: 8,
        text: 'No displayable diff',
        size: 11.5,
        bg: theme.chipBg,
        fill: theme.textMuted,
        h: 21,
      },
    ],
    theme,
  );

  // Batch header
  const batchCY = y + 488;
  const warnCY = y + 530;

  // Dedicated diff columns: line number ends at diffX+34, sign centered at diffX+45, code starts at diffX+56!
  const lnRightX = diffX + 34;
  const signCX = diffX + 45;
  const codeX = diffX + 56;
  const unconfirmedW = Math.round(measureText('Observed · Unconfirmed', 11.5, 500, true) + 16);

  return `
    ${renderCardFrame('04_代码修改与内联Diff规范', x, y, w, h, '04 · Code Modifications, Inline Diff & Edge Cases', 'A/M/D/R · INLINE HUNK', theme)}

      ${tx(ix, y + 66, 'A · TIMELINE FILE ROWS (CLICK ROW = INLINE HUNK · ↗ ICON = RIGHT CHANGES PANEL)', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}
      <line x1="${railX}" y1="${r1CY - 8}" x2="${railX}" y2="${y + 430}" stroke="${theme.railLine}" stroke-opacity="${theme.railLineOp}" stroke-width="1"/>

      ${renderKindBadge(anchorCX, r1CY, 'A', 'A', theme)}
      ${tx(textX, textY(r1CY, 12.5), 'packages/features/.../transcript/tool-summary.ts', { fill: theme.textMuted, size: 12.5, font: MONO })}
      ${fileRowRight(r1CY, '+64', '', ICONS.chevRight, theme.textMuted)}

      ${renderKindBadge(anchorCX, r2CY, 'R', 'R', theme)}
      ${tx(textX, textY(r2CY, 12.5), 'tool-log-row.tsx → conversation-tool-entry.tsx', { fill: theme.textMuted, size: 12.5, font: MONO })}
      ${fileRowRight(r2CY, '+4', '-4', ICONS.chevRight, theme.textMuted)}

      ${renderKindBadge(anchorCX, r3CY, 'D', 'D', theme)}
      ${tx(textX, textY(r3CY, 12.5), 'packages/ui/src/components/legacy-tool-card.tsx', { fill: theme.textMuted, size: 12.5, font: MONO })}
      ${fileRowRight(r3CY, '', '-82', ICONS.chevRight, theme.textMuted)}

      <!-- Active Expanded Modified Row -->
      <rect x="${ix + 12}" y="${boxY(r4CY, 28)}" width="${iw - 12}" height="28" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      ${renderKindBadge(anchorCX, r4CY, 'M', 'M', theme)}
      ${tx(textX, textY(r4CY, 12.5), 'conversation-tool-entry.tsx', { fill: theme.textMuted, size: 12.5, font: MONO })}
      ${fileRowRight(r4CY, '+28', '-9', ICONS.chevDown, theme.accent)}

      <!-- Inline Diff Card (Crisp 3-column alignment: Line# | Sign | Code) -->
      ${ringRect(diffX, y + 202, diffW, 228, 8, theme.codeBg, theme, 'divider')}
      ${topRoundedRect(diffX + 0.5, y + 202.5, diffW - 1, 27, 7.5, theme.codeHeaderBg)}
      ${tx(diffX + 12, textY(y + 216, 12), '@@ -100,6 +100,8 @@ export const ConversationToolEntry', { fill: theme.textFaint, size: 12, font: MONO })}
      ${tx(diffX + diffW - 12, textY(y + 216, 11.5), '2 hunks', { fill: theme.textFaint, size: 11.5, font: MONO, anchor: 'end' })}
      ${hline(diffX, y + 230, diffX + diffW, theme)}

      ${tx(lnRightX, textY(y + 244, 12), '100', { fill: theme.textFaint, size: 12, font: MONO, anchor: 'end' })}
      ${txCode(codeX, textY(y + 244, 13), 'const files = data.changes.map((edit) => {', { fill: theme.textMuted, size: 13 })}

      <rect x="${diffX + 1}" y="${y + 256}" width="${diffW - 2}" height="44" fill="${theme.diffDelBg}"/>
      ${tx(lnRightX, textY(y + 267, 12), '101', { fill: theme.diffDelText, size: 12, font: MONO, anchor: 'end', opacity: '0.85' })}
      ${tx(signCX, textY(y + 267, 13), '-', { fill: theme.diffDelText, size: 13, font: MONO, weight: 600, anchor: 'middle' })}
      ${txCode(codeX, textY(y + 267, 13), '  const stats = lookupCachedStats(loadedChanges, edit.path);', { fill: theme.diffDelText, size: 13 })}
      ${tx(lnRightX, textY(y + 289, 12), '102', { fill: theme.diffDelText, size: 12, font: MONO, anchor: 'end', opacity: '0.85' })}
      ${tx(signCX, textY(y + 289, 13), '-', { fill: theme.diffDelText, size: 13, font: MONO, weight: 600, anchor: 'middle' })}
      ${txCode(codeX, textY(y + 289, 13), '  return { path: edit.path, stats };', { fill: theme.diffDelText, size: 13 })}

      <rect x="${diffX + 1}" y="${y + 300}" width="${diffW - 2}" height="66" fill="${theme.diffAddBg}"/>
      ${tx(lnRightX, textY(y + 311, 12), '101', { fill: theme.diffAddText, size: 12, font: MONO, anchor: 'end', opacity: '0.85' })}
      ${tx(signCX, textY(y + 311, 13), '+', { fill: theme.diffAddText, size: 13, font: MONO, weight: 600, anchor: 'middle' })}
      ${txCode(codeX, textY(y + 311, 13), '  const stats = countDiffLines(edit.diff)', { fill: theme.diffAddText, size: 13 })}
      ${tx(lnRightX, textY(y + 333, 12), '102', { fill: theme.diffAddText, size: 12, font: MONO, anchor: 'end', opacity: '0.85' })}
      ${tx(signCX, textY(y + 333, 13), '+', { fill: theme.diffAddText, size: 13, font: MONO, weight: 600, anchor: 'middle' })}
      ${txCode(codeX, textY(y + 333, 13), '    ?? lookupCachedStats(loadedChanges, edit.path);', { fill: theme.diffAddText, size: 13 })}
      ${tx(lnRightX, textY(y + 355, 12), '103', { fill: theme.diffAddText, size: 12, font: MONO, anchor: 'end', opacity: '0.85' })}
      ${tx(signCX, textY(y + 355, 13), '+', { fill: theme.diffAddText, size: 13, font: MONO, weight: 600, anchor: 'middle' })}
      ${txCode(codeX, textY(y + 355, 13), '  return { path: edit.path, kind: edit.kind, stats };', { fill: theme.diffAddText, size: 13 })}

      ${tx(lnRightX, textY(y + 380, 12), '104', { fill: theme.textFaint, size: 12, font: MONO, anchor: 'end' })}
      ${txCode(codeX, textY(y + 380, 13), '});', { fill: theme.textMuted, size: 13 })}

      ${hline(diffX, y + 397, diffX + diffW, theme)}
      ${footerLeft.svg}
      ${footerRight.svg}

      ${hline(ix, y + 442, ix + iw, theme)}

      <!-- B · Multi-File Batch & Edge Cases (Full iw width, zero rail piercing!) -->
      ${tx(ix, y + 459, 'B · MULTI-FILE PATCH GROUPING & INCOMPLETE / UNCONFIRMED / NO-DIFF STATES', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}
      ${ringRect(ix, boxY(batchCY, 34), iw, 34, 7.5, theme.sidebar, theme, 'divider')}
      ${ic(ix + 12, iconY(batchCY, 14), 14, theme.accentText, ICONS.gitDiff)}
      ${tx(ix + 34, textY(batchCY, 13), 'Edited 4 files across packages/ui & features', { fill: theme.textMuted, size: 13 })}
      ${renderDiffStats(ix + iw - 30, batchCY, '+96', '-21', theme, 12)}
      ${ic(ix + iw - 22, iconY(batchCY, 12), 12, theme.textMuted, ICONS.chevRight)}

      ${ringRect(ix, boxY(warnCY, 34), iw, 34, 7.5, theme.warnBg, theme, 'warn')}
      ${ic(ix + 12, iconY(warnCY, 14), 14, theme.warnText, ICONS.warnTri)}
      ${tx(ix + 34, textY(warnCY, 12), 'Change list may be incomplete · Showing recorded edits only', { fill: theme.warnText, size: 12, weight: 500 })}

      <line x1="${railX}" y1="${edgeCY - 10}" x2="${railX}" y2="${edgeCY + 10}" stroke="${theme.railLine}" stroke-opacity="${theme.railLineOp}" stroke-width="1"/>
      ${renderKindBadge(anchorCX, edgeCY, 'M', 'M', theme)}
      ${edgeLeft.svg}
      <rect x="${ix + iw - unconfirmedW}" y="${boxY(edgeCY, 21)}" width="${unconfirmedW}" height="21" rx="4.5" fill="${theme.warnBg}"/>
      ${tx(ix + iw - unconfirmedW / 2, textY(edgeCY, 11.5), 'Observed · Unconfirmed', { fill: theme.warnText, size: 11.5, font: MONO, anchor: 'middle' })}
    </g>
  `;
}

// ============================================================================
// CARD 05 · REPLY MARKDOWN, GFM TABLE & 3-ACTION SELECTION BAR
// ============================================================================
export function renderCard05ReplyAndMarkdown(x, y, w, h, theme) {
  const ix = x + 20;
  const iw = w - 40;

  // Measured highlight over exact words "subtle surface contrast" at 14.5px reply prose
  const prefixText = 'Reply code blocks use ';
  const selectedText = 'subtle surface contrast';
  const hlX = ix + measureText(prefixText, 14.5, 400, false);
  const hlW = Math.round(measureText(selectedText, 14.5, 400, false));

  // Mathematically balanced 3-Action Selection Toolbar directly 8px above highlighted phrase (ZERO H3 overlap!)
  const selBarCY = y + 100;
  const selItems = [
    {
      type: 'btn',
      icon: ICONS.copy,
      iconSize: 14,
      iconColor: theme.textMuted,
      text: 'Copy',
      size: 12.5,
      weight: 500,
      fill: theme.text,
      h: 26,
      padX: 9,
    },
    {
      type: 'btn',
      gap: 4,
      icon: ICONS.quote,
      iconSize: 14,
      iconColor: theme.text,
      text: 'Quote',
      size: 12.5,
      weight: 600,
      fill: theme.text,
      bg: theme.selection,
      bgOp: theme.selectionOp,
      h: 26,
      padX: 9,
      rx: 5.5,
    },
    {
      type: 'btn',
      gap: 4,
      icon: ICONS.gitFork,
      iconSize: 14,
      iconColor: theme.textMuted,
      text: 'Discuss in side',
      size: 12.5,
      weight: 500,
      fill: theme.text,
      h: 26,
      padX: 9,
    },
  ];
  const selContentW = measureFlow(selItems);
  const selBarW = Math.round(selContentW + 10);
  const selBarX = Math.max(ix, Math.round(hlX + hlW / 2 - selBarW / 2));
  const selFlow = renderFlowCY(selBarX + 5, selBarCY, selItems, theme);

  const bulletFlow = renderFlowCY(
    ix,
    y + 162,
    [
      { type: 'text', text: '• Defined in tokens via', size: 14.5, fill: theme.textSecondary },
      { type: 'code', gap: 6, text: 'ring-shadow-divider', size: 12 },
      { type: 'text', gap: 6, text: 'at', size: 14.5, fill: theme.textSecondary },
      {
        type: 'text',
        gap: 6,
        text: 'code-block.tsx:94',
        size: 12.5,
        mono: true,
        weight: 500,
        fill: theme.accent,
      },
    ],
    theme,
  );

  const codeHdrCY = y + 341;
  const codeHdrFlow = renderFlowCY(
    ix + 12,
    codeHdrCY,
    [
      { type: 'icon', icon: ICONS.fileCode, size: 14, color: theme.textMuted },
      {
        type: 'text',
        gap: 7,
        text: 'typescript  ·  packages/ui/src/components/code-block/code-block.tsx',
        size: 12,
        mono: true,
        fill: theme.textMuted,
      },
    ],
    theme,
  );

  const footCY = y + 522;
  const footerFlow = renderFlowCY(
    ix,
    footCY,
    [
      { type: 'text', text: 'Today 13:28', size: 12, mono: true, fill: theme.textFaint },
      { type: 'icon', gap: 16, icon: ICONS.copy, size: 14, color: theme.textMuted },
      { type: 'text', gap: 6, text: 'Copy', size: 12.5, fill: theme.textMuted },
      { type: 'icon', gap: 16, icon: ICONS.gitFork, size: 14, color: theme.textMuted },
      { type: 'text', gap: 6, text: 'Fork from turn', size: 12.5, fill: theme.textMuted },
    ],
    theme,
  );

  return `
    ${renderCardFrame('05_Markdown富排版与划词浮条', x, y, w, h, '05 · Reply Markdown, GFM Table & 3-Action Selection', 'PROSE · TABLE · SIDE', theme)}

      ${tx(ix, textY(y + 68, 15.5), 'Why frameless code blocks blended into prose', { fill: theme.text, size: 15.5, weight: 600 })}

      ${renderFloatingSurface(selBarX, boxY(selBarCY, 32), selBarW, 32, 8.5, theme)}
      ${selFlow.svg}

      <rect x="${+(hlX - 3).toFixed(1)}" y="${boxY(y + 134.5, 21)}" width="${hlW + 6}" height="21" rx="3.5" fill="${theme.accent}" fill-opacity="0.16"/>
      ${tx(ix, textY(y + 134.5, 14.5), 'Reply code blocks use subtle surface contrast so answers stay scannable:', { fill: theme.text, size: 14.5 })}
      ${bulletFlow.svg}

      <line x1="${ix + 1}" y1="${y + 178}" x2="${ix + 1}" y2="${y + 200}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="2" stroke-linecap="round"/>
      ${tx(ix + 13, textY(y + 189, 13), 'Clicking any workspace file path opens the side preview or shows an access error toast.', { fill: theme.textMuted, size: 13 })}

      <!-- GFM Table -->
      ${ringRect(ix, y + 210, iw, 102, 8, theme.canvas, theme, 'divider')}
      ${topRoundedRect(ix + 0.5, y + 210.5, iw - 1, 31, 7.5, theme.sidebar)}
      ${tx(ix + 14, textY(y + 226, 12.5), 'Surface Role', { fill: theme.textSecondary, size: 12.5, weight: 600 })}
      ${tx(ix + 210, textY(y + 226, 12.5), 'Token', { fill: theme.textSecondary, size: 12.5, weight: 600 })}
      ${tx(ix + 414, textY(y + 226, 12.5), 'Type / Leading', { fill: theme.textSecondary, size: 12.5, weight: 600 })}
      ${hline(ix, y + 242, ix + iw, theme)}
      ${tx(ix + 14, textY(y + 260, 12.5), 'Reply prose', { fill: theme.text, size: 12.5 })}
      ${tx(ix + 210, textY(y + 260, 12), 'text-conversation', { fill: theme.textMuted, size: 12, font: MONO })}
      ${tx(ix + 414, textY(y + 260, 12), '14.5px / 23.5px (1.62)', { fill: theme.textMuted, size: 12, font: MONO })}
      ${hline(ix, y + 277, ix + iw, theme)}
      ${tx(ix + 14, textY(y + 294, 12.5), 'Reply code block', { fill: theme.text, size: 12.5 })}
      ${tx(ix + 210, textY(y + 294, 12), 'bg-code · ring-shadow', { fill: theme.textMuted, size: 12, font: MONO })}
      ${tx(ix + 414, textY(y + 294, 12), '13px / 20px (Menlo)', { fill: theme.textMuted, size: 12, font: MONO })}

      <!-- CodeBlock -->
      ${ringRect(ix, y + 326, iw, 168, 8, theme.codeBg, theme, 'divider')}
      ${topRoundedRect(ix + 0.5, y + 326.5, iw - 1, 29, 7.5, theme.codeHeaderBg)}
      ${codeHdrFlow.svg}
      ${ic(ix + iw - 26, iconY(codeHdrCY, 14), 14, theme.textMuted, ICONS.copy)}
      ${hline(ix, y + 356, ix + iw, theme)}

      ${tx(ix + 30, textY(y + 374, 12), '92', { fill: theme.textFaint, size: 12, font: MONO, anchor: 'end' })}
      ${txCode(ix + 46, textY(y + 374, 13), 'export function resolveCodeSurface(appearance: CodeAppearance) {', { fill: theme.textSecondary, size: 13 })}
      <rect x="${ix + 1}" y="${y + 387}" width="${iw - 2}" height="24" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      <rect x="${ix + 1}" y="${y + 387}" width="2.5" height="24" fill="${theme.accent}"/>
      ${tx(ix + 30, textY(y + 399, 12), '93', { fill: theme.text, size: 12, font: MONO, weight: 600, anchor: 'end' })}
      ${txCode(ix + 46, textY(y + 399, 13), "  return appearance === 'card' ? 'bg-code ring-shadow-divider' : '';", { fill: theme.text, size: 13 })}
      ${tx(ix + 30, textY(y + 424, 12), '94', { fill: theme.textFaint, size: 12, font: MONO, anchor: 'end' })}
      ${txCode(ix + 46, textY(y + 424, 13), '}', { fill: theme.textSecondary, size: 13 })}
      ${tx(ix + 30, textY(y + 449, 12), '95', { fill: theme.textFaint, size: 12, font: MONO, anchor: 'end' })}
      ${txCode(ix + 46, textY(y + 449, 13), '// Virtualizes rows automatically beyond 80 lines', { fill: theme.textFaint, size: 13 })}
      ${tx(ix + 30, textY(y + 474, 12), '96', { fill: theme.textFaint, size: 12, font: MONO, anchor: 'end' })}
      ${txCode(ix + 46, textY(y + 474, 13), 'export const CODE_VIRTUAL_THRESHOLD = 80;', { fill: theme.textSecondary, size: 13 })}

      ${footerFlow.svg}
      ${tx(ix + iw, textY(footCY, 12), '142 tokens · 4.2s', { fill: theme.textFaint, size: 12, font: MONO, anchor: 'end' })}
    </g>
  `;
}

// ============================================================================
// CARD 06 · AGENT GENERATED MEDIA (IMAGE), ERROR ITEM & TURN LIFECYCLE FOOTERS
// ============================================================================
export function renderCard06MediaAndErrors(x, y, w, h, theme) {
  const ix = x + 20;
  const iw = w - 40;
  const isDark = theme.slug === 'dark';

  const imgFootCY = y + 186;
  const imgFootFlow = renderFlowCY(
    ix + 12,
    imgFootCY,
    [
      { type: 'icon', icon: ICONS.eye, size: 14, color: theme.textMuted },
      {
        type: 'text',
        gap: 6,
        text: 'View image',
        size: 12.5,
        weight: 500,
        fill: theme.textSecondary,
      },
    ],
    theme,
  );

  const loadCY = y + 105;
  const loadFlow = renderFlowCY(
    ix + 300,
    loadCY,
    [
      { type: 'icon', icon: ICONS.loader, size: 14, color: theme.accent },
      { type: 'text', gap: 8, text: 'Loading image…', size: 13, fill: theme.textMuted },
    ],
    theme,
  );

  const errImgL1 = y + 157;
  const errImgL2 = y + 185;
  const errImgRetry = renderFlowCY(
    ix + 300,
    errImgL2,
    [
      {
        type: 'btn',
        icon: ICONS.rotateCcw,
        iconSize: 13,
        iconColor: theme.text,
        text: 'Retry preview',
        size: 12,
        weight: 600,
        fill: theme.text,
        ringKind: 'control',
        bg: theme.canvas,
        h: 26,
        rx: 6,
        padX: 10,
      },
    ],
    theme,
  );

  const execL1 = y + 276;
  const procCY = y + 382;
  const procFlow = renderFlowCY(
    ix + 2,
    procCY,
    [
      { type: 'icon', icon: ICONS.loader, size: 14, color: theme.textMuted },
      { type: 'text', gap: 7, text: 'Running', size: 13, weight: 500, fill: theme.textSecondary },
      { type: 'text', gap: 7, text: '·', size: 13, fill: theme.textFaint },
      {
        type: 'text',
        gap: 7,
        text: 'Shown when turn.showProcessing is true before first row',
        size: 12,
        fill: theme.textFaint,
      },
    ],
    theme,
  );

  const streamCY = y + 410;
  const streamFlow = renderFlowCY(
    ix + 5,
    streamCY,
    [
      { type: 'dot', r: 4, fill: theme.accent },
      { type: 'text', gap: 10, text: 'Generating reply…', size: 13, fill: theme.textMuted },
    ],
    theme,
  );

  const stopCY = y + 452;
  const stopBtn = renderFlowRightCY(
    ix + iw - 12,
    stopCY,
    [
      {
        type: 'btn',
        icon: ICONS.rotateCcw,
        iconSize: 14,
        iconColor: theme.text,
        text: 'Continue generating',
        size: 12.5,
        weight: 500,
        fill: theme.text,
        ringKind: 'control',
        bg: theme.canvas,
        h: 28,
        padX: 11,
      },
    ],
    theme,
  );

  const failCY = y + 513;
  const failL1 = y + 503;
  const failBtn = renderFlowRightCY(
    ix + iw - 12,
    failCY,
    [
      {
        type: 'btn',
        icon: ICONS.rotateCcw,
        iconSize: 14,
        iconColor: theme.text,
        text: 'Retry',
        size: 12.5,
        weight: 600,
        fill: theme.text,
        ringKind: 'control',
        bg: theme.canvas,
        h: 28,
        padX: 12,
      },
    ],
    theme,
  );

  return `
    ${renderCardFrame('06_智能体媒体图片错误与回合状态', x, y, w, h, '06 · Agent Images, Error Items & Turn Lifecycle Footers', 'IMAGE · ERROR · FOOTERS', theme)}

      ${tx(ix, y + 66, 'A · AGENT-GENERATED IMAGE ITEM (READY · LOADING · FAILED RETRY)', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}

      <!-- Ready Image Card (Horizontally Centered Bar Chart: 32px left & 32px right margins) -->
      ${ringRect(ix, y + 78, 272, 128, 9, theme.codeBg, theme, 'divider')}
      <rect x="${ix + 12}" y="${y + 90}" width="248" height="76" rx="6" fill="${isDark ? '#151c28' : '#eef4fa'}"/>
      <rect x="${ix + 44}" y="${y + 130}" width="24" height="26" rx="2.5" fill="${theme.accent}" fill-opacity="0.45"/>
      <rect x="${ix + 76}" y="${y + 116}" width="24" height="40" rx="2.5" fill="${theme.accent}" fill-opacity="0.65"/>
      <rect x="${ix + 108}" y="${y + 102}" width="24" height="54" rx="2.5" fill="${theme.accent}" fill-opacity="0.85"/>
      <rect x="${ix + 140}" y="${y + 122}" width="24" height="34" rx="2.5" fill="${theme.successText}" fill-opacity="0.55"/>
      <rect x="${ix + 172}" y="${y + 98}" width="24" height="58" rx="2.5" fill="${theme.successText}" fill-opacity="0.78"/>
      <rect x="${ix + 204}" y="${y + 110}" width="24" height="46" rx="2.5" fill="${theme.accent}" fill-opacity="0.6"/>
      ${imgFootFlow.svg}
      ${tx(ix + 260, textY(imgFootCY, 11.5), 'PNG · 1280×720', { fill: theme.textFaint, size: 11.5, font: MONO, anchor: 'end' })}

      <!-- Loading & Error Image States -->
      ${ringRect(ix + 286, y + 78, iw - 286, 54, 8, theme.sidebar, theme, 'divider')}
      ${loadFlow.svg}
      ${tx(ix + iw - 12, textY(loadCY, 11.5), 'holdImage()', { fill: theme.textFaint, size: 11.5, font: MONO, anchor: 'end' })}

      ${ringRect(ix + 286, y + 140, iw - 286, 66, 8, theme.dangerBg, theme, 'danger')}
      ${ic(ix + 300, iconY(errImgL1, 14), 14, theme.dangerText, ICONS.alert)}
      ${tx(ix + 322, textY(errImgL1, 12.5), 'Unable to load image preview', { fill: theme.dangerText, size: 12.5, weight: 500 })}
      ${errImgRetry.svg}

      ${hline(ix, y + 224, ix + iw, theme)}

      <!-- B · In-Stream Execution Error Item -->
      ${tx(ix, y + 244, 'B · IN-STREAM EXECUTION ERROR ITEM (ITEM.KIND === "ERROR")', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}
      ${ringRect(ix, y + 256, iw, 62, 8.5, theme.dangerBg, theme, 'danger')}
      ${ic(ix + 14, iconY(execL1, 16), 16, theme.dangerText, ICONS.alert)}
      ${tx(ix + 38, textY(execL1, 13), 'Execution error · Tool runner crashed unexpectedly', { fill: theme.dangerText, size: 13, weight: 600 })}
      ${tx(ix + 38, textY(y + 299, 12.5), 'Provider process exited with signal SIGKILL while reading workspace index.', { fill: theme.textSecondary, size: 12.5 })}
      ${tx(ix + iw - 14, textY(execL1, 11.5), 'trace_id logged', { fill: theme.textMuted, size: 11.5, font: MONO, anchor: 'end' })}

      ${hline(ix, y + 336, ix + iw, theme)}

      <!-- C · All 4 Turn Lifecycle Footers -->
      ${tx(ix, y + 356, 'C · TURN LIFECYCLE FOOTERS (PROCESSING · STREAMING · INTERRUPTED · FAILED)', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}
      ${procFlow.svg}
      ${streamFlow.svg}

      ${ringRect(ix, y + 430, iw, 44, 8.5, theme.sidebar, theme, 'divider')}
      ${ic(ix + 14, iconY(stopCY, 16), 16, theme.warnText, ICONS.alert)}
      ${tx(ix + 38, textY(stopCY, 13), 'Stopped · Partial output preserved', { fill: theme.textSecondary, size: 13, weight: 500 })}
      ${stopBtn.svg}

      ${ringRect(ix, y + 484, iw, 58, 8.5, theme.dangerBg, theme, 'danger')}
      ${ic(ix + 14, iconY(failL1, 16), 16, theme.dangerText, ICONS.alert)}
      ${tx(ix + 38, textY(failL1, 13), 'Failed · Provider request timed out after 120s', { fill: theme.dangerText, size: 13, weight: 500 })}
      ${tx(ix + 38, textY(y + 524, 12), 'Previous turns remain intact; retrying creates a fresh run.', { fill: theme.textMuted, size: 12 })}
      ${failBtn.svg}
    </g>
  `;
}

// ============================================================================
// CARD 07 · SUBAGENT DELEGATIONS (BORDERLESS RESTING + HOVER + 5 STATES) & NOTICES
// ============================================================================
export function renderCard07SubagentsAndNotices(x, y, w, h, theme) {
  const ix = x + 20;
  const iw = w - 40;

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
    const rowH = 54;
    const rowCY = cyTop + rowH / 2;
    const logo =
      provider === 'claude'
        ? claudeLogo(ix + 12, iconY(rowCY, 16), 16, theme.claude)
        : provider === 'codex'
          ? openaiLogo(ix + 12, iconY(rowCY, 16), 16, theme.openai)
          : renderAntigravityLogo(ix + 12, iconY(rowCY, 16), 16, theme.antigravity);
    const rightSide = renderFlowRightCY(
      ix + iw - 10,
      rowCY,
      [
        { type: 'text', text: statusLabel, size: 12, mono: true, weight: 500, fill: statusColor },
        {
          type: 'icon',
          gap: 6,
          icon: ICONS.chevRight,
          size: 12,
          color: hovered ? theme.text : theme.textMuted,
        },
      ],
      theme,
    );
    const hoverCompositeBg = theme.slug === 'dark' ? '#1e212a' : '#f7f7f8';
    const bgSvg = hovered
      ? `<rect x="${ix}" y="${cyTop}" width="${iw}" height="${rowH}" rx="8.5" fill="${theme.hover}" fill-opacity="${theme.hoverOp}"/>`
      : '';
    const hoverChipX = ix + 42 + measureText(title, 13, 600, false) + 9;
    const hoverTag = hovered
      ? `<rect x="${hoverChipX}" y="${boxY(rowCY - 9, 19)}" width="48" height="19" rx="4.5" fill="none" stroke="${theme.borderControl}" stroke-opacity="0.32" stroke-width="0.75" stroke-dasharray="2.5 2"/>${tx(hoverChipX + 24, textY(rowCY - 9, 11), 'Hover', { fill: theme.textMuted, size: 11, font: MONO, anchor: 'middle' })}`
      : '';
    return `
      ${bgSvg}
      ${logo}
      <circle cx="${ix + 28}" cy="${rowCY + 7}" r="3.4" fill="${dotColor}" stroke="${hovered ? hoverCompositeBg : theme.canvas}" stroke-width="1.3"/>
      ${tx(ix + 42, textY(rowCY - 9, 13), title, { fill: theme.text, size: 13, weight: 600 })}
      ${hoverTag}
      ${tx(ix + 42, textY(rowCY + 10, 12), sub, { fill: theme.textMuted, size: 12 })}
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

      ${tx(ix, y + 66, 'A · DELEGATION ROWS (BORDERLESS AT REST · BG-HOVER ONLY ON HOVER)', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}

      ${subagentRow(y + 78, 'claude', theme.accent, 'Audit daemon store transaction boundaries', 'Reading internal/modules/agentconversation/internal/data…', 'Running · 34s', theme.accent, true)}
      ${subagentRow(y + 138, 'codex', theme.warnText, 'Generate SQLite migration & error codes', 'Needs your confirmation: Run make gen-codes', 'Awaiting confirm', theme.warnText, false)}
      ${subagentRow(y + 198, 'antigravity', theme.successText, 'Verify Storybook light/dark contrast', 'Checked 14 transcript stories in headless Chromium', 'Done · 1m 12s', theme.successText, false)}
      ${subagentRow(y + 258, 'claude', theme.dangerText, 'Run full integration benchmark', 'Child session stopped: provider rate limit exceeded', 'Failed', theme.dangerText, false)}
      ${subagentRow(y + 318, 'codex', theme.textFaint, 'Backfill legacy session fixtures', 'Stopped by parent conversation (ErrCancelledByParent)', 'Stopped', theme.textMuted, false)}

      ${hline(ix, y + 390, ix + iw, theme)}

      ${tx(ix, y + 410, 'B · INLINE COMPACTION (IN_PROGRESS & COMPLETED) + WAKE & MODEL NOTICES', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}

      ${centeredNotice(y + 440, [
        { type: 'icon', icon: ICONS.loader, size: 14, color: theme.accent },
        {
          type: 'text',
          gap: 7,
          text: 'Compacting conversation context…',
          size: 12.5,
          fill: theme.textSecondary,
        },
      ])}
      ${centeredNotice(y + 476, [
        { type: 'icon', icon: ICONS.layers, size: 14, color: theme.textMuted },
        {
          type: 'text',
          gap: 7,
          text: 'Compacted conversation context · 84k tokens freed',
          size: 12.5,
          fill: theme.textMuted,
        },
      ])}
      ${centeredNotice(y + 512, [
        {
          type: 'text',
          text: 'Subtask "Verify Storybook contrast" completed',
          size: 12.5,
          fill: theme.textMuted,
        },
        { type: 'text', gap: 10, text: 'View', size: 12.5, weight: 500, fill: theme.accent },
        { type: 'icon', gap: 4, icon: ICONS.arrowUpRight, size: 14, color: theme.accent },
      ])}
      ${centeredNotice(y + 548, [
        {
          type: 'text',
          text: 'Switched model to Claude Opus 4.7 · High effort',
          size: 12,
          fill: theme.textFaint,
        },
      ])}
    </g>
  `;
}
